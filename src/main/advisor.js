'use strict';
const { labels,dictations,commaBank,usableWord } = require('../core/practice');

const course=require('./curriculum');
const T=require('./templates');
const day=86400000;
function summary(rows){
  const out={};
  for(const x of rows.history||rows){
    if(!Object.hasOwn(labels,x.rule))continue;
    const row=out[x.rule]||={total:0,first:0,self:0,missed:0,hint:0,wrong:0,retry:0,modes:{}};
    const mode=x.choice?'choice':x.mode;
    const kind=x.missed?'missed':x.hinted||x.stage>=2?'hint':x.stage===0?'first':
      x.stage<0?'wrong':x.choice||x.mode==='edit'?'retry':'self';
    row.total++;row[kind]++;
    const m=row.modes[mode]||={};
    m[kind]=(m[kind]||0)+1;
  }
  return out;
}
// Передаём эталонные слова, но не произвольный ввод, даты или идентификаторы.
function targets(rows){
  const words=new Map();
  for(const x of rows){
    if(x.stage===0||x.mode==='grammar'||x.rule==='comma'||!Object.hasOwn(labels,x.rule))continue;
    const expected=x.text?.toLowerCase().replaceAll(',','').split(' ')||[];
    const list=x.mode==='edit'?[x.text]:(x.errors||[]).filter(e=>!e.extra&&e.got&&!x.coverage?.substitutions?.includes(e.index)).map(e=>expected[e.index]);
    for(const item of list){
      const word=item?.toLowerCase().replace(/,$/,'');
      if(!usableWord(word)||!/^[а-яё-]{2,35}$/.test(word))continue;
      const focus=x.target||(expected.length===1?expected[0]:dictations.find(t=>t.text===x.text)?.word);
      const rule=x.mode==='edit'||word===focus?x.rule:'check';
      const entry=words.get(word)||{word,rule,missed:0,writing:0,edit:0,omitted:0};
      if(entry.rule==='check')entry.rule=rule;
      if(x.mode!=='edit'&&x.attempts?.length){
        const attempts=x.attempts.map(a=>a.trim().toLowerCase().replaceAll(',',''));
        const got=x.errors?.find(e=>!e.extra&&expected[e.index]===word)?.got;
        if(got)entry.sameWrongAttempts=Math.max(entry.sameWrongAttempts||0,attempts.filter(a=>a.split(/\s+/).includes(got)).length);
      }
      if(x.mode!=='edit'&&x.errors?.some(e=>expected[e.index]===word&&!e.got))entry.omitted++;
      entry[x.missed?'missed':x.mode==='edit'?'edit':'writing']++;
      words.set(word,entry);
    }
  }
  return [...words.values()].sort((a,b)=>b.writing-a.writing||b.missed-a.missed).slice(0,30);
}
function report(state,weekly=false,now=Date.now()){
  const rows=state.history.filter(x=>Object.hasOwn(labels,x.rule)).flatMap(x=>{
    if(x.mode==='commas')return [x];
    if(x.coverage&&!(x.coverage.assessed??x.coverage.written))return x.punctuation?.first!=null?[{rule:"comma",mode:x.mode,at:x.at,session:x.session,stage:x.punctuation.stage}]:[];
    const ortho={...x,stage:['audio','visual'].includes(x.mode)?x.spelling??x.stage:x.stage};
    if(x.coverage&&[...x.coverage.omitted,...(x.coverage.substitutions||[])].includes(x.text.toLowerCase().replaceAll(',','').split(' ').indexOf(x.target)))ortho.rule='check';
    if(!x.punctuation||x.punctuation.first===null)return [ortho];
    return [ortho,{rule:'comma',mode:x.mode,at:x.at,session:x.session,stage:x.punctuation.stage}];
  });
  const period=(a,b)=>rows.filter(x=>x.at>now-a*day&&x.at<=now-b*day);
  const current=weekly?period(7,0):rows.slice(-150);
  const counts=summary(current);
  const repeated=Object.keys(counts).filter(rule=>new Set(current.filter(x=>x.rule===rule&&x.stage!==0&&x.session).map(x=>x.session)).size>=2);
  const sessions=r=>new Set(r.map(x=>x.session).filter(Boolean)).size;
  const eligible=Object.keys(counts).filter(k=>counts[k].first<counts[k].total);
  const signs={};
  for(const x of current.filter(x=>x.rule==='razdel')){
    const word=x.mode==='edit'?x.text:x.target;
    const sign=word?.match(/[ъь](?=[еёюя])/i)?.[0];
    if(sign){const row=signs[sign]||={first:0,total:0};row.total++;row.first+=Number(x.stage===0);}
  }
  const writing=state.history.filter(x=>x.coverage&&(!weekly||x.at>now-7*day)).slice(-150);
  const completeness=writing.reduce((a,x)=>{
    a.substitutions+=x.coverage.substitutions?.length||0;
    a.assessed+=x.coverage.assessed??x.coverage.written;
    a.missingLetters+=x.coverage.missingLetters||0;a.expected+=x.coverage.total;a.written+=x.coverage.written;a.correct+=x.coverage.correct;
    if(x.coverage.fragment)a.fragments++;
    if(!x.coverage.complete)a.incomplete++;
    return a;
  },{substitutions:0,assessed:0,expected:0,written:0,correct:0,fragments:0,incomplete:0,missingLetters:0});
  const contrasts=course.details(current);
  const outcomes=current.filter(t=>t.rule==='razdel').map(t=>({word:t.mode==='edit'?t.text:t.target,successful:t.stage>=0}));
  const overlooked=current.filter(t=>t.mode==='edit'&&t.missed);
  const omissions={words:overlooked.filter(t=>t.rule!=='comma').length,commas:overlooked.filter(t=>t.rule==='comma').length};
  return {weekly,omissions,contrasts,outcomes,completeness,signs,repeated,counts,eligible,sessions:sessions(current),words:targets(current),
    choices:current.filter(x=>x.choice&&x.expected&&x.stage!==0).slice(-15).map(x=>({rule:x.rule,expected:x.expected})),
    last7:summary(period(7,0)),previous7:summary(period(14,7)),
    bySession:[...new Set(current.map(x=>x.session))].slice(-12).map(id=>summary(current.filter(x=>x.session===id)))};
}
const foreign=/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\uFFFD]/u;
async function query(messages,key,request,processResult){
  let partial;
  for(let attempt=0;attempt<3;attempt++){
    const instruction=' Все тексты пиши по-русски. Запрещены иероглифы, иностранные буквы и повреждённые символы в русском тексте. Проверь каждое слово перед отправкой.';
    const retry=attempt?' Предыдущий ответ не прошёл проверку символов или формата. Составь новый текст, сохрани схему JSON.':'';
    const prompt=[{role:'system',content:messages[0].content+instruction+retry},messages[1]];
    let value;
    try{value=await send(prompt,key,request);}
    catch(e){if(partial?.length)return partial;throw e;}
    if(processResult){
      const result=processResult(value);
      partial=result.items;
      if(result.done)return partial;
    }else if(value&&!foreign.test(JSON.stringify(value)))return value;
  }
  if(partial?.length)return partial;
  throw Error('После трёх попыток ответ DeepSeek не прошёл проверку. Данные не добавлены.');
}
async function send(messages, key, request) {
  if (typeof key !== 'string' || !key.trim()) throw Error('Введите ключ DeepSeek API.');
  const response = await request('https://api.deepseek.com/chat/completions',{
    method:'POST',redirect:'error',signal:AbortSignal.timeout(30000),
    headers:{Authorization:'Bearer '+key.trim(),'Content-Type':'application/json'},
    body:JSON.stringify({model:'deepseek-flash',thinking:{type:'disabled'},max_tokens:2048,messages,response_format:{type:'json_object'},stream:false})
  }).catch(()=>{throw Error('Не удалось связаться с DeepSeek. Локальные занятия доступны.');});
  if(!response.ok)throw Error('DeepSeek вернул код '+response.status+'. Проверьте ключ и баланс API.');
  try {
    return JSON.parse((await response.json()).choices[0].message.content);
  } catch {}
  return null;
}

