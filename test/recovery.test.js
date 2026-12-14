const test=require('node:test'),assert=require('node:assert/strict');
const {SessionWatch}=require('../src/main/session-watch');
const en=require('../src/core/english');
function setup(){
  let time=0,n=0;
  const watch=new SessionWatch({now:()=>time,log:()=>{},open:()=>({id:++n,visible:true,isDestroyed(){return !!this.dead}}),visible:w=>w.visible,reveal:w=>w.visible=true});
  watch.start();watch.pulse(watch.win);
  return {watch,advance(ms){time+=ms;watch.tick()}};
}
test('sleep + lock in either order preserves window and elapsed active time',()=>{
 for(const order of [['sleep','lock'],['lock','sleep']]){
  const {watch:w,advance}=setup(),old=w.win;
  advance(2000);w.pause('sleep');w.pause('lock');old.visible=false;
  advance(86400000);w.resume(order[0]);assert.equal(old.visible,false);
  w.resume(order[1]);assert.equal(old.visible,true);assert.equal(w.win,old);assert.equal(w.elapsed,2000);
 }
});
test('hidden, missed suspend, stalled renderer and stale callbacks',()=>{
 const {watch:w,advance}=setup(),old=w.win;
 old.visible=false;advance(1000);assert.ok(old.visible);
 advance(900000);assert.equal(w.elapsed,1000);assert.equal(w.win,old);
 for(let i=0;i<21;i++)advance(1000);
 assert.equal(w.win.id,2);
 w.fault(old,'stale');w.pulse(old);assert.equal(w.ready,false);
 advance(5000);assert.equal(w.win.id,2);
});
test('destroyed window is replaced without finishing; normal exit stays closed',()=>{
 const {watch:w,advance}=setup();w.win.dead=true;advance(2100);assert.equal(w.win.id,2);
 w.stop();w.resume('sleep');advance(5000);assert.equal(w.win,null);
});
test('crash before first paint, bounded retries, keep completed session time',()=>{
 const {watch:w,advance}=setup();advance(1000);w.fault(w.win,'crash');advance(1000);assert.equal(w.win.id,2);assert.equal(w.elapsed,1000);
 w.fault(w.win,'again');advance(1000);assert.equal(w.win.id,2);advance(3000);assert.equal(w.win.id,3);
});
test('English-only weekend then both subjects on Monday',()=>{
 const s={subjectMode:'mix',ratioRu:2,ratioEn:1,weekendRatioRu:0,weekendRatioEn:1};
 let q;
 for(const day of [12,13,14]){
 const d=new Date(2026,11,day,12);
 for(let i=0;i<6;i++){
 assert.equal(en.nextSubject(s,q,d),day===14&&i%3!==2?'ru':'en');q=en.advanceQueue(q,d);
 }
 }
});
