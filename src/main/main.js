// Детектив Ошибкин — фоновая программа в трее Windows.
'use strict';
const path = require('path');
const fs = require('fs');
const { app, net, BrowserWindow, Tray, Menu, ipcMain, globalShortcut, powerMonitor, screen, nativeImage } = require('electron');
const { Store, dayKey, PROFILE_DEFAULTS } = require('./store');
const { Scheduler } = require('../core/scheduler');
const core = require('../core/content');
const english = require('../core/english');
const adaptive = require('../core/adaptive');
const practice = require('../core/practice');
const advisor = require('./advisor');
const curriculum=require('./curriculum');
const { VeloLink } = require('./velo');
const telegram = require('./telegram');
const notify = require('./notify');
const updater = require('./updater');

const ROOT = path.join(__dirname, '..', '..');
const PILOT = require('../../package.json').name === 'oshibkin-pilot';
if (PILOT) app.setPath('userData', path.join(app.getPath('appData'), 'Oshibkin-Pilot-04'));
const RENDERER = path.join(__dirname, '..', 'renderer');
const PRELOAD = path.join(__dirname, 'preload.js');
const DEMO = process.argv.includes('--demo'); // ускоренный режим для проверки: 1 минута вместо 15

if (!app.requestSingleInstanceLock()) {
  app.quit();
}

let store;
let automation;
function addGenerated(state,items,single){
      if(state!==store.profile.practice)return {accepted:[]};
      const profile=store.profile;
      core.migrate(profile,content);
      const check={ruSeen:{...profile.ruSeen}};
      for(const t of [...practice.dictations,...practice.puzzles,...(state.extra||[]),...(session?.practice||[])])core.mark(check,t.text);
      for(const w of state.words)if(w.phrase)core.mark(check,w.phrase);
      const accepted=[];
      for(const t of items){
        if((state.extra||[]).some(x=>advisor.similar(x.text,t.text))){advisor.reject(state,t,'Смысловой повтор');continue;}
        if(!core.fresh(check,t.text)){advisor.reject(state,t,'Повтор уже известного задания');continue;}
        core.mark(check,t.text);
        accepted.push({...t,addedAt:Date.now()});
      }
      if(accepted.length){
        (state.extra||=[]).push(...accepted);
        if(single)single.due=0;
        store.saveProfile();
      }
      return {accepted};
}
async function compose(state,key,request,single,valid=()=>true,retries=2){
  const {calls,limit}=automation.info();
  const remaining=Math.min(25,Math.floor(limit/2))-calls;
  const required=single?2:advisor.batchWords(state).length?4:3;
  if(remaining<required)throw Error('Месячный лимит · для генерации и проверки нужно запросов: '+required);
  retries=Math.min(retries,remaining-required);
  const start=state.rejected?.length||0;
  try{
    automation.event('Генерация предложений');
    const items=single?[{word:single.word,rule:single.rule,text:await advisor.generate(single.word,key,request,state)}]:await advisor.batch(state,key,request,msg=>automation.event(msg),retries);
    if(!valid()||state!==store.profile.practice)throw Error('Настройки изменены.');
    automation.event('Редактор · кандидатов '+items.length);
    const checked=await advisor.review(items,key,request,state);
    if(!valid()||state!==store.profile.practice)throw Error('Настройки изменены.');
    const result=addGenerated(state,checked,single);
    const declined=(state.rejected||[]).slice(start);
    return {...result,declined,rejected:declined.length,total:items.length};
  }finally{
    if(state===store.profile.practice&&state.rejected?.length>start)store.saveProfile();
  }
}
function saveWeek(state,report){
  curriculum.activate(state,report,advisor.report(state,true));
  (state.reports||=[]).push({...report,at:Date.now(),priorities:state.course.goals.map(g=>g.label)});
  store.saveProfile();
}
async function scheduled(name,client,valid,retries){
  const state=practice.ensure(store.profile);
  const weekly=name==='weekly';
  if(weekly?!Object.keys(advisor.report(state,true).counts).length:!state.history.some(x=>x.at>Date.now()-14*86400000))
    return weekly?'За 7 дней нет результатов. Запрос пропущен.':'За 14 дней нет подходящих трудных слов. Запрос пропущен.';
  const {key,request}=client();
  if(weekly){
    automation.event('Запуск анализа');
    const report=await advisor.analyze(state,key,request,true);
    if(!valid()||state!==store.profile.practice)return '';
    saveWeek(state,report);
    return 'Отчёт и недельный план сохранены.';
  }
  const {total,declined,accepted}=await compose(state,key,request,null,valid,retries);
  const repeats=declined.filter(t=>/похож|повтор/i.test(t.reason)).length;
  return 'Прошли проверку формата · '+total+' · отклонено всего · '+declined.length+' · добавлено · '+accepted.length+' · грамматика '+accepted.filter(t=>t.mode==='grammar').length+' · запятые '+accepted.filter(t=>t.mode==='commas').length+' · из отклонённых похожих · '+repeats;
}
function checkSchedule(){
  if(automation&&!watch.active)automation.tick(scheduled).catch(e=>log('Не удалось обновить расписание DeepSeek · '+(e.code||e.name)));
}

let content;
let enBank = null; // английский банк заданий (content/english.json)
let nextSubj = null; // предмет ближайшего занятия: 'ru' | 'en'
let scheduler;
let velo;
let appUpdates;
let tray;
let phoneWin = null;
let sessionWin = null;
let settingsWin = null;
let allowSessionClose = false;
const school=require('./school');
const {Activity}=require('./activity');
let activity;
let session = null; // итоги текущего занятия
let hotkeys = false;

function log(msg) {
  const line = `${new Date().toISOString()} ${msg}`;
  // eslint-disable-next-line no-console
  console.log(line);
  // Журнал на диске, чтобы разбирать проблемы на компьютере ребёнка.
  try {
    const file = path.join(app.getPath('userData'), 'oshibkin.log');
    if (fs.existsSync(file) && fs.statSync(file).size > 512 * 1024) fs.renameSync(file, file + '.old');
    fs.appendFileSync(file, line + '\n');
  } catch (e) { /* журнал не важнее работы */ }
}

