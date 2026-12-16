const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
const preload=fs.readFileSync(require.resolve('../src/main/preload'),'utf8');
function page(name){
 const handlers={};
 vm.runInNewContext(preload,{
   require:()=>({contextBridge:{exposeInMainWorld(){}},ipcRenderer:{}}),
   location:{pathname:'/src/renderer/'+name+'.html'},
   document:{getElementById:()=>null},setInterval(){},
   window:{addEventListener:(k,cb)=>(handlers[k]??=[]).push(cb)}
 });
 return (type,editable=false,props={})=>{
   let blocked=false,stop=false;
   const event={type,target:{matches:()=>editable},preventDefault(){blocked=true},stopImmediatePropagation(){stop=true},...props};
   for(const fn of handlers[type]||[]){fn(event);if(stop)break;}
   return blocked;
 };
}
for(const name of ['session','session-en'])test(name+' protects sample and permits own corrections',()=>{
 const blocked=page(name);
 for(const evt of ['copy','selectstart','cut','dragstart','contextmenu'])assert.ok(blocked(evt));
 for(const evt of ['drop','paste'])assert.ok(blocked(evt,true));
 for(const inputType of ['insertFromPaste','insertFromPasteAsQuotation','insertFromDrop','insertFromYank'])
   assert.ok(blocked('beforeinput',true,{inputType}));
 for(const opts of [{ctrlKey:true,code:'KeyV'},{ctrlKey:true,shiftKey:true,code:'KeyV'},{shiftKey:true,code:'Insert'}])
   assert.ok(blocked('keydown',true,opts));
 assert.ok(blocked('keydown',false,{ctrlKey:true,code:'KeyA'}));
 assert.ok(!blocked('keydown',true,{ctrlKey:true,code:'KeyA'}));
 assert.ok(!blocked('selectstart',true));
 for(const inputType of ['insertText','deleteContentBackward','historyUndo'])assert.ok(!blocked('beforeinput',true,{inputType}));
});
test('parent settings allow paste',()=>assert.ok(!page('settings')('paste',true)));
