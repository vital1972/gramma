'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const S=require('../src/main/school');
const units=require('../src/main/spotlight');
const c=require('../content/content.json'),b=require('../content/english.json');
const sunday=new Date(2027,0,3,23,59);
const session=(subject,...schoolTopics)=>({subject,schoolTopics,schoolStart:'2026-12-28'});
test('Local school week, New Year, next plan, expiry and reset',()=>{
  const p={};
  const [a,d]=S.weeks(sunday);
  assert.deepEqual(a,{start:'2026-12-28',end:'2027-01-03'});
  S.save(p,c,b,{start:a.start,en:[],ru:['case','case']},sunday);
  S.save(p,c,b,{start:d.start,en:['s4-quantity'],ru:[]},sunday);
  assert.deepEqual(S.view(p,c,b,sunday).weeks[0].ru,['case']);
  assert.throws(()=>S.save(p,c,b,{start:a.start,ru:['ps3'],en:[]},sunday));
  const monday=new Date(2027,0,4);
  assert.throws(()=>S.save(p,c,b,{start:a.start,ru:[],en:[]},monday));
  assert.deepEqual(S.view(p,c,b,monday).weeks[0].en,['s4-quantity']);
  S.save(p,c,b,{start:d.start,en:[],ru:[]},monday);
  assert.deepEqual(p.school[d.start].en,[]);
  assert.equal(p.school[a.start],undefined);
});
test('Every offered school topic produces a task',()=>{
  for(const [lang,list] of Object.entries(S.catalog(c,b))){
    for(const {id} of list){
      const t=S.next({},c,b,session(lang,id));
      assert.ok(t?.text||t?.words.length,id);
    }
  }
});
test('Only completed tasks advance the independent queues, one per lesson',()=>{
  const p={};
  for(const expected of ['case','comma','case']){
    const s=session('ru','case','comma');
    const t=S.next(p,c,b,s);
    assert.equal(t.idTopic,expected);
    assert.equal(S.next(p,c,b,s),t);
    S.complete(p,s);
    assert.equal(S.next(p,c,b,s),null);
    const en=session('en','words-london');
    assert.equal(S.next(p,c,b,en).words.length,3);
    S.complete(p,en);
  }
});
test('Weekly English pool stops after distinct questions',()=>{
  for(const id of ['s4-quantity','ps3','words-london']){
    const p={},seen=new Set();
    for(let i=0;i<150;i++){
      const s=session('en',id),t=S.next(p,c,b,s);
      if(!t)break;
      for(const item of t.words||[t.text]){
        assert.ok(!seen.has(item),item);
        seen.add(item);
      }
      S.complete(p,s);
    }
    assert.equal(seen.size,id==='ps3'?b.drills.ps3.length:id==='s4-quantity'?36:b.chapters[0].words.length);
  }
});
test('Original grammar and vocabulary questions have distinct options and feedback',()=>{
  for(const {items} of Object.values(units)){
    assert.equal(new Set(items.map(i=>i.text)).size,items.length);
    for(const t of items){
      assert.ok(t.hint&&t.options.includes(t.answer)&&t.options.length>=2);
      assert.equal(new Set(t.options).size,t.options.length);
    }
  }
  for(const a of ['much','many','a lot of'])assert.equal(units.quantity.items.filter(t=>t.answer===a).length,12);
});
