const test=require('node:test'),assert=require('node:assert/strict');
const A=require('../src/main/advisor'),C=require('../src/main/curriculum'),P=require('../src/core/practice'),T=require('../src/main/templates');
test('different situations on Saturday, duplicate action',()=>{
 assert.ok(!A.similar('В субботу ребята играли в мяч','В субботу мы пекли пирог'));
 assert.ok(!A.similar('В субботу мы пойдём в кино','В субботу мы пойдём к реке'));
 assert.ok(A.similar('В субботу мы пойдём в кино','Мы пойдём в кино'));
});
test('format-specific editor payload',async()=>{
 const t={word:'субботу',text:'В субботу ребята играли в мяч',rule:'slovar'};
 let data;
 const out=await A.review([t],'mock',async(_,opts)=>{
 data=JSON.parse(JSON.parse(opts.body).messages[1].content);
 return {ok:true,json:async()=>({choices:[{message:{content:JSON.stringify({reviews:[{id:0,ok:true,reason:'Верно'}]})}}]})};
 });
 assert.equal(data.previous,undefined);assert.equal(data.candidates[0].mode,'dictation');assert.equal(out.length,1);
});
test('substitution affects recall but does not teach a misspelling',()=>{
 const s=P.ensure({}),task={mode:'visual',word:'далёкую',text:'Мы увидели далёкую планету',rule:'check'};
 const h=P.record(s,task,['Мы увидели удаленную планету'],'visual',Date.now());
 assert.equal(h.stage,-1);assert.equal(h.spelling,0);assert.equal(h.coverage.assessed,3);
 assert.deepEqual(h.coverage.substitutions,[2]);assert.equal(s.words.length,0);
 assert.equal(A.report(s,true).completeness.substitutions,1);assert.equal(A.batchWords(s).length,0);
 const error=P.record(s,task,['Мы увидели долекую планету'],'visual',Date.now());
 assert.equal(error.spelling,-1);assert.equal(s.words.length,1);
});
test('structured and legacy recommendation match actual grammar slots',()=>{
 const data={words:[],repeated:['case'],contrasts:['дательный','родительный','дательный'].map(expected=>({rule:'case',expected,chosen:'предложный'}))};
 for(const recommendation of [{count:4,success:3},{next:'Успех: 3 из 4 верных без подсказки.'}]){
 const s={};C.activate(s,{rule:'case',applicable:true,...recommendation},data);
 const g=C.goal(s,'grammar');assert.equal(g.limit,4);assert.equal(g.success,3);
 assert.deepEqual(T.grammar(s).map(t=>t.answer),['дательный','предложный','родительный','дательный']);
 }
});
