'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const P=require('../src/core/practice');
const core=require('../src/core/content');
const AD=require('../src/core/adaptive');
const advisor=require('../src/main/advisor');
const day=86400000;
test('банк пилота: уникальные задания, все падежи и однозначные варианты',()=>{
  assert.ok(new Set(P.dictations.map(t=>t.text)).size>=40);
  assert.ok(new Set(P.puzzles.map(t=>t.text)).size>=60);
  assert.equal(new Set(P.puzzles.filter(t=>t.rule==='case').map(t=>t.answer)).size,6);
  for(const task of P.puzzles){
    assert.ok(task.ask && task.why && P.labels[task.rule]);
    if(task.options) assert.equal(new Set(task.options.map(P.norm)).size,task.options.length,task.text);
  }
});
test('закрытые вопросы можно решить без клавиатуры, пропуски проверяют письмо',()=>{
  for(const q of P.puzzles){
    if(q.text.includes('_')){assert.equal(q.options,undefined);continue;}
    if(q.rule==='case')assert.equal(new Set(q.options).size,6);
    const words=q.answer.split(' ');
    assert.equal(words.length,q.fields?.length||1);
    for(const word of words)assert.ok(q.options.map(P.norm).includes(word));
  }
});
test('второе изменение уровня блокируется, ответы продолжают учитываться',()=>{
  const start=AD.record({},'ru',Array(6).fill(1),1000,1);
  assert.equal(start.change,1);
  const next=AD.record(start.state,'ru',Array(10).fill(0),2000,1,true);
  assert.equal(next.change,0);
  assert.equal(next.state.since,10);
});
test('внешняя фраза требует целевого слова, одобрение сохраняет контекст',async()=>{
  const p=P.ensure({});
  const item=P.add(p,'трава');
  assert.throws(()=>advisor.sentence('трава','Здесь растёт цветок'));
  assert.throws(()=>advisor.sentence('трава','<script>трава</script>'));
  const sample=await advisor.generate(item.word,'test',async(_,req)=>{
    const payload=JSON.parse(req.body);
    assert.equal(payload.messages[1].content,'трава');
    return {ok:true,json:async()=>({choices:[{message:{content:'{"text":"На поляне растёт трава."}'}}]})};
  });
  assert.equal(P.plan(p)[0].text,'трава');
  item.phrase=sample;
  assert.equal(P.plan(p)[0].text,'На поляне растёт трава');
});
test('самопроверка различает количество, место и разбор',()=>{
  const task=P.puzzles[0];
  for(const stage of [2,3,-1]){
    const attempts=Array(stage===-1?4:stage).fill('родительный');
    if(stage!==-1)attempts.push('дательный');
    const row=P.record(P.ensure({}),task,attempts,'grammar',0,{});
    assert.equal(row.stage,stage);
  }
});
test('старый профиль и банк',()=>{
  const old={sessions:211,coins:600,stats:{x:{ok:5}},en:{words:{}}};
  const copy=structuredClone(old);
  const p=P.ensure(old);
  assert.equal(p,P.ensure(old));
  delete old.practice;
  assert.deepEqual(old,copy);
  for(const t of P.dictations){
    assert.ok(P.labels[t.rule]);
    assert.ok(P.norm(t.text).split(' ').includes(P.norm(t.word)));
  }
  for(const t of P.puzzles)assert.ok(t.answer&&t.why&&P.labels[t.rule]);
});
test('вставка и пропуск не портят оставшуюся фразу',()=>{
  assert.deepEqual(P.diff('Мяч упал на траву','Мяч на траву!'),[{index:1,got:''}]);
  assert.deepEqual(P.diff('У реки','У новой реки'),[{index:1,got:'новой',extra:true}]);
  assert.deepEqual(P.diff('На траву','на раву'),[{index:1,got:'раву'}]);
  assert.deepEqual(P.diff('Ёж, кот','еж кот.'),[]);
});
test('самопроверка, словарь, интервалы, возврат при ошибке',()=>{
  const state=P.ensure({});
  const task=P.dictations[0];
  const row=P.record(state,task,['Путешественики заметили маяк',task.text],'audio',day,{});
  assert.equal(row.stage,1);
  const word=state.words[0];
  assert.equal(word.box,0);
  assert.equal(P.plan(state,day)[0].word,'путешественники');
  let now=day;
  for(const delay of [1,3,7,14,30,30]){
    P.record(state,task,[task.text],'audio',now,{});
    assert.equal(word.due,now+delay*day);
    now=word.due;
  }
  const oldBox=word.box,oldDue=word.due;
  P.record(state,task,['маяк'],'audio',now,{});
  assert.equal(word.box,oldBox);assert.equal(word.due,oldDue);
  P.record(state,task,['Путешественики заметили маяк'],'audio',now,{});
  assert.equal(word.box,0);
  assert.equal(word.due,now);
});
test('слова родителя и контроль без повтора',()=>{
  const p=P.ensure({});
  P.add(p,'Трава');
  P.add(p,'трава');
  assert.equal(p.words.length,1);
  assert.throws(()=>P.add(p,'<script>'));
  assert.throws(()=>P.add(p,'Два слова'));
  const seen=new Set();
  for(let i=0;i<12;i++){
    const t=P.plan(p)[1];
    assert.ok(!seen.has(t.text));
    seen.add(t.text);
    P.record(p,t,[t.answer],t.mode,day,{});
  }
});
test('последние 20 результатов и ограниченный вес вместо накопления',()=>{
  const stats={x:{ok:161,miss:49}};
  const before=core.ruleWeight(stats,'x');
  assert.ok(before<2);
  for(let i=0;i<25;i++)Object.assign(stats,core.applyStats(stats,[{t:'e',rule:'x',state:'ok'}]));
  assert.equal(stats.x.recent.length,20);
  assert.ok(core.ruleWeight(stats,'x')<before);
  assert.deepEqual(AD.noteTime({sec:{a:10}},'a',28200).sec,{a:10});
});
test('анализ отправляет только агрегаты и отвергает неизвестные рекомендации',async()=>{
  const state={history:Array(4).fill({rule:'double',text:'секрет',attempts:['личное'],stage:1,mode:'audio'})};
  const fake=rule=>async(url,opts)=>{
    assert.ok(!/секрет|личное|test-key/.test(opts.body));
    return {ok:true,json:async()=>({choices:[{message:{content:JSON.stringify({rule,reason:'Повторить'})}}]})};
  };
  assert.equal((await advisor.analyze(state,'test-key',fake('double'))).rule,'double');
  await assert.rejects(advisor.analyze(state,'test-key',fake('slovar')));
});