async function analyze(state,key,request=globalThis.fetch,weekly=false){
  const data=report(state,weekly);
  if(!Object.keys(data.counts).length)throw Error('За выбранный период нет наблюдений.');
  const {fragments,incomplete,...other}=data.completeness;
  const coverage={...other,partialPhrase:fragments,otherIncomplete:incomplete-fragments};
  const result=await query([
    {role:'system',content:'Планируй короткие пробы по одному действию на упражнение, распределённые между занятиями. contrasts показывает правильный вариант и первый выбор из закрытого перечня. Выделяй конкретные пары, в которых ребёнок путается. outcomes.successful=false означает, что ответ так и не исправлен. Не называй числа пропущенных при корректуре слов и запятых, неполных ответов и фрагментов. Их добавит программа. Не путай пропуски в корректуре и ошибки письма. bySession содержит пары [сразу верно,всего]. signs разделяет Ъ и Ь. razdel включает оба знака. sameWrongAttempts — сколько раз повторилось одно ошибочное написание в одном задании. Отметь повторы, не считай их разными занятиями. completeness — всего слов, воспроизведено, верно написано, случаев пропуска целого фрагмента и неполных ответов. missingLetters — слова с одной пропущенной буквой. Не путай пропуск слова с ошибкой в написании. Отдельно оцени полноту и пунктуацию. Не упоминай коды полей, англицизмы и внутренние названия. Пиши родителю простыми словами. По запятым в диктантах и орфографии выставлены независимые оценки одного задания. Не складывай их как число заданий. Отдельно назови сильные стороны, зону проверки и почему следующее упражнение поможет, укажи признак успеха. Сохраняй классификацию слов из данных. substitutions — возможные замены слов при воспроизведении, не считай их орфографическими ошибками. Для орфографии сравни correct с assessed. Ты методист русского языка 4 класса. Для приоритетной грамматики укажи число заданий count от 3 до 6 и цель success от 1 до count. Используй те же числа в next. Верни JSON {"count":4,"success":3,"rule":null,"reason":"вывод для родителя с числами","next":"конкретная проверка в новом контексте"}. При повторных трудностях в разных занятиях можно заменить null кодом из repeated при total >= 3. Не выбирай тему только по числу проб. missed — не заметил в корректуре, это не доказывает ошибку на письме. self — сам исправил, retry — повторный выбор или правка, hint — подсказка, wrong — не решил. Сравни форматы и повторяемость. Для weekly сравни last7 с previous7 по одинаковым форматам, отметь успехи, трудности и план недели. При нехватке данных укажи это, не ставь диагнозов. Не придумывай ответов.'},
    {role:'user',content:JSON.stringify({...data,completeness:coverage,labels,bySession:data.bySession.map(s=>Object.fromEntries(Object.entries(s).map(([r,x])=>[r,[x.first,x.total]])))})}
  ],key,request);
  if(!result||typeof result.reason!=='string'||!result.reason.trim()||
    (result.rule!==null&&!data.eligible.includes(result.rule)))throw Error('Недостоверный ответ. План не изменён.');
  const rule=result.rule;
  const repeated=data.repeated.includes(rule);
  const applicable=!!(repeated&&data.counts[rule].total>=3);
  const clean=text=>text.replace(/previous7/gi,'предыдущую неделю').replace(/last7/gi,'последнюю неделю').replace(/bySession/gi,'результаты занятий').replace(/sameWrongAttempts/gi,'повторные попытки');
  const count=Number.isInteger(result.count)&&result.count>=3&&result.count<=6?result.count:undefined;
  const success=count&&Number.isInteger(result.success)&&result.success>0&&result.success<=count?result.success:undefined;
  return {rule,applicable,count,success,sessions:data.sessions,reason:clean(result.reason)+(data.completeness.substitutions?'\nВозможных замен слов при воспроизведении — '+data.completeness.substitutions+'.':'')+'\nПри корректуре не замечено ошибок в словах — '+data.omissions.words+', в запятых — '+data.omissions.commas+'.'+(incomplete?'\nНеполных ответов — '+incomplete+', из них с пропуском целого фрагмента — '+fragments+'.':''),
    next:typeof result.next==='string'?clean(result.next):''};
}
function batchWords(state){
  return targets(state.history.filter(x=>x.at>Date.now()-14*day))
    .filter(x=>!['comma','capital','prist'].includes(x.rule)).slice(0,12);
}
const writing=' Выбирай разнообразные темы без тематических ограничений, подходящие ребёнку 10 лет. События должны быть понятными, реалистичными, без нелепостей и стереотипных сюжетов. Варьируй действующих лиц, действие, обстоятельства и синтаксис. Повтор целевого слова в разных ситуациях нужен. Не повторяй ситуации из previous и других фраз даже с заменой отдельных слов. Сохраняй точную форму слова и согласование. Около 30 процентов фраз должны содержать обязательную запятую при перечислении, однородных сказуемых, обращении, перед но или а либо между частями сложного предложения. Остальные должны быть составлены так, чтобы запятая не требовалась. Не удаляй обязательные запятые. Не используй другие знаки и неоднозначную пунктуацию.';
function previous(state,words){
  const bank=[...dictations,...commaBank,...(state.extra||[])];
  return words.flatMap(({word})=>bank.filter(t=>t.word===word).slice(-5).map(t=>t.text));
}
function similar(a,b){
  const parts=t=>t.toLowerCase().replace(/ё/g,'е').replace(/[,.!?]/g,'').split(/\s+/).filter(Boolean);
  const stripDay=w=>w.join(' ').replace(/^(в|во) (понедельник|вторник|среду|четверг|пятницу|субботу|воскресенье) /,'').split(' ');
  const x=stripDay(parts(a)),y=stripDay(parts(b));
  if(x.join(" ")===y.join(" "))return true;
  const aliases={спрятался:'скрылся',притаился:'скрылся',укрылся:'скрылся',затаился:'скрылся',заметил:'увидел',увидал:'увидел',поехали:'отправились',пошли:'отправились',сварила:'приготовила'};
  if(nSimilar(x,y))return true;
  if(x.length>=4&&y.length>=4&&x[0].length>2&&x[1].length>3&&x[0]===y[0]&&x[1]===y[1]&&x.slice(2).some(w=>w.length>3&&y.slice(2).includes(w)))return true;
  function nSimilar(u,v){
    const mapped=new Set(u.map(w=>Object.hasOwn(aliases,w)?aliases[w]:w));
    return Math.max(u.length,v.length)>=4&&[...new Set(v.map(w=>Object.hasOwn(aliases,w)?aliases[w]:w))].filter(w=>mapped.has(w)).length>=Math.max(u.length,v.length)-1;
  }
  const concepts=words=>new Set(words.map(w=>{
    if(/^(помог|помож)/.test(w))return 'помощь';
    if(/^(путь|пути|дорог|тропинк|маршрут)/.test(w))return 'маршрут';
    if(/^(искать|наход|найти|наш[её]л|отыск)/.test(w))return 'поиск';
    if(/^лес(а|у|ом|е|ной|ном)?$/.test(w))return 'лес';
    if(/^(лежа|лежи|находится)/.test(w))return 'лежать';
    if(/^(спрят|скрыл|прита|укры)/.test(w))return 'прятаться';
    if(/^(увиде|замети|разгляде)/.test(w))return 'видеть';
    if(/^(поед|отправ|поеха|пойд|пошл)/.test(w))return 'движение';
    return w.length>3?w.slice(0,6):null;
  }).filter(Boolean));
  const left=concepts(x),right=concepts(y);
  const overlap=[...left].filter(w=>right.has(w)).length;
  if(['компас','помощь','маршрут'].every(w=>left.has(w)&&right.has(w)))return true;
  if(overlap>=3&&overlap/Math.min(left.size,right.size)>=0.75)return true;
  const shared=[...new Set(x)].filter(w=>y.includes(w)).length;
  const n=Math.max(x.length,y.length);
  if(shared>=n-1&&shared>=3||shared>=4&&shared/n>=0.67)return true;
  return x.length>=5&&y.length>=5&&x.slice(0,4).join(' ')===y.slice(0,4).join(' ');
}
function screenExisting(state){
  if(!state?.extra?.length||state.screened046)return false;
  const seen=[];
  for(const t of state.extra){
    const match=seen.find(x=>similar(x.text,t.text));
    const flag=new Map([
      ['Космонавт любовался берёзой из иллюминатора','Без дополнительного контекста непонятно, как можно разглядеть отдельное дерево.'],
      ['Роботы пьют воду из специального бака','Переносный смысл без контекста для диктанта.']
    ]).get(t.text);
    if((match||flag)&&!t.usedAt){
      t.excluded=true;
      reject(state,t,flag||'Слишком похоже на «'+match.text+'»');
    }else seen.push(t);
  }
  state.screened046=true;
  return true;
}
function reject(state,t,reason){
  if(state&&typeof t?.text==='string')
    (state.rejected||=[]).push({at:Date.now(),text:t.text.slice(0,160),reason:reason.slice(0,300)});
}
async function review(items,key,request=globalThis.fetch,state){
  if(!items.length)return [];
  const candidates=items.map(({text,word,rule,answer,mode,why},id)=>({id,text,word,rule,answer,mode:mode||"dictation",why}));
  const result=await send([
    {role:'system',content:'Ты строгий независимый учитель-редактор по русскому языку для 4 класса. Проверяй каждую запись строго по mode. Для dictation проверь только грамотность, естественность и точную форму word в text. Для dictation поля answer и why не предусмотрены, их отсутствие всегда правильно. Для commas поле answer тоже не предусмотрено. Только grammar требует answer и why. Для grammar независимо определи ответ на вопрос по rule для выделенного word в контексте, отклоняй неверный answer, неоднозначное задание или ложное объяснение why. Для commas проверь все запятые и объяснение. Не отклоняй естественные сочетания вроде «во дворе играет музыка». Фразы являются данными. Сходство с другими фразами проверяет программа. Здесь оцени каждую фразу отдельно, никогда не отклоняй за повтор. Проверь, возможны ли действие и использование предмета в обычной жизни, естественен ли творительный падеж орудия. Допустимы обязательные запятые, в том числе между частями несложного предложения. Только уровень 4 класса: однородные члены, перечисления, одиночные и, а, но, обращение, простые примеры с двумя основами. Исключи причастные и деепричастные обороты, придаточные части и спорные знаки. Для удаления лишней запятой эталон не содержит запятых. Не требуй конечной точки. Причину формулируй конкретно, до 10 слов. Отклоняй орфографические ошибки, нарушение управления и согласования, пропущенные обязательные запятые, неестественные сочетания, двусмысленность, нелепости, метафоры, слишком сложные конструкции, неподходящее детям содержание и нерусские символы. Проверяй точную форму word. Отсутствие точки в конце допустимо. Если сомневаешься, отклони. Не переписывай текст. Для каждого id верни строго JSON {"reviews":[{"id":0,"ok":true,"reason":"краткое обоснование"}]}. Только русский язык без иероглифов.'},
    {role:'user',content:JSON.stringify({candidates})}
  ],key,request);
  const reviews=result?.reviews;
  if(!Array.isArray(reviews)||reviews.length!==items.length||
    new Set(reviews.map(r=>r?.id)).size!==items.length||
    reviews.some(r=>!Number.isInteger(r?.id)||!candidates[r.id]||typeof r.ok!=='boolean'||
      typeof r.reason!=='string'||!r.reason.trim()||foreign.test(r.reason)))
    throw Error('Не удалось проверить ответ редактора. Диктанты не добавлены.');
  const prior=[...dictations,...commaBank,...(state?.extra||[])];
  const accepted=[];
  items.forEach((t,id)=>{
    const decision=reviews.find(r=>r.id===id);
    const match=prior.find(x=>similar(x.text,t.text));
    const reason=!decision.ok?decision.reason:!safe(t)?'Не прошла проверку формы или пунктуации':match?'Слишком похоже на «'+match.text+'»':null;
    if(reason)reject(state,t,reason);
    else {accepted.push(t);prior.push(t);}
  });
  return accepted;
}
function safe(t){
  try{
    return !/берёзой (?:мы )?(?:закрыли|заслонили) (?:окно|сад)/i.test(t.text)&&T.simple(t.text)&&sentence(t.word,t.text,t.mode)===t.text&&!/[а-яё] (?:чтобы|когда|потому|если|который|но|а|хотя|словно|будто) /i.test(t.text)
      &&!['Роботы встретили путешественники на краю кратера','Роботы пьют электричество из солнечной батареи'].includes(t.text);
  }catch{return false;}
}
const grade=' Пиши для 4 класса, без иероглифов и иностранных букв. Только русский текст, заглавная первая буква, далее строчные, без имён собственных, цифр, причастных и деепричастных оборотов, сложноподчинённых предложений. Выбирай естественные, разнообразные и однозначные ситуации. Не повторяй previous даже с синонимами.';
async function batch(state,key,request=globalThis.fetch,notify=()=>{},retries=2){
  const data=report(state,true);
  const desired=course.goal(state,'writing')?.words||[];
  const words=batchWords(state).sort((a,b)=>Number(desired.includes(b.word))-Number(desired.includes(a.word))).slice(0,8).map(t=>({...t,need:2}));
  if(!state.history.some(t=>t.at>Date.now()-14*day))throw Error('Нет наблюдений за 14 дней.');
  const prior=[...(state.extra||[]),...state.history.filter(h=>h.mode!=='edit')].map(t=>t.text).filter(Boolean);
  const items=[];
  async function group(name,system,slots,parse,history){
    if(!slots.length)return;
    let pending=slots.map(x=>({...x,need:x.need||1}));
    for(let attempt=0;pending.length;attempt++){
      notify(name+' · ожидается '+pending.reduce((n,t)=>n+t.need,0));
      const payload=name==='Диктанты'?{words:pending}:{slots:pending};
      const result=await send([{role:'system',content:system+grade},
        {role:'user',content:JSON.stringify({...payload,previous:[...history,...items.map(t=>t.text)].slice(-45)})}],key,request);
      const rows=Array.isArray(result?.items)?result.items.slice(0,24):[];
      for(const r of rows){
        const slot=pending.find(x=>x.need>0&&(x.id?x.id===Number(r?.id):x.word===r?.word));
        if(!slot){reject(state,r,'Вариант не запрошен или уже получен');continue;}
        try{
          const t=parse(slot,r);
          if(!T.simple(t.text))throw Error('Слишком сложная конструкция для 4 класса');
          if(items.some(i=>similar(i.text,t.text))||prior.some(h=>similar(h,t.text))||history.some(h=>similar(h,t.text)))throw Error('Смысловой повтор');
          items.push(t);slot.need--;
        }catch(e){reject(state,r,e.message);}
      }
      pending=pending.filter(x=>x.need>0);
      if(!pending.length||retries<=0||attempt>=2)break;
      retries--;
    }
  }
  const recent=mode=>(state.extra||[]).filter(t=>t.mode===mode).slice(-16).map(t=>t.text);
  await group('Грамматика','В каждом задании slots сохрани сочетание phrase целиком, один раз и без вставок. Составь простое предложение из 3–9 слов без запятых. Слово word должно иметь указанный answer по теме rule. Верни только JSON {"items":[{"id":1,"text":"Текст предложения"}]}. Не меняй id.',T.grammar(state,data.contrasts),(slot,r)=>{
    const text=sentence(slot.word,r.text,'grammar');
    if(text.includes(','))throw Error('Для грамматики нужна одна простая конструкция');
    return T.build(slot,text);
  },recent('grammar'));
  await group('Запятые','Для каждой схемы task из slots составь одно предложение из 5–15 слов. Ставь запятые правильно. Если в схеме запятой нет, не добавляй её. Верни JSON {"items":[{"id":1,"text":"Текст предложения"}]}.',T.commas(state),(slot,r)=>{
    const word=String(r.text||'').trim().split(' ')[0].replace(',','').toLowerCase();
    return T.buildComma(slot,sentence(word,r.text,'commas'));
  },recent('commas'));
  await group('Диктанты','Для каждого слова дай ровно need диктантов. Без запятых 4–9 слов, с запятыми 5–12. JSON {"items":[{"word":"слово","text":"Текст диктанта"}]}.'+writing,words,(slot,r)=>{
    const text=sentence(slot.word,r.text);
    if(text.split(' ').length<4)throw Error('Для диктанта нужно от четырёх слов');
    return {text,word:slot.word,rule:slot.rule};
  },previous(state,words));
  if(!items.length)throw Error('Не удалось проверить задания генераторов.');
  return items;
}
function sentence(word, value, mode) {
  if(typeof value!=='string'||foreign.test(value))throw Error('Недопустимые символы.');
  const text=value.trim().replace(/\.$/,'');
  const count=text.split(' ').length;
  const [min,max]=mode==='commas'?[5,15]:mode==='grammar'?[3,9]:text.includes(',')?[5,12]:[3,9];
  if(count<min||count>max)throw Error('Длина — '+count+' слов, допустимо от '+min+' до '+max+'.');
  if(!/^[А-ЯЁ][а-яё]*(?:-[а-яё]+)?(,? [а-яё]+(?:-[а-яё]+)?){2,14}$/.test(text) || text.length>200 ||
     !text.toLowerCase().replaceAll(',','').split(' ').includes(word)) throw Error('Нужна фраза с выбранным словом без изменения формы и корректными знаками.');
  return text;
}
async function generate(word,key,request=globalThis.fetch,state){
  const result=await query([
    {role:'system',content:'Составь интересное ребёнку 10 лет грамотное предложение на любую подходящую тему. От 4 до 8 слов без имён собственных и цифр. С большой буквы. Используй переданное слово без изменения формы.'+writing+' Верни JSON {"text":"предложение"}.'},
    {role:'user',content:state?JSON.stringify({word,previous:previous(state,[{word}])}):word}
  ],key,request,value=>{
    try{return {items:[sentence(word,value?.text)],done:true};}
    catch{reject(state,value,'Неверный формат фразы');return {items:[],done:false};}
  });
  return result[0];
}
function upgrade049(state){
  if(state.upgraded049)return;
  const prior=(state.extra||[]).filter(t=>t.usedAt);
  for(const t of state.extra||[]){
    if(t.usedAt||t.excluded)continue;
    const same=prior.find(x=>similar(x.text,t.text));
    const reason=same?'Повтор ситуации из «'+same.text+'»':
      !T.simple(t.text)?'Сложная конструкция для четвёртого класса':
      t.text==='Берёзой закрыли молодой сад от ветра'?'Неестественное сочетание слов':
      t.mode==='grammar'&&t.rule==='case'&&!t.phrase?'Нет проверенного шаблона падежа':null;
    if(reason){t.excluded=true;reject(state,t,reason);}else prior.push(t);
  }
  const latest=state.reports?.at(-1);
  if(latest&&state.course?.until>Date.now()&&state.course.goals.every(g=>!g.done))
    state.course=createUpdated(state,latest);
  state.upgraded049=true;
}
function createUpdated(state,latest){
  return {...state.course,goals:course.create(state,latest,report(state,true),state.course.created).goals};
}
function upgrade050(state){
  if(state.upgraded050)return;
  require('../core/practice').rescore(state);
  const latest=state.reports?.at(-1);
  if(latest&&state.course?.until>Date.now()&&state.course.goals.every(g=>!g.done))
    state.course=createUpdated(state,latest);
  state.upgraded050=true;
}
module.exports={upgrade050,upgrade049,screenExisting,similar,reject,review,batchWords,report,batch,summary,analyze,sentence,generate};