function schedulerSettings() {
  const s = Object.assign({}, store.settings);
  if (DEMO) Object.assign(s, { intervalMin: 1, warnSec: 15, postponeSec: 15, maxWaitPauseSec: 30 });
  return s;
}

// ---------- окна ----------

function webPrefs() {
  return { preload: PRELOAD, contextIsolation: true, nodeIntegration: false, sandbox: true };
}

const PHONE = { w: 190, h: 290 };
const PHONE_MENU = { w: 480, h: 300 };

function placePhone(size) {
  const wa = screen.getPrimaryDisplay().workArea;
  phoneWin.setBounds({ x: wa.x + wa.width - size.w - 16, y: wa.y + wa.height - size.h - 16, width: size.w, height: size.h });
}

function showPhone(mode) {
  if (!phoneWin) {
    phoneWin = new BrowserWindow({
      width: PHONE.w, height: PHONE.h, frame: false, transparent: true, resizable: false, movable: false,
      skipTaskbar: true, alwaysOnTop: true, focusable: false, show: false, webPreferences: webPrefs(),
    });
    phoneWin.setAlwaysOnTop(true, 'screen-saver');
    phoneWin.loadFile(path.join(RENDERER, 'phone.html'));
    phoneWin.on('closed', () => { phoneWin = null; });
    phoneWin.webContents.once('did-finish-load', () => pushPhone(mode, true));
    placePhone(PHONE);
  } else {
    pushPhone(mode, true);
  }
  if (!phoneWin.isVisible()) phoneWin.showInactive();
  registerHotkeys();
}

// Какой предмет следующим: по настройкам чередования. Без английского банка — всегда русский.
function chooseSubject() {
  if (!enBank) return 'ru';
  return english.nextSubject(store.settings, store.profile.queue, new Date());
}

function pushPhone(mode, buzz) {
  if (!phoneWin) return;
  phoneWin.webContents.send('phone:update', {
    subject: nextSubj || 'ru',
    mode: mode || scheduler.state,
    left: Math.max(0, Math.ceil(scheduler.left)),
    canPostpone: scheduler.canPostpone(),
    buzz: !!buzz,
  });
}

function hidePhone() {
  unregisterHotkeys();
  if (phoneWin) phoneWin.hide();
  if (phoneWin) placePhone(PHONE);
}

function registerHotkeys() {
  if (hotkeys) return;
  // Клавиши заняты только пока телефон на экране, чтобы не мешать игре.
  hotkeys = globalShortcut.register('F9', () => readNow()) && globalShortcut.register('F10', () => postpone());
}

function unregisterHotkeys() {
  if (!hotkeys) return;
  globalShortcut.unregister('F9');
  globalShortcut.unregister('F10');
  hotkeys = false;
}

function openSessionWindow(subject) {
  hidePhone();
  if(watch.active)return;
  const subj = subject || nextSubj || chooseSubject();
  nextSubj = subj;
  velo.set('session', 'task');
  const {subjectMode,ratioRu,ratioEn,weekendRatioRu,weekendRatioEn}=store.settings;
  log('Очередь · '+subjectMode+' · будни '+ratioRu+'/'+ratioEn+' · выходные '+weekendRatioRu+'/'+weekendRatioEn+' · позиция '+store.profile.queue?.pos);
  log(`Занятие началось (${subj === 'en' ? 'английский' : 'русский'})`);
  session = { subject: subj, started: Date.now(), tasks: 0, found: 0, total: 0, coins: 0, falseHits: 0, missedRules: [], solved: false, vacation: false, words: 0, wordsOk: 0, intercept: false, arrest: null, items: [], levelFrom: adaptState(subj).level };
  allowSessionClose = false;
  activity=new Activity();
  session.blocks=0;
  session.schoolStart=school.weeks()[0].start;
  const homework=store.profile.school?.[session.schoolStart];
  session.schoolTopics=homework?.[subj]||[];
  watch.start();
  buildTray();
  if(settingsWin)settingsWin.webContents.send('settings:changed');
}

function showLesson(w){
  if(w!==sessionWin||w.isDestroyed()||!watch.active||watch.pauses.size)return;
  if(w.isMinimized())w.restore();
  if(!PILOT){
    const bounds=w.getBounds();
    if(!screen.getAllDisplays().some(d=>d.bounds.x<bounds.x+bounds.width&&d.bounds.x+d.bounds.width>bounds.x&&d.bounds.y<bounds.y+bounds.height&&d.bounds.y+d.bounds.height>bounds.y)){
      w.setFullScreen(false);
      w.setBounds(screen.getPrimaryDisplay().bounds);
    }
    if(!w.isFullScreen())w.setFullScreen(true);
    w.setAlwaysOnTop(true,'screen-saver');
  }
  w.show();
  w.focus();
  log('Окно занятия показано · '+session.subject);
}

const watch=new (require('./session-watch').SessionWatch)({
  now:Date.now,log,open:createLessonWindow,reveal:showLesson,
  visible:w=>w.isVisible()&&!w.isMinimized()
});

function createLessonWindow(){
  const old=sessionWin;
  if(old&&activity){activity.pause(true);activity.pause(false);}
  sessionWin=null;
  if(old&&!old.isDestroyed())old.destroy();
  const subj=session.subject;
  const w = sessionWin = new BrowserWindow({
    fullscreen: !PILOT, frame: PILOT, alwaysOnTop: !PILOT, width: 940, height: 800, skipTaskbar: false, closable: true, minimizable: PILOT,
    backgroundColor: '#1d1a24', show: false, webPreferences: webPrefs(),
  });
  if (!PILOT) w.setAlwaysOnTop(true, 'screen-saver');
  w.setMenuBarVisibility(false);
  const wc=w.webContents;
  w.once('ready-to-show',()=>{if(w===sessionWin)watch.force=true;});
  wc.on('render-process-gone',(_,details)=>watch.fault(w,'процесс страницы · '+details.reason));
  wc.on('did-fail-load',(_,code,_desc,_url,main)=>{if(main)watch.fault(w,'загрузка · '+code);});
  w.on('responsive',()=>{if(w===sessionWin)watch.force=true;});
  w.on('unresponsive',()=>{if(w===sessionWin)log('Интерфейс занятия не отвечает');});
  w.on('close',e=>{if(!PILOT&&w===sessionWin&&!allowSessionClose)e.preventDefault();});
  if(!PILOT)w.on('blur',()=>setTimeout(()=>{
    if(w===sessionWin&&!allowSessionClose&&!watch.pauses.size&&!w.isDestroyed()&&!settingsWin?.isFocused())w.focus();
  },150));
  w.on('closed',()=>{
    if(sessionWin!==w)return;
    sessionWin=null;
    if(PILOT){
      watch.stop();
      if(!allowSessionClose)scheduler.finish();
      if(settingsWin)settingsWin.webContents.send('settings:changed');
      else app.quit();
    }else if(!allowSessionClose)watch.fault(w,'окно неожиданно закрыто');
  });
  w.loadFile(path.join(RENDERER,subj==='en'?'session-en.html':'session.html')).catch(e=>watch.fault(w,'загрузка · '+e.code));
  return w;
}

