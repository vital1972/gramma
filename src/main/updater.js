// Обновления с GitHub: банки заданий (content/content.json и content/english.json в ветке main) и сама программа (релизы).
'use strict';
const fs = require('fs');
const path = require('path');
const core = require('../core/content');
const { writeJson } = require('./store');

const REPO = 'vital1972/gramma';
const CONTENT_URL = `https://raw.githubusercontent.com/${REPO}/main/content/content.json`;

const ENGLISH_URL = `https://raw.githubusercontent.com/${REPO}/main/content/english.json`;
const english = require('../core/english');

// Берём банк заданий: скачанный (если новее и без ошибок) или встроенный в программу.
function loadBank(userDir, bundledFile, fileName, validate) {
  const bundled = JSON.parse(fs.readFileSync(bundledFile, 'utf8'));
  try {
    const local = JSON.parse(fs.readFileSync(path.join(userDir, fileName), 'utf8'));
    if ((local.version || 0) > (bundled.version || 0) && validate(local).length === 0) return local;
  } catch (e) {
    /* скачанного банка нет */
  }
  return bundled;
}

async function updateBank(userDir, current, url, fileName, validate, fetchImpl) {
  const f = fetchImpl || fetch;
  try {
    const r = await f(url, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
    if (!r.ok) return { updated: false, why: `HTTP ${r.status}` };
    const next = await r.json();
    if ((next.version || 0) <= ((current && current.version) || 0)) return { updated: false, why: 'уже последняя версия' };
    const problems = validate(next);
    if (problems.length) return { updated: false, why: 'в новом банке ошибки: ' + problems.slice(0, 3).join('; ') };
    writeJson(path.join(userDir, fileName), next);
    return { updated: true, content: next };
  } catch (e) {
    return { updated: false, why: 'нет связи' };
  }
}

const loadContent = (userDir, bundledFile) => loadBank(userDir, bundledFile, 'content.json', core.validate);
const updateContent = (userDir, current, fetchImpl) => updateBank(userDir, current, CONTENT_URL, 'content.json', core.validate, fetchImpl);
const loadEnglish = (userDir, bundledFile) => loadBank(userDir, bundledFile, 'english.json', english.validate);
const updateEnglish = (userDir, current, fetchImpl) => updateBank(userDir, current, ENGLISH_URL, 'english.json', english.validate, fetchImpl);

// Обновление программы через electron-updater. Ставим только когда занятия нет.
function describeError(e) {
  const msg=String(e?.code||'')+' '+String(e?.message||'');
  if(/ENOSPC|disk full/i.test(msg))return 'Недостаточно места на диске.';
  if(/EACCES|EPERM|access denied/i.test(msg))return 'Windows отказала в доступе к файлу.';
  if(/sha512|checksum|signature|sha256/i.test(msg))return 'Файл не прошёл проверку целостности.';
  if(/timeout|timed.out/i.test(msg))return 'GitHub не ответил вовремя.';
  if(/ENOTFOUND|EAI_AGAIN|network|ERR_NAME|ERR_INTERNET|ECONN|net::/i.test(msg))return 'Не удалось связаться с GitHub. Проверьте подключение к интернету.';
  if(/404|not found/i.test(msg))return 'Файлы обновления пока недоступны на GitHub.';
  return 'Не удалось завершить обновление. Повторите попытку.';
}

function setupAppUpdates(log,isBusy,notify=()=>{},engine,beforeInstall=()=>{}){
  let state={phase:'idle'},running=false;
  const snapshot=()=>({...state,busy:isBusy()});
  function set(phase,details={}){
    state={phase,...details};
    if(phase!=='downloading')log('Обновление программы · '+phase+' '+(state.version||state.message||''));
    notify(snapshot());
  }
  function fail(e){
    if(state.phase==='error'||state.phase==='ready')return;
    set('error',{message:describeError(e)});
  }
  function install(){
    if(state.phase!=='ready'||isBusy())return snapshot();
    try{
      beforeInstall();
      set('installing',{version:state.version});
      engine.quitAndInstall(true,true);
    }catch(e){fail(e);}
    return snapshot();
  }
  async function check(){
    if(running||['ready','installing'].includes(state.phase))return;
    running=true;
    set('checking');
    try{
      if(!engine)engine=require('electron-updater').autoUpdater;
      if(!attached)attach();
      const r=await engine.checkForUpdates();
      if(!r)throw Error('updater unavailable');
      if(r.downloadPromise)await r.downloadPromise;
      if(['checking','available','downloading'].includes(state.phase))throw Error('incomplete update');
    }catch(e){fail(e);}
    finally{running=false;}
  }
  let attached=false;
  function attach(){
    engine.autoDownload=true;
    engine.autoInstallOnAppQuit=true;
    engine.on('error',fail);
    engine.on('update-not-available',()=>set('current'));
    engine.on('update-available',info=>set('available',{version:info.version}));
    engine.on('download-progress',info=>{
      if(!['available','downloading'].includes(state.phase))return;
      const percent=Math.min(99,Math.max(0,Math.floor(info.percent||0)));
      if(percent!==state.percent)set('downloading',{version:state.version,percent});
    });
    engine.on('update-downloaded',info=>{
      set('ready',{version:info.version});
      log('Скачана версия '+info.version+', готова к установке');
    });
    engine.on('update-cancelled',()=>fail(Error('cancelled')));
    attached=true;
  }
  return {check,snapshot,install,maybeInstall(idleSec){if(idleSec>600&&state.phase==='ready')install();}};
}

module.exports = { loadContent, updateContent, loadEnglish, updateEnglish, setupAppUpdates, CONTENT_URL, ENGLISH_URL };
