'use strict';
const units=require('./spotlight');
const P=require('../core/practice');
const C=require('../core/content');
const EN=require('../core/english');
const {dayKey}=require('./store');

function weeks(now=new Date()){
  const start=new Date(now.getFullYear(),now.getMonth(),now.getDate(),12);
  start.setDate(start.getDate()-(start.getDay()+6)%7);
  const day=n=>new Date(start.getFullYear(),start.getMonth(),start.getDate()+n,12);
  return [0,7].map(n=>({start:dayKey(day(n)),end:dayKey(day(n+6))}));
}
function catalog(content,bank){
  const ru=Object.entries(P.labels).filter(([id])=>id==='comma'||content.drills[id]?.length||
    [...P.dictations,...P.puzzles].some(t=>t.rule===id)).map(([id,label])=>({id,label}));
  const en=bank?[
    ...Object.entries(units).map(([id,t])=>({id:'s4-'+id,label:'Spotlight 4 · '+t.label})),
    ...Object.entries(bank.rules).filter(([k])=>bank.drills[k]?.length).map(([id,r])=>({id,label:r.name})),
    ...bank.chapters.map(c=>({id:'words-'+c.id,label:'Слова · '+c.topic}))
  ]:[];
  return {ru,en};
}
function view(profile,content,bank,now){
  const dates=weeks(now);
  return {topics:catalog(content,bank),weeks:dates.map(d=>({...d,...profile.school?.[d.start]}))};
}
function save(profile,content,bank,input,now){
  const dates=weeks(now),topics=catalog(content,bank);
  if(!dates.some(d=>d.start===input?.start))throw Error('Неделя сменилась. Откройте настройки заново.');
  const school=Object.fromEntries(dates.map(d=>[d.start,profile.school?.[d.start]||{}]));
  const plan={};
  for(const lang of ['ru','en']){
    if(!Array.isArray(input[lang])||!input[lang].every(k=>topics[lang].some(t=>t.id===k)))
      throw Error('Недоступная тема. Откройте настройки заново.');
    plan[lang]=[...new Set(input[lang])];
  }
  school[input.start]=plan;
  profile.school=school;
}
function russian(profile,content,rule){
  const s=P.ensure(profile);
  C.migrate(profile,content);
  if(rule==='comma')return P.punctuationTask(s,profile.ruSeen);
  const fresh=t=>!t.usedAt&&!t.excluded&&t.rule===rule&&C.fresh(profile,t.text)&&!C.keys(t.text).some(k=>s.used?.includes(k));
  const item=[...(s.extra||[]),...P.puzzles,...P.dictations].find(fresh);
  if(item)return item.mode?{...item}:{...item,mode:'visual',punctuation:item.text.includes(',')};
  if(!content.drills[rule]?.length)return null;
  const d=C.pickDrill(content,profile,rule);
  if(d)return {mode:'edit',title:P.labels[rule],intro:'Найди и исправь ошибки в записке.',text:d.text,kind:'drill',caseTitles:[],drillRules:[rule]};
  return null;
}
function english(profile,bank,id,seen){
  if(id.startsWith('s4-')){
    const u=units[id.slice(3)];
    if(!u)return null;
    const index=profile.schoolWords?.[id]||0;
    for(let i=0;i<u.items.length;i++){
      const n=(index+i)%u.items.length;
      if(!seen.includes(n))return {mode:'quiz',label:u.label,...u.items[n],itemIndex:n};
    }
    return null;
  }
  const pen=EN.ensure(profile.en);
  if(id.startsWith('words-')){
    const chapter=bank.chapters.find(c=>'words-'+c.id===id);
    const pool=chapter?.words.filter(w=>bank.words[w])||[];
    if(!pool.length)return null;
    const index=profile.schoolWords?.[id]||0;
    const words=pool.slice(index%pool.length).concat(pool.slice(0,index%pool.length)).filter(w=>!seen.includes(w)).slice(0,3);
    if(!words.length)return null;
    return {mode:'vocabulary',words};
  }
  const list=bank.drills[id]||[];
  const d=EN.pickDrill(bank,pen,id);
  if(!d)return null;
  for(let i=0;i<list.length;i++){
    const n=(list.indexOf(d.text)+i)%list.length;
    if(!seen.includes(n))return {mode:'note',rule:id,text:list[n],itemIndex:n};
  }
}
function next(profile,content,bank,session){
  if(session.schoolPending)return session.schoolPending;
  const lang=session.subject;
  const list=session.schoolTopics||[];
  if(session.schoolDone)return null;
  const cursors=profile.schoolCursor?.[session.schoolStart];
  const index=cursors?.[lang]||0;
  for(let offset=0;offset<list.length;offset++){
    const pos=(index+offset)%list.length;
    const id=list[pos];
    const task=lang==='ru'?russian(profile,content,id):english(profile,bank,id,cursors?.seen?.[id]||[]);
    if(!task)continue;
    return session.schoolPending={...task,idTopic:id,position:pos};
  }
  return null;
}
function complete(profile,session){
  const t=session.schoolPending;
  if(!t)return;
  const key=session.schoolStart;
  if(!profile.schoolCursor?.[key])profile.schoolCursor={[key]:{}};
  profile.schoolCursor[key][session.subject]=t.position+1;
  if(session.subject==='en'){
    const seen=profile.schoolCursor[key].seen||={};
    (seen[t.idTopic]||=[]).push(...(t.words||[t.itemIndex]));
  }
  if(t.mode==='quiz'||t.mode==='vocabulary'){
    const counts=profile.schoolWords||={};
    counts[t.idTopic]=(counts[t.idTopic]||0)+(t.words?.length||1);
  }
  session.schoolPending=null;
  session.schoolDone=(session.schoolDone||0)+1;
}
module.exports={weeks,catalog,view,save,next,complete};
