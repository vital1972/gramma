// Мост между окнами и программой: только перечисленные действия.
'use strict';
const { contextBridge, ipcRenderer } = require('electron');

const SEND = ['phone:read', 'phone:later', 'phone:menu', 'settings:lock'];
const INVOKE = [
  'settings:school', 'school:next', 'practice:next', 'practice:save', 'practice:words', 'practice:advice', 'practice:auto', 'practice:cycle',
  'adapt:report', 'session:data', 'session:task', 'session:quiz', 'session:vacation', 'session:end', 'en:data', 'en:save',
  'settings:state', 'settings:unlock', 'settings:save', 'settings:pin', 'settings:telegramTest', 'settings:findChat',
  'settings:stopSession', 'settings:startNow', 'settings:checkUpdates', 'settings:installUpdate', 'settings:updateState', 'settings:resetProgress', 'settings:quit',
];
const ON = ['phone:update', 'settings:changed','settings:updateStatus'];

// Only a rendered activity with controls counts as ready. Never send the answers.
const clock=()=>ipcRenderer.sendSync('session:clock');
if(/\/session(?:-en)?\.html$/.test(location.pathname)){
  // Ограничения только в занятии. В настройках родителя вставка нужна для ключей.
  const editable=target=>target?.matches?.('textarea,input:not([type]),input[type="text"]');
  const block=e=>{
    e.preventDefault();
    e.stopImmediatePropagation();
    if(editable(e.target)&&['paste','drop','beforeinput','keydown'].includes(e.type)){
      const hint=document.getElementById('manualEntry');
      if(hint)hint.textContent='Напиши ответ самостоятельно. Вставка отключена.';
    }
  };
  for(const type of ['paste','dragstart','dragover','drop','contextmenu'])
    window.addEventListener(type,block,true);
  for(const type of ['copy','cut','selectstart'])
    window.addEventListener(type,e=>{if(!editable(e.target))block(e);},true);
  window.addEventListener('beforeinput',e=>{
    if(/^insertFrom(Paste|Drop|Yank)/.test(e.inputType))block(e);
  },true);
  window.addEventListener('keydown',e=>{
    const ctrl=e.ctrlKey||e.metaKey;
    if((ctrl&&e.code==='KeyV')||(e.shiftKey&&e.code==='Insert'))return block(e);
    if(ctrl&&!editable(e.target)&&['KeyA','KeyC','KeyX','Insert'].includes(e.code))block(e);
  },true);
  const input=e=>{
    if(!e.isTrusted||e.repeat||e.isComposing)return;
    if(e.type==='keydown'&&['Control','Shift','Alt','Meta','CapsLock','Escape','Tab'].includes(e.key))return;
    if(document.querySelector('#card button, #card input, #card textarea'))ipcRenderer.send('session:activity');
  };
  for(const type of ['pointerdown','keydown','input'])window.addEventListener(type,input,true);
  setInterval(()=>{
    if(document.querySelector('#card button, #card input, #card textarea'))
      ipcRenderer.send('session:pulse');
  },1500);
}

contextBridge.exposeInMainWorld('oshibkin', {
  clock, finishClock:()=>ipcRenderer.sendSync('session:clock',true),
  send(ch, data) { if (SEND.includes(ch)) ipcRenderer.send(ch, data); },
  invoke(ch, data) { return INVOKE.includes(ch) ? ipcRenderer.invoke(ch, data) : Promise.reject(new Error('нет такого действия')); },
  on(ch, fn) { if (ON.includes(ch)) ipcRenderer.on(ch, (_e, d) => fn(d)); },
});
