const test=require('node:test'),assert=require('node:assert/strict');
const A=require('../src/main/advisor'),P=require('../src/core/practice'),C=require('../src/main/curriculum'),core=require('../src/core/content');
const response=obj=>({ok:true,json:async()=>({choices:[{message:{content:JSON.stringify(obj)}}]})});
function mistakes(){
 const s=P.ensure({});
 const cases=P.puzzles.filter(t=>t.rule==='case');
 for(const [i,answer] of ['предложный','дательный'].entries()){
   P.record(s,cases[i],[answer],'grammar',Date.now(),{session:i+1});
 }
 s.course=C.create(s,{applicable:true,rule:'slovar'},A.report(s,true));
 return s;
}
test('contrast drives four alternating fresh grammar tasks without network',()=>{
 const s=mistakes(),profile={};
 assert.equal(A.report(s,true).contrasts.length,2);
 for(const answer of ['дательный','предложный','дательный','предложный']){
   const t=C.pick(s,'grammar',profile.ruSeen);
   assert.equal(t.answer,answer);assert.equal(t.options.length,6);
   assert.ok(core.fresh(profile,t.text));core.mark(profile,t.text);
   C.note(s,'grammar','case',null,true);
 }
 assert.equal(C.goal(s,'grammar'),undefined);
 assert.equal(s.course.goals[0].first,4);
 assert.equal(C.goal(s,'commas',s.course.until),null);
});
test('only missing slots and one outstanding phrase sent again, approved tasks playable',async()=>{
 const s=mistakes();s.history.push({rule:'slovar',text:'собака',missed:true,stage:-1,mode:'edit',at:Date.now()});
 const grammar=['Редкий цветок расцвёл весной','Осенью деревья сбросили листву','Зелёный карандаш укатился под шкаф','Мы купили билеты в театр'];
const punctuation=['Мама купила сыр, хлеб и молоко','Ученик задумался, но ответил на вопрос','Брат собрал игрушки и вытер пыль'];
 const cases=['Дорога ведёт к деревне','В деревне открылась школа','Дети подошли к роще','В роще пели птицы'];
 let n=0;
 const items=await A.batch(s,'x',async(_,opts)=>{
   const input=JSON.parse(JSON.parse(opts.body).messages[1].content);
   n++;
   if(input.slots)return response({items:input.slots.map(({id,rule})=>({id,text:(rule?cases:punctuation)[id-1]}))});
   assert.equal(input.words[0].need,5-n);
   return response({items:[{text:n===3?'Собака сидела возле калитки':'Наша собака умеет плавать',word:'собака'}]});
 });
 assert.equal(n,4);
 const checked=await A.review(items,'x',async()=>response({reviews:items.map((_,id)=>({id,ok:true,reason:'Верно'}))}),s);
 assert.equal(checked.length,9);
 s.extra=checked;
 assert.equal(C.pick(s,'grammar',{}).answer,'дательный');
 assert.equal(C.pick(s,'commas',{}).mode,'commas');
 assert.ok(!P.plan(s)[0].answer);
});
test('long texts routed to appropriate formats, near duplicates and complete reports',async()=>{
 const text='Мой компас лежит в рюкзаке, но я редко его достаю';
 assert.equal(A.sentence('компас',text),text);
 const s=P.ensure({});s.extra=[{text,word:'компас',rule:'check'}];
 s.round=1;assert.notEqual(P.plan(s)[0].text,text);
 s.round=4;assert.equal(P.plan(s)[0].text,text);
 assert.ok(A.similar('За берёзой притаился маленький зайчонок','За берёзой спрятался маленький ёжик'));
 const reason='Слово '.repeat(240)+'Конец.';
 let payload;
 const report=await A.analyze(mistakes(),'x',async(_,o)=>{payload=JSON.parse(JSON.parse(o.body).messages[1].content);return response({rule:null,reason,next:reason})});
 assert.ok(report.reason.startsWith(reason));assert.equal(report.next,reason);
 assert.equal(payload.completeness.incomplete,undefined);
});

test('archive, migration and grade checks',()=>{
 const s=mistakes();
 s.course.goals[0].done=1;
 C.activate(s,null,A.report(s,true));
 assert.equal(s.courseHistory[0].goals[0].done,1);
 assert.equal(s.course.goals[0].done,0);
 s.extra=['Слово, сказанное вовремя, помогает людям','Компас помог нам найти дорогу в лесу','Компас помогает найти верный путь в густом лесу'].map(text=>({text}));
 A.upgrade049(s);A.upgrade049(s);
 assert.deepEqual(s.extra.map(x=>!!x.excluded),[true,false,true]);
 assert.equal(s.rejected.length,2);
 const T=require('../src/main/templates');
 for(const [rule,answers] of Object.entries(P.lists))for(const answer of answers){
   const slot=T.pattern(rule,answer,0);
   assert.equal(T.build(slot,slot.phrase).answer,answer);
   assert.throws(()=>T.build(slot,'Неверный вариант'));
 }
});
