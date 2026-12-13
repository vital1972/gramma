'use strict';
const P=require('../core/practice');
const C=require('../core/content');
const week=7*86400000;
const topics={case:'падеж',gender:'род',number:'число',part:'часть речи',declension:'склонение',conjugation:'спряжение'};
const dat='дательный',prep='предложный';
function details(rows){
  const mistakes=[];
  for(const h of rows){
    if(h.mode!=='grammar'||!Object.hasOwn(topics,h.rule)||h.stage===0)continue;
    const expected=h.expected||P.puzzles.find(t=>t.text===h.text)?.answer;
    const chosen=h.attempts?.[0];
    const options=P.lists[h.rule];
    if(options.includes(chosen)&&options.includes(expected))mistakes.push({rule:h.rule,expected,chosen});
  }
  return mistakes.slice(-30);
}
function create(state,report,data,now=Date.now()){
  const errors=data.contrasts||[];
  const pairs=errors.filter(t=>t.rule==='case'&&[dat,prep].includes(t.expected)&&[dat,prep].includes(t.chosen));
  const priority=report?.applicable?report.rule:null;
  const grammar=pairs.length>=2?'case':Object.hasOwn(topics,priority)?priority:
    errors.slice().sort((a,b)=>Number(data.repeated.includes(b.rule))-Number(data.repeated.includes(a.rule)))[0]?.rule;
  const focus=priority&&!Object.hasOwn(topics,priority)&&priority!=='comma'?priority:null;
  const words=data.words.filter(t=>t.writing||t.rule===focus).sort((a,b)=>Number(b.rule===focus)-Number(a.rule===focus)).slice(0,6);
  const goals=[];
  if(grammar){
    const answers=grammar==='case'&&pairs.length>=2?[dat,prep]:[...new Set(errors.filter(x=>x.rule===grammar).flatMap(x=>[x.expected,x.chosen]))].slice(0,3);
    if(grammar==='case'&&pairs.length>=2&&errors.some(x=>x.rule==='case'&&[x.expected,x.chosen].includes('родительный')))answers.push('родительный');
    const recommendation=priority===grammar?report:null;
    const legacy=recommendation?.next?.match(/([1-6]) из ([3-6]) верных/);
    const count=legacy?Number(legacy[2]):recommendation?.count;
    const limit=Number.isInteger(count)&&count>=3&&count<=6?count:answers.length===3?5:4;
    const target=legacy?Number(legacy[1]):recommendation?.success;
    const success=Number.isInteger(target)&&target>0&&target<=limit?target:undefined;
    goals.push({kind:'grammar',rule:grammar,answers,label:P.labels[grammar]+(answers.length?' · '+answers.join(' / '):''),limit,success});
  }
  if(words.length||focus)goals.push({kind:'writing',rule:focus,words:words.map(x=>x.word),label:'Письмо · '+(words.map(x=>x.word).join(', ')||P.labels[focus]),limit:4});
  if(focus)goals.push({kind:'edit',rule:focus,label:'Корректура · '+P.labels[focus],limit:3});
  goals.push({kind:'commas',rule:'comma',label:priority==='comma'?'Запятые · дополнительная проверка':'Запятые · закрепление',limit:3});
  for(const goal of goals){goal.done=0;goal.first=0;}
  return {created:now,until:now+week,goals};
}
function goal(state,kind,now=Date.now()){
  return state.course?.until>now?state.course.goals.find(g=>g.kind===kind&&g.done<g.limit):null;
}
const pairs=[
 ['Мы подошли к старой мельнице','Утром на мельнице закипела работа','мельнице'],
 ['Лодка плыла по узкой речке','В речке водились пескари','речке'],
 ['Мы пошли по тихой улице','На улице зажглись фонари','улице'],
 ['Поезд приближался к платформе','На платформе нас встретили друзья','платформе'],
 ['Мы спустились к лодке','На лодке ждали пассажиры','лодке'],
 ['Мы шли по лесной дороге','На дороге остались следы','дороге'],
 ['Садовник подошёл к яблоне','На яблоне созрели плоды','яблоне'],
 ['Кошка подбежала к калитке','На калитке висел замок','калитке']
];
function grammarTask(rule,text,word,answer,why){
  if(!Object.hasOwn(topics,rule)||!P.lists[rule].includes(answer))throw Error('Недопустимый вариант ответа');
  return {mode:'grammar',text,word,rule,answer,why,ask:'Определи '+topics[rule]+' слова «'+word+'».',options:P.lists[rule]};
}
function pick(state,kind,seen,base,now=Date.now()){
  const g=goal(state,kind,now);
  const fresh=t=>!t.usedAt&&!t.excluded&&C.fresh({ruSeen:seen},t.text)&&!state.used?.includes(P.norm(t.text));
  const bank=(state.extra||[]).filter(fresh);
  if(kind==='commas'){
    const generated=bank.find(t=>t.mode==='commas');
    return (state.commaRound||0)%3===1&&base?.wrong?base:generated||base;
  }
  if(kind==='grammar'){
    const generated=bank.filter(t=>t.mode==='grammar');
    if(!g)return generated[0]||base;
    const want=g.answers[g.done%g.answers.length];
    const matches=t=>t.rule===g.rule&&(!want||t.answer===want);
    const ready=generated.find(matches);
    if(ready)return ready;
    if(g.rule==='case'&&want==='родительный'){
      for(const [text,word] of [['Около школы выросла берёза','школы'],['Около реки стояла палатка','реки'],['Около башни собрались туристы','башни']])
        if(fresh({text}))return grammarTask('case',text,word,want,'Около чего? Родительный падеж.');
    }
    if(g.rule==='case'&&[dat,prep].includes(want)){
      for(const [a,b,word] of pairs){
        const text=want===dat?a:b;
        if(fresh({text}))return grammarTask('case',text,word,want,
          want===dat?(a.includes(' к ')?'К чему?':'По чему?')+' Дательный падеж.':'Где? В чём или на чём? Предложный падеж.');
      }
    }
    return P.puzzles.find(t=>matches(t)&&fresh(t))||generated.find(t=>t.rule===g.rule)||base;
  }
  if(kind!=='writing'||!g||!base||base.review)return base;
  const pool=bank.concat(P.dictations,P.commaBank).filter(t=>!t.mode&&fresh(t)&&t.text.split(' ').length>=(base.mode==='visual'?3:base.punctuation?5:4)&&
    t.text.includes(',')===base.punctuation&&t.text.split(' ').length<=(base.mode==='visual'?8:base.punctuation?12:9));
  const words=g.words.slice(g.done).concat(g.words.slice(0,g.done));
  const match=words.map(w=>pool.find(t=>t.word===w)).find(Boolean)||pool.find(t=>t.rule===g.rule);
  return match?{...match,mode:base.mode,punctuation:base.punctuation,why:match.why||'Сверь написание с образцом.'}:base;
}
function note(state,kind,rule,word,first,answer){
  const g=goal(state,kind);
  if(!g)return;
  if(kind==='grammar'&&answer&&g.answers.length&&!g.answers.includes(answer))return;
  if(kind==='writing'?!(g.words.includes(word)||rule===g.rule):rule!==g.rule)return;
  g.done++;if(first)g.first++;
}
function activate(state,report,data,now=Date.now()){
  const next=create(state,report,data,now);
  if(state.course)(state.courseHistory||=[]).push({...state.course,ended:Math.min(now,state.course.until)});
  state.course=next;
}
module.exports={activate,details,create,goal,pick,note,grammarTask,topics};