function setupRecovery(){
  const current=e=>watch.active&&e.sender===sessionWin?.webContents;
  ipcMain.on('session:activity',e=>{if(current(e))activity.input();});
  ipcMain.on('session:clock',(e,finish)=>{
    if(!current(e)){e.returnValue=0;return;}
    if(finish)activity.finish();
    e.returnValue=activity.read();
  });
  ipcMain.on('session:pulse',e=>{if(e.sender===sessionWin?.webContents)watch.pulse(sessionWin);});
  const power=(name,reason,pause)=>powerMonitor.on(name,()=>{
    if(pause)watch.pause(reason);else watch.resume(reason);
    if(watch.active)activity.pause(watch.pauses.size>0);
  });
  power('suspend','сон',true);power('resume','сон',false);
  power('lock-screen','блокировка',true);power('unlock-screen','блокировка',false);
  screen.on('display-removed',()=>{if(watch.active)watch.force=true;});
  setInterval(()=>{if(watch.active)activity.read();watch.tick();},1000);
}

function closeSessionWindow() {
  watch.stop();
  allowSessionClose = true;
  if(sessionWin&&!sessionWin.isDestroyed()) sessionWin.close();
  nextSubj = null;
  velo.set('idle');
  scheduler.finish();
  store.profile.activeSec = 0;
  store.saveProfile();
  buildTray();
  if (settingsWin) settingsWin.webContents.send('settings:changed');
}

function openSettings() {
  if (settingsWin) { settingsWin.show(); settingsWin.focus(); return; }
  settingsWin = new BrowserWindow({
    width: 760, height: 760, title: 'Детектив Ошибкин — настройки', autoHideMenuBar: true,
    backgroundColor: '#1d1a24', webPreferences: webPrefs(),
  });
  settingsWin.loadFile(path.join(RENDERER, 'settings.html'));
  settingsWin.on('closed', () => {
    unlocked = false; settingsWin = null;
    if (PILOT && !sessionWin) app.quit();
  });
}

// ---------- трей ----------

function trayIcon() {
  const img = nativeImage.createFromPath(path.join(ROOT, 'build', 'tray.png'));
  return img.isEmpty() ? nativeImage.createEmpty() : img;
}

function buildTray() {
  if (PILOT) return;
  if (!tray) {
    tray = new Tray(trayIcon());
    tray.setToolTip(`Детектив Ошибкин ${app.getVersion()}`);
    tray.on('double-click', openSettings);
  }
  const items = [
    { label: 'Открыть дело сейчас', enabled: !watch.active, click: () => startNow() },
    { label: 'Дело Интерпола (английский) сейчас', enabled: !watch.active && !!enBank, click: () => startNow('en') },
    { label: 'Настройки и отчёт…', click: openSettings },
    { type: 'separator' },
  ];
  if (watch.active) items.push({label:'Вернуть окно занятия',click:()=>{watch.force=true;watch.tick();}}, { label: 'Прервать занятие (нужен PIN)…', click: () => openSettings() });
  items.push({ label: 'Выход (нужен PIN)…', click: () => openSettings() });
  tray.setContextMenu(Menu.buildFromTemplate(items));
}

// ---------- действия ребёнка ----------

function readNow() {
  if (scheduler.readNow()) openSessionWindow();
}

function postpone() {
  if (scheduler.postpone()) {
    hidePhone();
    velo.set('idle');
  }
}

function startNow(subject) {
  if (watch.active||sessionWin||appUpdates?.snapshot().phase==='installing') return;
  scheduler.forceStart();
  openSessionWindow(subject === 'ru' || (subject === 'en' && enBank) ? subject : chooseSubject());
}

// ---------- главный цикл ----------

function onRing() {
  if (store.profile.vacationPending) {
    // «Отпуск»: занятие пропускается, телефон только поздравляет.
    store.profile.vacationPending = false;
    store.saveProfile();
    scheduler.finish();
    showPhone('vacation');
    setTimeout(hidePhone, 8000);
    return;
  }
  nextSubj = chooseSubject();
  velo.set('warning');
  showPhone('warning');
}

function loop() {
  if(watch.pauses.size||appUpdates?.snapshot().phase==='installing')return;
  const now = Date.now();
  const idleSec = powerMonitor.getSystemIdleTime();
  const veloState = velo.readVelo(now);
  const ev = scheduler.tick({ dt: 1, idleSec, date: new Date(now), velo: veloState });
  if (ev.includes('ring')) onRing();
  if (ev.includes('waitPause')) showPhone('waitPause');
  if (ev.includes('final')) showPhone('final');
  if (ev.includes('start')) openSessionWindow();
  else if (ev.includes('countdown')) pushPhone(scheduler.state, false);
  velo.tick(now);

  if (now % 30000 < 1000) {
    store.profile.activeSec = scheduler.activeSec;
    store.saveProfile();
  }
  dailyReport(new Date(now));
  if (appUpdates.maybeInstall) appUpdates.maybeInstall(idleSec);
}

// Сетевые запросы через Chromium: берёт сертификаты и прокси из Windows (нужно для MAX).
const netFetch = (url, opts) => net.fetch(url, opts);

