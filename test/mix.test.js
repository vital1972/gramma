const test=require('node:test'),assert=require('node:assert/strict');
const P=require('../src/core/practice'),A=require('../src/main/advisor');
test('mixed lesson quota across sessions and clickable punctuation',()=>{
 const s=P.ensure({});
 for(let b=0;b<30;b++){
   const tally={};
   for(let i=0;i<10;i++){
     const k=P.slot(s);tally[k]=(tally[k]||0)+1;
     if(k==='commas'){
       const task=P.punctuationTask(s);
       assert.ok(task);
       assert.ok(P.check(task,task.text).ok);
       const parts=task.text.replaceAll(',','').split(' ');
       if(task.wrong)parts[task.wrong-1]+=',';
       assert.ok(!P.check(task,parts.join(' ')).ok);
       P.record(s,task,[task.text],task.mode,Date.now(),{});
     }
     s.mix=(s.mix||0)+1;
   }
   assert.deepEqual(tally,{commas:3,edit:3,writing:2,grammar:2});
 }
 assert.equal(A.report(s).counts.comma.total,90);
 assert.equal(s.round,0);
});
test('missing sentence tail vs missing letter, no fake vocabulary',()=>{
 const s=P.ensure({}),t={...P.commaBank[1],mode:'visual',punctuation:true};
 const x=P.record(s,t,Array(4).fill('Путешественники устали'),'visual',Date.now(),{});
 assert.equal(x.spelling,0);assert.equal(x.stage,-1);
 assert.equal(x.coverage.correct,2);assert.equal(x.coverage.total,5);
 assert.equal(x.coverage.fragment,true);assert.equal(x.punctuation.first,null);
 assert.equal(s.words.length,0);assert.deepEqual(A.batchWords(s),[]);
 for(const w of ['продолжили','путь','но'])P.add(s,w,'check','dictation');
 P.add(s,'вчера','slovar','parent');
 assert.ok(P.repair(s));assert.deepEqual(s.words.map(w=>w.word),['вчера']);
 const y=P.record(s,t,['Путешественики устали, но продолжили путь'],'visual',Date.now(),{});
 assert.equal(y.coverage.missingLetters,1);assert.equal(y.coverage.complete,true);
 assert.equal(y.spelling,-1);assert.equal(y.punctuation.first,true);
 assert.equal(A.batchWords(s)[0].word,'путешественники');
});