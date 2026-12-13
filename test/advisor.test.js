const test=require('node:test'),assert=require('node:assert/strict');
const A=require('../src/main/advisor'), P=require('../src/core/practice'), C=require('../src/core/content'), bank=require('../content/content.json');
const fake=data=>async()=>({ok:true,json:async()=>({choices:[{message:{content:JSON.stringify(data)}}]})});
const row={session:1,at:Date.now(),mode:'edit',missed:true,stage:-1,rule:'slovar',text:'Собака'};
test('weekly, coverage, abstention and repeated evidence',async()=>{
  const state={history:[row,row,row,{...row,session:2,at:row.at-8*86400000}]};
  for(const rule of Object.keys(bank.rules))assert.ok(P.labels[rule]);
  const data=A.report(state,true);
  assert.equal(data.previous7.slovar.total,1);
  assert.equal(data.counts.slovar.modes.edit.missed,3);
  const request=fake({rule:'slovar',reason:'Проверить'});
  assert.equal((await A.analyze(state,'x',request,true)).applicable,false);
  assert.equal((await A.analyze(state,'x',request)).applicable,true);
  assert.equal((await A.analyze(state,'x',fake({rule:null,reason:'Мало данных'}))).applicable,false);
  await assert.rejects(A.analyze({history:[{...row,stage:0,missed:false}]},'x',request));
});
test('batch only keeps supplied targets and valid text',async()=>{
  const items=await A.batch({history:[row]},'x',fake({items:[
    {word:'собака',text:'Собака заметила маленького робота.'},{word:'собака',text:'Без слова нельзя'},
    {word:'кот',text:'Кот ловит мышь'}]}));
  assert.equal(items.length,1);
  const state=P.ensure({});state.extra=items;
  assert.equal(P.plan(state)[0].text,items[0].text);
});
test('completed sentences stay excluded after history rolls over',()=>{
  const profile={},state=P.ensure(profile);
  C.migrate(profile,bank);
  for(let i=0;i<320;i++){
    const tasks=P.plan(state,Date.now(),profile.ruSeen);
    assert.equal(tasks.length,2);
    for(const t of tasks){
      assert.ok(C.fresh(profile,t.text),t.text);
      C.mark(profile,t.text);
      P.record(state,t,[t.answer||t.text],t.mode,Date.now(),{});
    }
  }
});
test('classic tasks exhaust without recycling',()=>{
  const profile={seenCases:[bank.cases[0].title],drillIndex:{comma:1}};
  C.migrate(profile,bank);
  assert.ok(!C.fresh(profile,bank.cases[0].text));
  for(let i=0;i<500;i++){
    const t=C.buildTask(bank,profile,'case+drill');
    if(!t)return assert.ok(i>50);
    assert.ok(C.fresh(profile,t.text));C.mark(profile,t.text);
  }
  assert.fail('loop');
});
test('retry only missing quantities and preserve valid sentences',async()=>{
  let calls=0;
  const items=await A.batch({history:[row,{...row,text:'Пенал'}]},'x',async(_,opts)=>{
    const messages=JSON.parse(opts.body).messages;
    const grammar=['Редкий цветок расцвёл весной','Осенью деревья сбросили листву','Зелёный карандаш укатился под шкаф','Мы купили билеты в театр'];
const punctuation=['Мама купила сыр, хлеб и молоко','Ученик задумался, но ответил на вопрос','Брат собрал игрушки и вытер пыль'];
    const slots=JSON.parse(messages[1].content).slots;
    if(slots)return fake({items:slots.map(({id,rule})=>({id,text:(rule?grammar:punctuation)[id-1]}))})();
    assert.match(messages[0].content,/иероглиф/);
    if(calls++) {
      assert.deepEqual(JSON.parse(messages[1].content).words.map(x=>[x.word,x.need]),[['собака',1],['пенал',calls===2?2:1]]);
      return fake({items:[{word:'пенал',text:'Пенал лежит на столе'}]})();
    }
    return fake({items:[{word:'собака',text:'Собака заметила маленького робота'},{word:'пенал',text:'Пенал лежит на 桌'}]})();
  });
  assert.equal(calls,3);assert.equal(items.length,9);
  assert.ok(items.every(x=>!x.text.includes('桌')));
});
test('cap retries and reject mixed scripts',async()=>{
  let n=0;
  await assert.rejects(A.generate('кот','x',async()=>{n++;return fake({text:'Кот ловит 鼠'})()}));
  assert.equal(n,3);
  for(const text of ['Кот ловит мышь�','Кот лoвит мышь','Кот ловит 𠀀'])assert.throws(()=>A.sentence('кот',text));
});

test('editor sees only candidates, strict ids and explicit approval',async()=>{
  const items=['Собака заметила маленького робота','Собака плывёт по воздуху','Собака ждёт субботу чтобы бежать к реке'].map(text=>({text,word:'собака',private:'hidden'}));
  const reviews=[2,0,1].map(id=>({id,ok:id!==1,reason:'Проверено'}));
  const result=await A.review(items,'x',async(_,opts)=>{
    assert.ok(!opts.body.includes('hidden'));
    assert.equal(JSON.parse(opts.body).messages.length,2);
    return fake({reviews})();
  });
  assert.deepEqual(result,[items[0]]);
  for(const bad of [[],reviews.slice(1),[reviews[0],...reviews.slice(0,2)],reviews.map(r=>({...r,ok:'true'}))])
    await assert.rejects(A.review(items,'x',fake({reviews:bad})));
});
test('legacy single-word dictation, repeated attempts and separate signs',()=>{
  const h=[{...row,text:'путешественники',mode:'audio',rule:'double',attempts:Array(4).fill('путешественики'),errors:[{index:0,got:'путешественики'}]},
    {...row,text:'пьют',rule:'razdel'},{...row,text:'подъезда',rule:'razdel',stage:0,missed:false}];
  const data=A.report({history:h});
  assert.equal(data.words[0].rule,'double');assert.equal(data.words[0].sameWrongAttempts,4);
  assert.equal(data.signs.ъ.first,1);assert.equal(data.signs.ь.first,0);
  assert.ok(!JSON.stringify(data).includes('путешественики'));
});