// Отправка отчёта с записью результата: его видно в окне родителя и в журнале.
async function report(kind, text) {
  const s = store.settings;
  const r = await notify.send(s, text, netFetch);
  const via = notify.CHANNELS[notify.channelOf(s)];
  store.profile.lastReport = { kind, via, at: new Date().toISOString(), ok: !!r.ok, why: r.why || '' };
  store.saveProfile();
  log(`Отчёт ${via} (${kind}): ${r.ok ? 'отправлено' : 'ошибка: ' + r.why}`);
  if (settingsWin) settingsWin.webContents.send('settings:changed');
  return r;
}

function dailyReport(date) {
  const s = store.settings;
  const [h, m] = (s.dailyReportAt || '').split(':').map(Number);
  if (!Number.isFinite(h)) return;
  const day = dayKey(date);
  if (store.profile.lastDailyReport === day) return;
  if (date.getHours() * 60 + date.getMinutes() < h * 60 + (m || 0)) return;
  store.profile.lastDailyReport = day;
  store.saveProfile();
  report('итог дня', telegram.dailyText(s.childName, store.profile.log, store.profile, content.rules, day, enBank));
}

let banksRunning=false,bankStatus='';
function updateSnapshot(){
  return {...appUpdates?.snapshot(),bankStatus,contentVersion:content.version,englishVersion:enBank?.version};
}
function notifyUpdate(){
  const wc=settingsWin?.webContents;
  if(wc&&!wc.isDestroyed()&&!wc.isCrashed()&&unlocked)wc.send('settings:updateStatus',updateSnapshot());
}
function checkUpdates(){
  if(!appUpdates)return;
  void appUpdates.check();
  if(banksRunning)return;
  banksRunning=true;
  bankStatus='Проверяем задания…';
  notifyUpdate();
  checkBanks().catch(()=>{bankStatus='Не удалось проверить задания.';}).finally(()=>{
    banksRunning=false;
    notifyUpdate();
  });
}
async function checkBanks(){
  const failures=[];
  const r = await updater.updateContent(app.getPath('userData'), content);
  if (r.updated) {
    content = r.content;
    log(`Банк заданий обновлён до версии ${content.version}`);
  } else if (r.why !== 'уже последняя версия') {
    failures.push('русский');
    log(`Банк заданий не обновлён: ${r.why}`);
  }
  if (enBank) {
    const e = await updater.updateEnglish(app.getPath('userData'), enBank);
    if (e.updated) {
      enBank = e.content;
      log(`Английский банк обновлён до версии ${enBank.version}`);
    } else if (e.why !== 'уже последняя версия') {
      failures.push('английский');
      log(`Английский банк не обновлён: ${e.why}`);
    }
  }
  bankStatus=failures.length?'Не удалось проверить задания ('+failures.join(', ')+').':'Задания проверены.';
}

// ---------- связь с окнами ----------

// Английский прогресс для окна родителя.
function englishSummary() {
  if (!enBank) return null;
  const pen = english.ensure(store.profile.en);
  const { chapter, patrol } = english.chapterOf(enBank, pen);
  const learned = english.learnedCount(pen);
  return {
    version: enBank.version,
    chapter: chapter.city, topic: chapter.topic, patrol, clues: pen.clues[chapter.id] || 0, need: chapter.clues,
    villain: (enBank.rules[chapter.rule] || {}).villain || chapter.rule,
    learned, introduced: Object.keys(pen.words).length, wordsTotal: Object.keys(enBank.words).length,
    rank: english.rankOf(learned).rank.n, arrested: pen.arrested.map((r) => (enBank.rules[r] || {}).villain || r),
    sessions: pen.sessions,
    rules: Object.keys(enBank.rules).map((r) => ({ name: enBank.rules[r].name, villain: enBank.rules[r].villain, st: pen.stats[r] || null })),
  };
}

// Уровень сложности и точность по предмету (сохраняются в progress.json между занятиями).
function adaptState(subject) {
  const p = store.profile;
  p.adapt = p.adapt || {};
  p.adapt[subject] = adaptive.ensure(p.adapt[subject], subject);
  return p.adapt[subject];
}

function sessionWindow() {
  const s = store.settings;
  const min = Math.max(2, Number(s.sessionMinMin) || 2) * 60;
  const max = Math.max(min / 60, Number(s.sessionMaxMin) || 3) * 60;
  return { sessionMinSec: min, sessionMaxSec: max, completed: session?.subject==='en'?session.blocks:session?.tasks||0 };
}

function adaptSummary() {
  const d = store.settings.difficulty;
  const band = adaptive.tune(d);
  const out = {};
  ['ru', 'en'].forEach((k) => {
    const a = adaptState(k);
    const level = adaptive.effectiveLevel(a, k, d);
    const acc = adaptive.accuracy(a);
    out[k] = { level, base: a.level, max: adaptive.maxLevel(k), label: adaptive.levelOf(k, level).label, acc: acc == null ? null : Math.round(acc * 100), answers: Math.min(a.items.length, adaptive.WINDOW) };
  });
  out.difficulty = band.difficulty;
  out.shift = band.levelShift;
  out.target = { lo: Math.round(band.lo * 100), hi: Math.round(band.hi * 100) };
  return out;
}

function publicProfile() {
  const p = store.profile;
  core.migrate(p,content);
  return { ruFocus:p.practice?.focus?.until>p.practice?.round?p.practice.focus.rule:curriculum.goal(p.practice||{},'edit')?.rule, ruSeen:p.ruSeen, coins: p.coins, total: p.total, stats: p.stats, drillIndex: p.drillIndex, lastCase: p.lastCase, seenCases: p.seenCases || [], lastReport: p.lastReport || null, vacationPending: p.vacationPending, cleanCases: p.cleanCases, sessions: p.sessions, log: (p.log || []).slice(-60) };
}

