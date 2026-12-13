const test=require('node:test'),assert=require('node:assert/strict');
const P=require('../src/core/practice'),A=require('../src/main/advisor');
const t={...P.commaBank[1],mode:'audio',punctuation:true};
test('70/30 with and without network, rotating visual and audio',()=>{
  const state=P.ensure({});
  state.extra=[{word:'берег',text:'Снег растаял, и показался берег',rule:'check'}];
  let visual=0,audio=0;
  for(let block=0;block<32;block++){
    let n=0;
    for(let i=0;i<10;i++){
      const task=P.plan(state)[0];
      if(task.punctuation){n++;if(task.mode==='audio')audio++;else visual++;}
      P.record(state,task,[task.text],task.mode,Date.now(),{});
    }
    assert.equal(n,3);
  }
  assert.equal(visual,audio);
});
test('independent comma and spelling stages, no double penalty for missing words',()=>{
  const omitted=t.text.replace(',',''),bad=t.text.replace('нн','н');
  const state=P.ensure({});
  const row=P.record(state,t,[omitted,t.text],'audio',Date.now(),{session:11});
  assert.equal(row.spelling,0);assert.equal(row.punctuation.stage,1);assert.equal(state.words.length,0);
  const report=A.report(state);
  assert.equal(report.counts.double.first,1);assert.equal(report.counts.comma.self,1);assert.equal(report.words.length,0);
  const next=P.record(state,t,[bad,t.text],'audio',Date.now(),{session:12});
  assert.equal(next.spelling,1);assert.equal(next.punctuation.stage,0);
  assert.equal(state.words[0].word,'путешественники');
  assert.equal(P.check(t,'Путешественники продолжили путь').comma,null);
  for(const a of [t.text.replace(',',',,'),omitted.replace(' ', ', '),t.text+','])assert.equal(P.check(t,a).comma,false);
  assert.ok(P.check(t,t.text+'.').ok);
  assert.ok(P.check({...t,punctuation:false},omitted).ok);
});
test('editor rejection archive and context-sensitive duplicate screen',async()=>{
  const state={extra:[]};
  for(const [a,b] of [
    ['Собака громко лает на яркую звезду','Собака громко лает на луну'],
    ['Животные пьют воду из чистого ручья','Животные пьют воду из лесного ручья'],
    ['В субботу робот покажет детям модель лунохода','В субботу робот покажет нам новую модель']
  ]){
    assert.ok(A.similar(a,b));state.extra.push({text:a},{text:b});
  }
  assert.ok(A.screenExisting(state));assert.ok(!A.screenExisting(state));
  assert.equal(state.rejected.length,3);assert.equal(state.extra.filter(x=>x.excluded).length,3);
  assert.equal(A.sentence('устали',t.text),t.text);
  const f=async()=>({ok:true,json:async()=>({choices:[{message:{content:JSON.stringify({reviews:[{id:0,ok:false,reason:'Неверная форма'}]})}}]})});
  assert.deepEqual(await A.review([t],'x',f,state),[]);
  assert.equal(state.rejected.at(-1).reason,'Неверная форма');
});
