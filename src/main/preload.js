// Мост между окнами и программой: только перечисленные действия.
'use strict';
const { contextBridge, ipcRenderer } = require('electron');

const SEND = ['phone:read', 'phone:later', 'phone:menu', 'settings:lock'];
const INVOKE = [
  'practice:next', 'practice:save', 'practice:words', 'practice:advice', 'practice:auto', 'practice:cycle',
  'adapt:report', 'session:data', 'session:task', 'session:quiz', 'session:vacation', 'session:end', 'en:data', 'en:save',
  'settings:state', 'settings:unlock', 'settings:save', 'settings:pin', 'settings:telegramTest', 'settings:findChat',
  'settings:stopSession', 'settings:startNow', 'settings:checkUpdates', 'settings:resetProgress', 'settings:quit',
];
const ON = ['phone:update', 'settings:changed'];

// Only a rendered activity with controls counts as ready. Never send the answers.
let activeMs=0, last=performance.now(), paused=false;
function clock(){
  const now=performance.now(),delta=now-last;
  if(!paused&&delta>=0&&delta<10000)activeMs+=delta;
  last=now;
  return activeMs;
}
if(/\/session(?:-en)?\.html$/.test(location.pathname)){
  ipcRenderer.on('session:pause',(_,value)=>{last=performance.now();paused=value;});
  setInterval(()=>{
    clock();
    if(document.querySelector('#card button, #card input, #card textarea'))
      ipcRenderer.send('session:pulse');
  },1500);
}

contextBridge.exposeInMainWorld('oshibkin', {
  clock,
  send(ch, data) { if (SEND.includes(ch)) ipcRenderer.send(ch, data); },
  invoke(ch, data) { return INVOKE.includes(ch) ? ipcRenderer.invoke(ch, data) : Promise.reject(new Error('нет такого действия')); },
  on(ch, fn) { if (ON.includes(ch)) ipcRenderer.on(ch, (_e, d) => fn(d)); },
});