let unlocked = false;
function registerIpc() {
  ipcMain.on('phone:read', readNow);
  ipcMain.on('phone:later', postpone);
  ipcMain.on('phone:menu', (_e, open) => {
    if (!phoneWin) return;
    placePhone(open ? PHONE_MENU : PHONE);
  });

  ipcMain.handle('session:data', () => ({
    school:session.schoolTopics.length>0,
    mixed: !!store.settings.ruPractice && session?.subject==='ru',
    content,
    profile: publicProfile(),
    adapt: adaptState('ru'),
    settings: Object.assign(sessionWindow(), { difficulty: store.settings.difficulty, vacationPrice: store.settings.vacationPrice, childName: store.settings.childName, vacationsLeftToday: Math.max(0, store.settings.vacationsPerDay - store.vacationsToday()) }),
  }));
  ipcMain.handle('school:next',event=>{
    if(!watch.active||event.sender!==sessionWin?.webContents)throw Error('Нет занятия');
    if(!session.schoolTopics.length||session.schoolDone)return null;
    const t=school.next(store.profile,content,enBank,session);
    if(t&&session.subject==='ru'&&t.mode!=='edit')session.pending=t;
    return t;
  });
  ipcMain.handle('practice:next', (event,options)=>{
    if(event.sender!==sessionWin?.webContents||session?.subject!=='ru')throw Error('Нет занятия');
    const p=store.profile,state=practice.ensure(p);
    core.migrate(p,content);
    if(session.pending)return session.pending;
    const kind=options?.fallback?'commas':practice.slot(state);
    if(kind==='edit')return {mode:'edit'};
    if(kind==='commas')session.pending=practice.punctuationTask(state,p.ruSeen);
    else session.pending=practice.plan(state,Date.now(),p.ruSeen).find(t=>
      kind==='grammar'?t.mode==='grammar':t.mode!=='grammar');
    session.pending=curriculum.pick(state,kind,p.ruSeen,session.pending);
    return session.pending||{mode:'edit'};
  });
  ipcMain.handle('practice:save', (event, payload) => {
    if (event.sender !== sessionWin?.webContents || session?.subject !== 'ru') throw Error('Нет занятия');
    const task=session.pending;
    const { attempts, mode, firstMs, seconds, plays } = payload;
    if (!task || task.text !== payload.text || !(task.mode === mode || (mode === 'visual' && task.mode === 'audio')) ||
        !Array.isArray(attempts) || !attempts.length || attempts.length > 4 ||
        attempts.some(v => typeof v !== 'string' || v.length > 240)) throw Error('Некорректный ответ');
    const p = store.profile;
    core.mark(p,task.text);
    const state=practice.ensure(p);
    (state.archive||=[]).push({at:Date.now(),text:task.text,ask:task.ask,mode});
    const generated=state.extra?.find(t=>t.text===task.text);
    if(generated)generated.usedAt=Date.now();
    const result = practice.record(practice.ensure(p), task, attempts, mode, Date.now(),
      { session: session.started, firstMs, seconds, plays, position: session.tasks + 1 });
    curriculum.note(state,task.mode==='grammar'||task.mode==='commas'?task.mode:'writing',task.rule,task.word,result.stage===0,task.answer);
    if(session.schoolPending===task)school.complete(p,session);
    session.pending=null;
    state.mix=(state.mix||0)+1;
    const points=n=>n===0?15:n>0?10:0;
    const coins=mode==='commas'||result.coverage&&!result.coverage.complete?points(result.stage):result.punctuation&&result.punctuation.first!==null?
      Math.round((points(result.spelling)+points(result.punctuation.stage))/2):points(result.spelling);
    if(task.mode!=='grammar'&&mode!=='commas'){
      const metrics=session.dictationScores||={words:0,wordsFirst:0,commas:0,commasFirst:0};
      metrics.words+=result.coverage.written;
      metrics.wordsFirst+=result.coverage.correct;
      metrics.expected=(metrics.expected||0)+result.coverage.total;
      if(result.punctuation&&result.punctuation.first!==null){
        metrics.commas++;metrics.commasFirst+=Number(result.punctuation.first);
      }
    }
    session.completedPractice = (session.completedPractice || 0) + 1;
    session.practiceFirst = (session.practiceFirst || 0) + Number(result.stage === 0);
    session.tasks++;
    session.coins += coins;
    p.coins += coins;
    p.total += coins;
    store.saveProfile();
    return { profile: publicProfile(), coins };
  });
  // Ответы и время шага: { subject, items: [0..1], key: 'ru:case', sec }. Возвращает { state, change }.
  ipcMain.handle('adapt:report', (_e, r) => {
    if(!watch.active||_e.sender!==sessionWin?.webContents)throw Error('Занятие уже закрыто');
    const subject = r && r.subject === 'en' ? 'en' : 'ru';
    const p = store.profile;
    let a = adaptState(subject);
    const items = Array.isArray(r.items) ? r.items.slice(0, 50) : [];
    const res = adaptive.record(a, subject, items, Date.now(), store.settings.difficulty, subject === 'ru' && session?.levelChanged);
    if (session && res.change) session.levelChanged = true;
    a = res.state;
    if (r.key && /^(ru|en):[\w+]+$/.test(r.key) && Number(r.sec) > 0) a = adaptive.noteTime(a, r.key, r.sec);
    p.adapt[subject] = a;
    const n = Math.min(items.length, res.state.items.length);
    if (session && n) session.items = session.items.concat(res.state.items.slice(-n));
    if (res.change) log(`Уровень ${subject === 'en' ? 'английского' : 'русского'}: ${a.level} (${res.change > 0 ? 'выше' : 'ниже'}), точность ${a.changes[a.changes.length - 1].acc}%`);
    store.saveProfile();
    return { state: a, change: res.change };
  });
  ipcMain.handle('session:task', (_e, r) => {
    if(!watch.active||_e.sender!==sessionWin?.webContents)throw Error('Занятие уже закрыто');
    // Итог одного дела: { caseTitle, drillRule, coins, found, total, falseHits, statsAfter, reviewRules, clean }
    const p = store.profile;
    p.coins += r.coins; p.total += r.coins;
    if(session.schoolPending?.mode==='edit'&&session.schoolPending.text===r.sourceText)school.complete(p,session);
    if (r.clean) p.cleanCases++;
    p.stats = r.statsAfter || p.stats;
    if(store.settings.ruPractice){const state=practice.ensure(p);state.mix=(state.mix||0)+1;}
    if(r.sourceText){
      core.mark(p,r.sourceText);
      (practice.ensure(p).archive||=[]).push({at:Date.now(),mode:'edit',text:core.parse(r.sourceText).map(t=>t.right||t.text).join('')});
    }
    if (r.trace?.length) {
      const state = practice.ensure(p);
      const target=curriculum.goal(state,'edit');
      const checked=r.trace.filter(t=>t.rule===target?.rule);
      if(checked.length)curriculum.note(state,'edit',target.rule,null,checked.every(t=>t.stage===0));
      state.history = state.history.concat(r.trace.map(t => ({
        ...t, mode: 'edit', at: Date.now(), session: session.started, position: session.tasks + 1
      }))).slice(-600);
    }
    const caseTitles = (r.caseTitles || []).concat(r.caseTitle ? [r.caseTitle] : []);
    const drillRules = (r.drillRules || []).concat(r.drillRule ? [r.drillRule] : []);
    caseTitles.forEach((t) => {
      p.lastCase = t;
      p.seenCases = core.rememberCase(p.seenCases, t);
    });
    drillRules.forEach((d) => { p.drillIndex[d] = (p.drillIndex[d] || 0) + 1; });
    store.saveProfile();
    Object.assign(session, {
      tasks: session.tasks + 1, found: session.found + r.found, total: session.total + r.total,
      coins: session.coins + r.coins, falseHits: session.falseHits + (r.falseHits || 0),
    });
    (r.reviewRules || []).forEach((x) => { if (!session.missedRules.includes(x)) session.missedRules.push(x); });
    velo.set('session', r.reviewRules && r.reviewRules.length ? 'rule' : 'result');
    return publicProfile();
  });
  ipcMain.handle('session:quiz', (_e, ok) => {
    if(!watch.active||_e.sender!==sessionWin?.webContents)throw Error('Занятие уже закрыто');
    if (ok) { store.profile.coins += 5; store.profile.total += 5; session.coins += 5; store.saveProfile(); }
    return publicProfile();
  });
  // ---------- английское занятие ----------
  ipcMain.handle('en:data', () => ({
    school:session.schoolTopics.length>0,
    bank: enBank,
    pen: english.ensure(store.profile.en),
    profile: publicProfile(),
    adapt: adaptState('en'),
    now: Date.now(),
    settings: {
      ...sessionWindow(), difficulty: store.settings.difficulty, newWords: store.settings.enNewWords, speechRate: store.settings.speechRate, voiceOn: store.settings.voiceOn,
      vacationPrice: store.settings.vacationPrice, childName: store.settings.childName,
      vacationsLeftToday: Math.max(0, store.settings.vacationsPerDay - store.vacationsToday()),
    },
  }));
  ipcMain.handle('en:save', (_e, patch) => {
    if(!watch.active||_e.sender!==sessionWin?.webContents)throw Error('Занятие уже закрыто');
    // Шаг английского занятия: { coins, words: [{ w, ok }], phonics, intercept, note: { id, tokens, found, total, falseHits, clean }, drillRule }
    const p = store.profile;
    const coins = Math.max(0, Math.round(Number(patch.coins) || 0));
    p.coins += coins; p.total += coins;
    const r = english.applyResult(enBank, p.en, patch, Date.now());
    p.en = r.pen;
    const hw=session.schoolPending;
    if(hw?.mode==='quiz'&&patch.quiz){
      const stats=(p.schoolStats||={})[hw.idTopic]||={total:0,correct:0};
      stats.total++;
      if(patch.quiz.answer===hw.answer)stats.correct++;
      school.complete(p,session);
    }
    if(hw&&((hw.mode==='note'&&patch.note&&patch.drillRule===hw.rule)||
      (hw.mode==='vocabulary'&&patch.words?.length)))school.complete(p,session);
    if(patch.words?.length||patch.phonics||patch.intercept!=null||patch.note||patch.quiz)session.blocks++;
    session.coins += coins;
    (patch.words || []).forEach((x) => { session.words++; if (x.ok) session.wordsOk++; });
    if (patch.intercept) session.intercept = true;
    if (r.arrest) {
      session.arrest = r.arrest;
      log(`Глава закрыта, пойман бандит «${r.arrest}»`);
    }
    if (patch.note) {
      const n = patch.note;
      session.tasks++;
      session.found += n.found || 0; session.total += n.total || 0; session.falseHits += n.falseHits || 0;
      if (n.clean) p.cleanCases++;
      (n.tokens || []).filter((t) => t.t === 'e' && t.state !== 'ok').forEach((t) => { if (!session.missedRules.includes(t.rule)) session.missedRules.push(t.rule); });
      velo.set('session', session.missedRules.length ? 'rule' : 'result');
    }
    store.saveProfile();
    return { pen: p.en, profile: publicProfile(), arrest: r.arrest };
  });
  ipcMain.handle('session:vacation', e => {
    if(!watch.active||e.sender!==sessionWin?.webContents)throw Error('Занятие уже закрыто');
    const r = store.buyVacation();
    if (r.ok) session.vacation = true;
    return Object.assign(r, { profile: publicProfile() });
  });
  ipcMain.handle('session:end', (_e, { solved }) => {
    if(!watch.active||_e.sender!==sessionWin?.webContents)throw Error('Занятие уже закрыто');
    const p = store.profile;
    session.solved = !!solved;
    const timing=activity.finish();
    session.minutes = Math.max(1, Math.round(timing.seconds / 60));
    p.sessions++;
    p.queue = english.advanceQueue(p.queue, new Date());
    const acc = session.items.length ? Math.round((session.items.reduce((a, b) => a + b, 0) / session.items.length) * 100) : null;
    session.acc = acc;
    session.seconds = timing.seconds;
    if (session.completedPractice) session.writing = { total: session.completedPractice, first: session.practiceFirst };
    session.level = adaptState(session.subject).level;
    session.levelMax = adaptive.maxLevel(session.subject);
    const entry = { ...timing, completed: sessionWindow().completed, day: dayKey(new Date()), subject: session.subject, minutes: session.minutes, seconds: session.seconds, found: session.found, total: session.total, coins: session.coins, tasks: session.tasks, acc, answers: session.items.length, level: session.level };
    if (session.subject === 'en') {
      Object.assign(entry, { words: session.words, wordsOk: session.wordsOk });
      p.en = english.applyResult(enBank, p.en, { sessionEnd: true }, Date.now()).pen;
    }
    if(session.dictationScores)entry.dictationScores=session.dictationScores;
    if (session.writing) entry.writing = session.writing;
    entry.interrupted=false;
    log('Время занятия · '+entry.subject+' · выполнено '+entry.completed+' · ожидание '+timing.waitSeconds+' с · работа '+timing.seconds+' с · паузы '+timing.idleSeconds+' с');
    p.log = (p.log || []).concat([entry]).slice(-200);
    store.saveProfile();
    log(`Занятие окончено (${session.subject}): дел ${session.tasks}, улик ${session.found} из ${session.total}${session.subject === 'en' ? `, слов ${session.wordsOk} из ${session.words}` : ''}`);
    const s = store.settings;
    if (s.reportEachSession) {
      report('занятие', session.subject === 'en'
        ? telegram.enSessionText(s.childName, session, p, enBank)
        : telegram.sessionText(s.childName, session, p, content.rules));
    }
    else log('Отчёт после занятия выключен в настройках');
    closeSessionWindow();
    return true;
  });

  // Окно настроек. Всё, что меняет настройки, требует PIN.
  ipcMain.handle('settings:state', (event) => ({
    pilot: PILOT, update: updateSnapshot(),
    school:unlocked&&event.sender===settingsWin?.webContents?school.view(store.profile,content,enBank):null,
    automation: unlocked&&event.sender===settingsWin?.webContents?automation?.info():null,
    practice: unlocked && event.sender === settingsWin?.webContents ? practice.ensure(store.profile) : null,
    unlocked: unlocked || !store.hasPin(), settings: store.publicSettings(), profile: publicProfile(), inSession: watch.active,
    contentVersion: content.version, casesTotal: content.cases.length, logFile: path.join(app.getPath('userData'), 'oshibkin.log'),
    appVersion: app.getVersion(), rules: content.rules, english: englishSummary(), adapt: adaptSummary(), nextSubject: nextSubj || chooseSubject(),
  }));
  ipcMain.handle('settings:unlock', (_e, pin) => (unlocked = store.checkPin(pin)));
  const guard = (fn) => (...a) => { if (!(unlocked || !store.hasPin())) throw new Error('Нужен PIN'); return fn(...a); };
  ipcMain.handle('settings:school',guard((event,input)=>{
    if(!unlocked||event.sender!==settingsWin?.webContents)throw Error('Нужен PIN');
    school.save(store.profile,content,enBank,input);
    store.saveProfile();
    return true;
  }));
  ipcMain.handle('practice:words', guard((event, {word, rule, remove}) => {
    if (event.sender !== settingsWin?.webContents || watch.active) throw Error('Дождитесь окончания занятия.');
    const state = practice.ensure(store.profile);
    if (remove) state.words = state.words.filter(w => w.word !== word);
    else {
      const item = practice.add(state, word, rule);
      Object.assign(item, {rule, due:0, box:0});
    }
    store.saveProfile();
    return state;
  }));
  ipcMain.handle('practice:cycle',guard(async event=>{
    if(!unlocked||event.sender!==settingsWin?.webContents||!automation)throw Error('Проверка доступна родителю после ввода PIN.');
    log('DeepSeek · нажата кнопка проверки цикла');
    try{
      if(watch.active)throw Error('Дождитесь окончания занятия.');
      const result=await automation.tick(scheduled,true);
      log('DeepSeek · проверка завершена, запросов '+result.calls);
      return result;
    }catch(e){
      const text=/^(Цикл уже|Дождитесь|Сначала сохраните|Настройки изменены)/.test(e.message)?e.message:'Сбой локальной проверки · '+(e.code||e.name);
      log('DeepSeek · '+text);
      automation.event(text);
      throw Error(text);
    }
  }));
  ipcMain.handle('practice:auto',guard((event,patch)=>{
    if(!unlocked||event.sender!==settingsWin?.webContents||!automation)throw Error('Настройки DeepSeek недоступны');
    const info=patch?automation.configure(patch):automation.info();
    if(patch)checkSchedule();
    return info;
  }));
  ipcMain.handle('practice:advice', guard(async (event, {key, apply, word, phrase, weekly, generate}) => {
    if (event.sender !== settingsWin?.webContents) throw Error('Только для родителя');
    const state = practice.ensure(store.profile);
    let request;
    if(generate||(!apply&&phrase===undefined)){
      if(!automation)throw Error('Хранилище DeepSeek недоступно');
      ({key,request}=automation.client(key));
    }
    if(generate||(word&&phrase===undefined)){
      const single=word&&state.words.find(w=>w.word===word);
      if(word&&!single)throw Error('Сначала добавьте слово.');
      return compose(state,key,request,single);

    }
    if (word) {
      const item = state.words.find(w=>w.word===word);
      if (!item) throw Error('Сначала добавьте слово в словарь.');

      const checked=phrase?advisor.sentence(item.word,phrase):'';
      if(checked&&!core.fresh(store.profile,checked))throw Error('Эта фраза уже встречалась. Выберите другую.');
      item.phrase=checked;
      item.due = 0;
      store.saveProfile();
      return state;
    }
    if (apply) {
      if (!Object.hasOwn(practice.labels, apply)) throw Error('Неизвестная тема');
      state.focus = { rule:apply, until:state.round+5 };
      store.saveProfile();
      return state;
    }
    const advice=await advisor.analyze(state,key,request,weekly);
    if(weekly&&state===store.profile.practice)saveWeek(state,advice);
    return advice;
  }));
  ipcMain.handle('settings:save', guard((_e, patch) => {
    const s = store.saveSettings(patch);
    scheduler.setSettings(schedulerSettings());
    if (!PILOT) app.setLoginItemSettings({ openAtLogin: !!s.autostart });
    return store.publicSettings();
  }));
  ipcMain.handle('settings:pin', guard((_e, pin) => { store.setPin(pin); unlocked = true; return true; }));
  ipcMain.handle('settings:findChat', guard(async () => {
    const s = store.settings;
    const r = await notify.findChat(s, netFetch);
    if (r.ok) store.saveSettings(notify.channelOf(s) === 'vk' ? { vkPeerId: r.id } : { maxUserId: r.id });
    return Object.assign(r, { settings: store.publicSettings() });
  }));
  ipcMain.handle('settings:telegramTest', guard(() => report('проверка', `Детектив Ошибкин на связи. Отчёты о занятиях (${store.settings.childName}) будут приходить сюда.`)));
  ipcMain.handle('settings:stopSession', guard(() => { if (watch.active) { session.minutes = 0; closeSessionWindow(); } return true; }));
  ipcMain.handle('settings:startNow', guard((_e, subject) => { startNow(subject); return true; }));
  const updateAction=fn=>guard(event=>{
    if(PILOT||event.sender!==settingsWin?.webContents||!unlocked)throw Error('Войдите в родительский раздел.');
    fn();
    return updateSnapshot();
  });
  ipcMain.handle('settings:checkUpdates',updateAction(checkUpdates));
  ipcMain.handle('settings:installUpdate',updateAction(()=>appUpdates.install()));
  ipcMain.handle('settings:updateState',updateAction(()=>{}));
  ipcMain.handle('settings:resetProgress', guard(() => {
    store.profile = JSON.parse(JSON.stringify(PROFILE_DEFAULTS));
    store.saveProfile();
    return publicProfile();
  }));
  ipcMain.handle('settings:quit', guard(() => { allowSessionClose = true; app.exit(0); }));
  ipcMain.on('settings:lock', () => { unlocked = false; });
}

