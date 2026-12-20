// Окно родителя: PIN, отчёт, настройки.
'use strict';
(() => {
  const api = window.oshibkin;
  const core = window.OshibkinCore;
  const $ = (id) => document.getElementById(id);
  const NUM = ['intervalMin', 'sessionMinMin', 'sessionMaxMin', 'difficulty', 'warnSec', 'postponeSec', 'postponeLimit', 'idleStartSec', 'maxWaitPauseSec', 'vacationPrice', 'vacationsPerDay',
    'ratioRu', 'ratioEn', 'weekendRatioRu', 'weekendRatioEn', 'enNewWords', 'speechRate'];
  const TEXT = ['childName', 'quietFrom', 'quietTo', 'reportChannel', 'telegramToken', 'telegramChatId', 'vkToken', 'vkPeerId', 'maxToken', 'maxUserId', 'dailyReportAt', 'subjectMode', 'firstSubject', 'enWordDirection'];
  const BOOL = ['reportEachSession', 'autostart', 'voiceOn', 'ruPractice'];
  const TIME = ['quietFrom', 'quietTo', 'dailyReportAt'];
  let state = null;

  function say(id, msg, cls) {
    const el = $(id);
    el.className = 'toast ' + (cls || '');
    // Ошибки из main-процесса приходят с длинной приставкой Electron.
    el.textContent = String(msg || '').replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
  }

  async function load() {
    state = await api.invoke('settings:state');
    if (state.pilot) {
      document.title = 'Ошибкин · Тестовая сборка 0.4';
      $('checkUpdates').disabled = $('autostart').disabled = true;
      $('pilotNote').hidden = false;
      const actions=$('startRu').closest('.row');
      if(actions) $('main').querySelector('header').after(actions);
    }
    const needPin = !state.settings.hasPin;
    $('lock').hidden = state.unlocked && !needPin;
    $('main').hidden = !$('lock').hidden;
    if (needPin) {
      $('lockTitle').textContent = 'Придумайте PIN родителя';
      $('lockHelp').textContent = 'От 4 до 8 цифр. Без PIN нельзя менять настройки, прерывать занятие и выходить из программы.';
      $('pin2Wrap').hidden = false;
      $('pinOk').textContent = 'Сохранить PIN';
    } else {
      $('lockTitle').textContent = 'Введите PIN родителя';
      $('lockHelp').textContent = '';
      $('pin2Wrap').hidden = true;
      $('pinOk').textContent = 'Войти';
    }
    if (!$('lock').hidden) { $('pinIn').focus(); return; }
    fill();
    window.schoolPanel(api,state.school);
  }

  function fill() {
    const s = state.settings;
    NUM.concat(TEXT).forEach((k) => { $(k).value = s[k] == null ? '' : s[k]; });
    BOOL.forEach((k) => { $(k).checked = !!s[k]; });
    header();
  }

  function header() {
    showUpdate(state.update);
    $('ver').textContent = `Программа ${state.appVersion} · задания v${state.contentVersion}${state.inSession ? ' · идёт занятие' : ''}`;
    $('stopSession').disabled = !state.inSession;
    $('startNow').disabled = state.inSession;
    $('startRu').disabled = state.inSession;
    $('startEn').disabled = state.inSession || !state.english;
    $('nextSubj').textContent = state.english
      ? `Следующее занятие: ${state.nextSubject === 'en' ? 'английский (дело Интерпола)' : 'русский'}.`
      : 'Английский банк заданий не загрузился, все занятия по русскому.';
    const lr = state.profile.lastReport;
    $('tgLast').textContent = lr
      ? `Последняя отправка${lr.via ? ' в ' + lr.via : ''} (${lr.kind}): ${new Date(lr.at).toLocaleString('ru-RU')} — ${lr.ok ? 'доставлено' : 'ошибка: ' + lr.why}`
      : 'Отчётов ещё не отправлялось.';
    showChannel();
    $('logPath').textContent = `Журнал работы программы: ${state.logFile}`;
    report();
  }

  function report() {
    window.practicePanel(state.practice, api,state.automation);
    const p = state.profile;
    const R = core.rankOf(p.total, p.stats);
    const { rank, next } = R;
    const log = (p.log || []).slice(-60);
    const today = log.length ? log[log.length - 1].day : '';
    const sum = (arr, k) => arr.reduce((a, x) => a + (x[k] || 0), 0);
    const t = log.filter((x) => x.day === today);
    $('stats').innerHTML = '';
    [
      [rank.n, `звание · ${core.needText(R)} · правил поймано уверенно: ${R.mastered} из 10`],
      [p.coins, 'коинов в копилке'],
      [p.sessions, 'занятий всего'],
      [p.cleanCases, 'дел без единой ошибки'],
      [t.length ? `${sum(t, 'found')} из ${sum(t, 'total')}` : '—', 'улик за последний день'],
      [`${(p.seenCases || []).length} из ${state.casesTotal}`, `дел пройдено (банк v${state.contentVersion})`],
      [p.vacationPending ? 'да' : 'нет', 'отпуск ждёт'],
    ].forEach(([v, k]) => {
      const d = document.createElement('div');
      d.className = 'stat';
      d.innerHTML = '<div class="v"></div><div class="k"></div>';
      d.firstChild.textContent = v;
      d.lastChild.textContent = k;
      $('stats').append(d);
    });
    $('chips').innerHTML = '';
    Object.keys(state.rules).forEach((r) => {
      const st = p.stats[r];
      const c = document.createElement('span');
      c.className = 'chip' + (st ? (st.miss > st.ok ? ' weak' : st.ok > 0 ? ' strong' : '') : '');
      c.textContent = st ? `${state.rules[r].name}: верно ${st.ok}, ошибок ${st.miss}` : `${state.rules[r].name}: ещё не было`;
      $('chips').append(c);
    });
    englishReport();
    adaptReport();
    // По дням, свежие сверху.
    const latest=log.at(-1);
    $('lastTiming').textContent=latest?.waitSeconds==null?'Для прежних занятий время ожидания неизвестно.':
      'Последнее занятие · '+(latest.subject==='en'?'английский':'русский')+' · заданий '+latest.completed+' · до первого действия '+latest.waitSeconds+' с · работа '+latest.seconds+' с · паузы '+latest.idleSeconds+' с. Сон и блокировка не учитываются.';
    const days = {};
    log.forEach((x) => {
      const d = days[x.day] || (days[x.day] = { ru: 0, en: 0, found: 0, total: 0, words: 0, wordsOk: 0, coins: 0, minutes: 0,wait:0,idle:0,timed:0, accSum: 0, answers: 0 });
      if (x.subject === 'en') d.en++; else d.ru++;
      ['found', 'total', 'words', 'wordsOk', 'coins'].forEach((k) => { d[k] += x[k] || 0; });
      if (!(x.interrupted ?? (x.seconds > 600))) d.minutes += x.seconds ? x.seconds / 60 : (x.minutes || 0);
      if(x.waitSeconds!=null){d.timed++;d.wait+=x.waitSeconds;d.idle+=x.idleSeconds||0;}
      if (x.acc != null && x.answers) { d.accSum += x.acc * x.answers; d.answers += x.answers; }
    });
    $('log').innerHTML = '';
    const keys = Object.keys(days).sort().reverse().slice(0, 14);
    if (!keys.length) {
      const tr = document.createElement('tr');
      tr.innerHTML = '<td colspan="10">Занятий ещё не было</td>';
      $('log').append(tr);
    }
    keys.forEach((k) => {
      const d = days[k];
      const tr = document.createElement('tr');
      [k.split('-').reverse().join('.'), d.ru, d.en, `${d.found} из ${d.total}`, d.words ? `${d.wordsOk} из ${d.words}` : '—', d.answers ? `${Math.round(d.accSum / d.answers)} %` : '—', d.coins, Math.round(d.minutes * 10) / 10,d.timed?d.wait:'—',d.timed?d.idle:'—'].forEach((v) => {
        const td = document.createElement('td');
        td.textContent = v;
        tr.append(td);
      });
      $('log').append(tr);
    });
  }

  function adaptReport() {
    const a = state.adapt || {};
    $('adaptStats').innerHTML = '';
    [['ru', 'Русский'], ['en', 'Английский']].forEach(([k, name]) => {
      const x = a[k];
      if (!x || (k === 'en' && !state.english)) return;
      const d = document.createElement('div');
      d.className = 'stat';
      d.innerHTML = '<div class="v"></div><div class="k"></div>';
      d.firstChild.textContent = `${name}: ${x.level} из ${x.max}`;
      d.lastChild.textContent = `${x.label} · ${x.acc == null ? 'ответов пока нет' : `верно ${x.acc} % из последних ${x.answers} ответов`}`;
      $('adaptStats').append(d);
    });
    const note = $('diffNote');
    if (note) {
      const shift = Number(a.shift) || 0;
      const target = a.target || { lo: 75, hi: 85 };
      const diff = a.difficulty == null ? 1 : a.difficulty;
      const move = shift > 0 ? `уровень выше на ${shift}` : shift < 0 ? `уровень ниже на ${-shift}` : 'уровень без сдвига';
      note.textContent = `Коэффициент ${String(diff).replace('.', ',')}: ${move}, целевая точность ${target.lo}–${target.hi} %.`;
    }
  }

  function englishReport() {
    const e = state.english;
    $('enReport').hidden = !e;
    if (!e) return;
    $('enStats').innerHTML = '';
    [
      [e.rank, 'звание Интерпола'],
      [`${e.learned} из ${e.wordsTotal}`, 'слов выучено (повторены 3 раза)'],
      [e.introduced, 'слов показано'],
      [e.patrol ? 'патруль' : e.chapter, e.patrol ? 'все главы пройдены' : `глава · ${e.topic}`],
      [e.patrol ? '—' : `${Math.min(e.clues, e.need)} из ${e.need}`, e.patrol ? 'улики' : `улик против: ${e.villain}`],
      [e.arrested.length, 'бандитов арестовано'],
      [e.sessions, `английских занятий (банк v${e.version})`],
    ].forEach(([v, k]) => {
      const d = document.createElement('div');
      d.className = 'stat';
      d.innerHTML = '<div class="v"></div><div class="k"></div>';
      d.firstChild.textContent = v;
      d.lastChild.textContent = k;
      $('enStats').append(d);
    });
    $('enChips').innerHTML = '';
    e.rules.forEach((r) => {
      const c = document.createElement('span');
      const st = r.st;
      c.className = 'chip' + (st ? (st.miss > st.ok ? ' weak' : st.ok > 0 ? ' strong' : '') : '');
      c.textContent = st ? `${r.name}: верно ${st.ok}, ошибок ${st.miss}` : `${r.name}: ещё не было`;
      $('enChips').append(c);
    });
  }

  function collect() {
    const patch = {};
    for (const k of TIME) {
      const v = $(k).value.trim();
      if (v && !/^([01]?\d|2[0-3]):[0-5]\d$/.test(v)) throw new Error(`Время «${v}» нужно в виде ЧЧ:ММ`);
    }
    NUM.forEach((k) => { patch[k] = Number($(k).value); });
    TEXT.forEach((k) => { patch[k] = $(k).value.trim(); });
    BOOL.forEach((k) => { patch[k] = $(k).checked; });
    if (!(patch.intervalMin >= 5)) throw new Error('Интервал — не меньше 5 минут');
    return patch;
  }

  async function save() {
    const patch = collect();
    state.settings = await api.invoke('settings:save', patch);
    // Коэффициент влияет на подписи в блоке «Сложность» — обновляем их сразу после сохранения.
    try {
      const st = await api.invoke('settings:state');
      state.adapt = st.adapt;
      adaptReport();
    } catch (_) { /* подписи обновятся при следующем открытии окна */ }
    return state.settings;
  }

  $('pinOk').onclick = async () => {
    const pin = $('pinIn').value.trim();
    try {
      if (!state.settings.hasPin) {
        if (!/^\d{4,8}$/.test(pin)) return say('pinToast', 'PIN — от 4 до 8 цифр', 'bad');
        if (pin !== $('pin2In').value.trim()) return say('pinToast', 'PIN не совпадает', 'bad');
        await api.invoke('settings:pin', pin);
      } else if (!(await api.invoke('settings:unlock', pin))) {
        $('pinIn').value = '';
        return say('pinToast', 'Неверный PIN', 'bad');
      }
      $('pinIn').value = '';
      $('pin2In').value = '';
      say('pinToast', '');
      load();
    } catch (e) {
      say('pinToast', e.message, 'bad');
    }
  };
  ['pinIn', 'pin2In'].forEach((id) => { $(id).onkeydown = (e) => { if (e.key === 'Enter') $('pinOk').click(); }; });

  $('lockBtn').onclick = () => { $('ruKey').value = ''; api.send('settings:lock'); load(); };

  $('save').onclick = async () => {
    try {
      await save();
      say('saveToast', 'Сохранено', 'good');
    } catch (e) {
      say('saveToast', e.message, 'bad');
    }
  };

  // Показываем поля только выбранного канала.
  function showChannel() {
    const ch = $('reportChannel').value || 'telegram';
    document.querySelectorAll('[data-ch]').forEach((el) => { el.hidden = !el.dataset.ch.split(' ').includes(ch); });
    $('findHelp').textContent = ch === 'vk'
      ? 'Сначала напишите сообществу любое сообщение из своего ВК.'
      : 'Сначала напишите боту любое сообщение в MAX.';
  }
  $('reportChannel').onchange = showChannel;

  $('findChat').onclick = async () => {
    try {
      await save();
      say('tgToast', 'Ищу…');
      const r = await api.invoke('settings:findChat');
      if (r.ok) {
        state.settings = r.settings;
        $('vkPeerId').value = r.settings.vkPeerId || '';
        $('maxUserId').value = r.settings.maxUserId || '';
        say('tgToast', `Нашёл: ${r.name}. Теперь нажмите «Отправить проверочное сообщение».`, 'good');
      } else say('tgToast', r.why, 'bad');
    } catch (e) {
      say('tgToast', e.message, 'bad');
    }
  };

  $('tgTest').onclick = async () => {
    try {
      await save();
      say('tgToast', 'Отправляю…');
      const r = await api.invoke('settings:telegramTest');
      say('tgToast', r.ok ? 'Сообщение отправлено, проверьте телефон' : r.why, r.ok ? 'good' : 'bad');
    } catch (e) {
      say('tgToast', e.message, 'bad');
    }
  };

  const act = (id, ch, okMsg) => {
    $(id).onclick = async () => {
      try {
        const r = await api.invoke(ch);
        say('actToast', typeof okMsg === 'function' ? okMsg(r) : okMsg, 'good');
        state = await api.invoke('settings:state');
        header();
      } catch (e) {
        say('actToast', e.message, 'bad');
      }
    };
  };
  act('startNow', 'settings:startNow', 'Дело открыто');
  const startSubj = (id, subj) => {
    $(id).onclick = async () => {
      try {
        await api.invoke('settings:startNow', subj);
        say('actToast', 'Дело открыто', 'good');
        state = await api.invoke('settings:state');
        header();
      } catch (e) {
        say('actToast', e.message, 'bad');
      }
    };
  };
  startSubj('startRu', 'ru');
  startSubj('startEn', 'en');
  act('stopSession', 'settings:stopSession', 'Занятие прервано');
  function showUpdate(u){
    $('updateBox').hidden=!!state.pilot;
    if(!u||state.pilot)return;
    state.update=u;
    const {phase,version,percent,busy}=u;
    const ready=phase==='ready';
    const progress=$('updateProgress');
    const status={
      idle:'Обновления программы',
      checking:'Проверяем наличие обновлений…',
      current:'Установлена последняя версия '+state.appVersion,
      available:'Доступна версия '+version+'. Начинаем загрузку…',
      downloading:'Версия '+version+' · загружено '+percent+'%',
      ready:'Версия '+version+' готова к установке',
      installing:'Устанавливаем '+version+'. Программа перезапустится…',
      error:u.message
    };
    $('updateText').textContent=status[phase]||status.idle;
    $('updateText').style.color=phase==='error'?'#ffab94':'';
    progress.hidden=!['checking','available','downloading'].includes(phase);
    if(phase==='downloading')progress.value=percent;
    else progress.removeAttribute('value');
    const check=$('checkUpdates');
    check.hidden=ready||phase==='installing';
    check.disabled=['checking','available','downloading'].includes(phase);
    check.textContent=phase==='error'?'Повторить попытку':'Проверить обновления';
    $('installUpdate').hidden=!ready;
    $('installUpdate').disabled=busy;
    $('updateHint').hidden=!ready;
    $('updateHint').textContent=busy?'Установка доступна после занятия и обратного отсчёта.':
      'При установке программа перезапустится. Сохраните изменения настроек. Автоматическая установка — после 10 минут простоя.';
    $('bankStatus').textContent=[u.bankStatus,'Русский v'+u.contentVersion,u.englishVersion?'Английский v'+u.englishVersion:''].filter(Boolean).join(' · ');
    if(u.contentVersion&&state.contentVersion!==u.contentVersion){
      state.contentVersion=u.contentVersion;
      $('ver').textContent='Программа '+state.appVersion+' · задания v'+state.contentVersion+(state.inSession?' · идёт занятие':'');
    }
  }
  async function updateAction(channel){
    if(!state||state.pilot||$('main').hidden)return;
    try{showUpdate(await api.invoke(channel));}
    catch(e){showUpdate({...state.update,phase:'error',message:'Не удалось выполнить действие. Откройте родительский раздел заново.'});}
  }
  $('checkUpdates').onclick=()=>{
    showUpdate({...state.update,phase:'checking'});
    updateAction('settings:checkUpdates');
  };
  $('installUpdate').onclick=()=>{
    $('installUpdate').disabled=true;
    updateAction('settings:installUpdate');
  };
  api.on('settings:updateStatus',u=>{if(state&&!$('main').hidden)showUpdate(u);});
  setInterval(()=>{if(state?.update?.phase==='ready')updateAction('settings:updateState');},2500);

  $('changePin').onclick = async () => {
    try {
      await api.invoke('settings:pin', $('newPin').value.trim());
      $('newPin').value = '';
      say('actToast', 'PIN изменён', 'good');
    } catch (e) {
      say('actToast', 'PIN — от 4 до 8 цифр', 'bad');
    }
  };

  // Опасные кнопки срабатывают со второго нажатия.
  const twice = (id, label, fn) => {
    let armed = false;
    $(id).onclick = async () => {
      if (!armed) {
        armed = true;
        $(id).textContent = 'Точно? Нажмите ещё раз';
        setTimeout(() => { armed = false; $(id).textContent = label; }, 4000);
        return;
      }
      await fn();
    };
  };
  twice('reset', 'Сбросить прогресс', async () => {
    state.profile = await api.invoke('settings:resetProgress');
    state.practice = null;
    report();
    say('actToast', 'Прогресс сброшен', 'good');
  });
  twice('quit', 'Выйти из программы', () => api.invoke('settings:quit'));

  // Обновить отчёт, когда занятие началось или закончилось.
  const refresh = () => { if (!$('main').hidden) api.invoke('settings:state').then((s) => { state = s; header(); }); };
  window.addEventListener('focus', refresh);
  api.on('settings:changed', refresh);
  load();
})();