// ---------- запуск ----------

app.on('second-instance', openSettings);
app.on('window-all-closed', () => {}); // живём в трее, без окон не выходим

app.whenReady().then(() => {
  if (process.platform === 'win32') app.setAppUserModelId(PILOT ? 'ru.gramma.oshibkin.pilot' : 'ru.gramma.oshibkin');
  store = new Store(app.getPath('userData'));
  if(advisor.screenExisting(store.profile.practice)){
    const backup=path.join(store.dir,'progress.before-046.json');
    if(!fs.existsSync(backup)&&fs.existsSync(store.profileFile))fs.copyFileSync(store.profileFile,backup,fs.constants.COPYFILE_EXCL);
    store.saveProfile();
  }
  if(practice.repair(store.profile.practice)){
    const backup=path.join(store.dir,'progress.before-047.json');
    if(!fs.existsSync(backup)&&fs.existsSync(store.profileFile))fs.copyFileSync(store.profileFile,backup,fs.constants.COPYFILE_EXCL);
    store.saveProfile();
  }
  const practiceState=store.profile.practice;
  if(practiceState&&!practiceState.upgraded048){
    const backup=path.join(store.dir,'progress.before-048.json');
    if(!fs.existsSync(backup)&&fs.existsSync(store.profileFile))fs.copyFileSync(store.profileFile,backup,fs.constants.COPYFILE_EXCL);
    const latest=practiceState.reports?.at(-1);
    if(latest&&latest.at>Date.now()-7*86400000)
      practiceState.course=curriculum.create(practiceState,latest,advisor.report(practiceState,true),latest.at);
    const prior=[];
    for(const item of practiceState.extra||[]){
      if(item.excluded)continue;
      const match=prior.find(x=>advisor.similar(x.text,item.text));
      if(!item.usedAt&&match){
        item.excluded=true;
        advisor.reject(practiceState,item,'Повтор ситуации из «'+match.text+'»');
      }else prior.push(item);
    }
    practiceState.upgraded048=true;
    store.saveProfile();
  }
  if(practiceState&&!practiceState.upgraded049){
    const backup=path.join(store.dir,'progress.before-049.json');
    if(!fs.existsSync(backup)&&fs.existsSync(store.profileFile))fs.copyFileSync(store.profileFile,backup,fs.constants.COPYFILE_EXCL);
    advisor.upgrade049(practiceState);
    store.saveProfile();
  }
  if(practiceState&&!practiceState.upgraded050){
    const backup=path.join(store.dir,'progress.before-050.json');
    if(!fs.existsSync(backup)&&fs.existsSync(store.profileFile))fs.copyFileSync(store.profileFile,backup,fs.constants.COPYFILE_EXCL);
    advisor.upgrade050(practiceState);
    store.saveProfile();
  }
  content = updater.loadContent(app.getPath('userData'), path.join(ROOT, 'content', 'content.json'));
  try {
    enBank = updater.loadEnglish(app.getPath('userData'), path.join(ROOT, 'content', 'english.json'));
  } catch (e) {
    enBank = null;
    log('Английский банк не загрузился: ' + e.message);
  }
  try{
    automation=new (require('./automation').Automation)(store.dir,require('electron').safeStorage);
    if(automation.info().saved){
      try{automation.client();log('DeepSeek · сохранённый ключ доступен локально');}
      catch{log('DeepSeek · ключ недоступен');}
    }
    setInterval(checkSchedule,15*60000);
    setTimeout(checkSchedule,1000);
  }catch{log('Автоматизация DeepSeek отключена. Проверьте локальные настройки.');}
  setupRecovery();
  scheduler = new Scheduler(schedulerSettings(), { activeSec: store.profile.activeSec });
  if (PILOT) {
    velo = { set() {} };
    store.settings.autostart = false;
    registerIpc();
    openSettings();
    return;
  }
  velo = new VeloLink();
  velo.set('idle');
  appUpdates = updater.setupAppUpdates(log,()=>watch.active||!!sessionWin||scheduler.state!=='play'||watch.pauses.size>0,notifyUpdate,undefined,()=>{
    store.profile.activeSec=scheduler.activeSec;
    store.saveProfile();
  });
  if (!DEMO) app.setLoginItemSettings({ openAtLogin: !!store.settings.autostart });
  registerIpc();
  buildTray();
  if (!store.hasPin()) openSettings(); // первый запуск: родитель задаёт PIN
  setInterval(loop, 1000);
  setTimeout(checkUpdates, 30 * 1000);
  setInterval(checkUpdates, 6 * 3600 * 1000);
  log(`Запущено. Программа ${app.getVersion()}. Банк заданий v${content.version}${enBank ? `, английский v${enBank.version}` : ''}${DEMO ? ', демо-режим' : ''}`);
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  if (velo) velo.set('idle');
});
