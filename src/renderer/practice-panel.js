'use strict';
window.practicePanel = function(state, api, automation){
  const $ = id=>document.getElementById(id);
  const P = window.Practice;
  const modes = {commas:'Расстановка запятых',audio:'На слух',visual:'По памяти',grammar:'Грамматика',edit:'Корректура'};
  const labels = ['Сразу','После перечитывания','По числу ошибок','С подсказкой'];
  const message = t=>$('ruMessage').textContent=t;
  const addLine = (id,text)=>{
    const line=document.createElement('div');
    line.className='row';
    line.style.marginBottom='6px';
    line.textContent=text;
    $(id).append(line);
    return line;
  };
  if(!$('ruRule').options.length)
    for(const [k,v] of Object.entries(P.labels))$('ruRule').add(new Option(v,k));
  async function update(payload){
    try{
      const changed=await api.invoke('practice:words',payload);
      draw(changed);
      $('ruWord').value='';
      message(payload.remove?'Удалено из очереди':'Поставлено на повторение');
    }catch(e){message(e.message);}
  }
  function status(info,reset=false){
    if(!info){$('ruStatus').textContent='Настройки DeepSeek недоступны.';return;}
    if(reset){
      $('ruAuto').checked=info.saved?info.enabled:true;
      $('ruLimit').value=info.limit;
    }
    $('ruKey').placeholder=info.saved?'Ключ сохранён. Оставьте пустым для использования':'Введите ключ';
    const lines=[(info.saved?'Ключ сохранён':'Ключ не сохранён')+' · расписание '+(info.enabled?'включено':'выключено'),
      'Запросов за месяц · '+info.calls+' из '+Math.floor(info.limit/2)+' · резерв '+(2*info.calls)+' центов'];
    for(const [id,job] of Object.entries(info.jobs)){
      lines.push((id==='weekly'?'Отчёт':'Задания')+
        (info.enabled?' · следующая проверка '+new Date(job.retry||job.due).toLocaleString('ru-RU'):'')+
        (job.last?' · '+new Date(job.last).toLocaleDateString('ru-RU')+' '+job.result:'')+
        (job.error?' · '+job.error:''));
    }
    $('cycleLog').replaceChildren();
    for(const e of [...(info.events||[])].reverse())addLine('cycleLog',new Date(e.at).toLocaleString('ru-RU')+' · '+e.message);
    if(!info.events?.length)addLine('cycleLog','Циклы ещё не запускались.');
    if(!$('ruCycleResult').textContent&&info.events?.length)$('ruCycleResult').textContent='Последняя запись · '+info.events.at(-1).message;
    $('ruStatus').textContent=lines.join('\n');
  }
  status(automation,true);
  async function configure(patch){
    try{status(await api.invoke('practice:auto',patch),!!patch);}
    catch(e){$('ruStatus').textContent=e.message;}
  }
  $('ruSaveAuto').onclick=()=>{
    const key=$('ruKey').value;
    $('ruKey').value='';
    configure({key,enabled:$('ruAuto').checked,limit:$('ruLimit').valueAsNumber});
  };
  $('ruForget').onclick=()=>{$('ruKey').value='';configure({remove:true});};
  $('ruRefresh').onclick=async()=>{
    const fresh=await api.invoke('settings:state');
    status(fresh.automation,true);
    draw(fresh.practice);
  };
  $('ruCycle').onclick=async()=>{
    const out=$('ruCycleResult');
    const buttons=['ruCycle','ruSaveAuto','ruAnalyze','ruWeekly','ruBatch','suggestPhrase'].map($);
    const previous=buttons.map(b=>b.disabled);
    buttons.forEach(b=>b.disabled=true);
    out.textContent='Проверяем недельный отчёт и создание заданий…';
    try{
      const result=await api.invoke('practice:cycle');
      await $('ruRefresh').onclick();
      out.textContent=['Отчёт · '+result.weekly,'Задания · '+result.batch,
        'Учтено запросов · '+result.calls+' · резерв в центах США · '+(2*result.calls),
        'Расписание не изменено.'].join('\n');
    }catch(e){out.textContent=e.message;await configure();}
    finally{buttons.forEach((b,i)=>b.disabled=previous[i]);}
  };
  let archiveData;
  function archive(){
    const generated=$('ruArchiveType').value==='generated';
    const rejected=$('ruArchiveType').value==='rejected';
    const rows=generated?archiveData?.extra:rejected?archiveData?.rejected:archiveData?.archive;
    const month=$('ruMonth').value;
    $('ruArchive').replaceChildren();
    const date=at=>at?new Date(at).toLocaleString('ru-RU'):'Дата неизвестна';
    for(const t of [...(rows||[])].reverse()){
      const at=generated?t.addedAt:t.at;
      const d=new Date(at);
      if(month&&month!==d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'))continue;
      const status=rejected?'Отклонено':generated?(t.excluded?'Исключено из очереди':t.usedAt?'Выполнено '+date(t.usedAt):t.addedAt?'В очереди':'Ранее добавлено'):modes[t.mode];
      addLine('ruArchive',[date(at),status,generated?(modes[t.mode]||'Диктант'):'',t.text,t.ask,t.answer,t.reason].filter(Boolean).join(' · '));
    }
    if(!$('ruArchive').childElementCount)addLine('ruArchive','Нет записей за этот период.');
  }
  $('ruArchiveType').onchange=$('ruMonth').onchange=archive;
  $('ruAllMonths').onclick=()=>{$('ruMonth').value='';archive();};
  function added({accepted,rejected=0,declined=[]}){
    if(archiveData)(archiveData.rejected||=[]).push(...declined);
    if(archiveData)(archiveData.extra||=[]).push(...accepted);
    archive();
    return 'Добавлено заданий · '+accepted.length+' · отклонено при проверке · '+rejected+'. Повторы исключены.';
  }
  function draw(data){
    $('ruCourse').replaceChildren();
    $('ruPastCourses').replaceChildren();
    const past=data?.courseHistory||[];
    if(!past.length)addLine('ruPastCourses','История появится при следующей смене плана.');
    for(const p of past.slice().reverse()){
      addLine('ruPastCourses',new Date(p.created).toLocaleDateString('ru-RU')+' — '+new Date(p.ended).toLocaleDateString('ru-RU'));
      for(const g of p.goals)addLine('ruPastCourses',g.label+' · выполнено '+g.done+' из '+g.limit+' · сразу верно '+g.first+(g.success?' · цель '+g.success+' из '+g.limit+' с первой попытки':''));
    }
    const plan=data?.course;
    if(plan&&plan.until>Date.now()){
      addLine('ruCourse','До '+new Date(plan.until).toLocaleDateString('ru-RU')+' · задания распределяются между занятиями.');
      for(const g of plan.goals)addLine('ruCourse',g.label+' · выполнено '+g.done+' из '+g.limit+' · сразу верно '+g.first+(g.success?' · цель '+g.success+' из '+g.limit+' с первой попытки':''));
    }else addLine('ruCourse','План появится после недельного анализа в автоматическом цикле.');
    $('ruReports').replaceChildren();
    for(const r of [...(data?.reports||[])].reverse())
      addLine('ruReports',[new Date(r.at).toLocaleDateString('ru-RU'),P.labels[r.rule],r.reason,r.next].filter(Boolean).join(' · '));
    if(!data?.reports?.length)addLine('ruReports','Отчётов пока нет.');
    archiveData=data;
    archive();
    for(const id of ['ruWords','ruSummary','ruHistory'])$(id).replaceChildren();
    const select=$('phraseWord'), old=select.value;
    select.replaceChildren();
    if(!data)return;
    for(const w of data.words)select.add(new Option(w.word,w.word));
    if(data.words.some(w=>w.word===old))select.value=old;
    select.onchange=()=>{
      $('phrase').value=data.words.find(w=>w.word===select.value)?.phrase||'';
      $('phraseMsg').textContent='';
    };
    if(select.value!==old || !select.value || !$('phrase').value)select.onchange();
    for(const w of data.words.slice().sort((a,b)=>a.due-b.due)){
      const due=w.due<=Date.now()?'пора повторить':new Date(w.due).toLocaleDateString('ru-RU');
      const line=addLine('ruWords',w.word+' · '+P.labels[w.rule]+' · '+w.box+'/5 · '+due);
      const btn=document.createElement('button');
      btn.className='btn-ghost';btn.textContent='Убрать';
      btn.onclick=()=>update({word:w.word,remove:true});
      line.append(btn);
    }
    const recent=data.history.slice(-150);
    const due=data.words.filter(w=>w.due<=Date.now()).length;
    addLine('ruSummary','В словаре '+data.words.length+' · пора повторить '+due+' · на третьем этапе и выше '+data.words.filter(w=>w.box>=3).length);
    const dicts=recent.filter(h=>['audio','visual'].includes(h.mode));
    const commas=dicts.filter(h=>h.punctuation&&h.punctuation.first!==null);
    addLine('ruSummary','На 10 упражнений · 3 задания на запятые, 3 детективных дела, 2 диктанта и 2 задания по грамматике.');
    const written=dicts.filter(x=>x.coverage);
    const sum=k=>written.reduce((n,x)=>n+x.coverage[k],0);
    addLine('ruSummary','Первый ответ · написано верно '+sum('correct')+' из '+written.reduce((n,x)=>n+(x.coverage.assessed??x.coverage.written),0)+' проверенных слов · возможных замен '+written.reduce((n,x)=>n+(x.coverage.substitutions?.length||0),0)+' · полнота '+sum('written')+' из '+sum('total')+' · пропусков фрагмента '+written.filter(x=>x.coverage.fragment).length);
    const interactive=recent.filter(x=>x.mode==='commas');
    addLine('ruSummary','Расстановка запятых · сразу верно '+interactive.filter(x=>x.stage===0).length+' из '+interactive.length);
    addLine('ruSummary','Диктанты без ошибок в написанных словах · '+dicts.filter(h=>(h.spelling??h.stage)===0&&(h.coverage?.assessed??h.coverage?.written)).length+' из '+dicts.filter(h=>(h.coverage?.assessed??h.coverage?.written)).length+
      ' · запятые '+commas.filter(h=>h.punctuation.first).length+' из '+commas.length);
    const missed=recent.filter(h=>h.mode==='edit'&&h.missed);
    addLine('ruSummary','Не замечено при корректуре · ошибок в словах '+missed.filter(h=>h.rule!=='comma').length+' · запятых '+missed.filter(h=>h.rule==='comma').length);
    const groups=new Map();
    for(const h of recent.filter(h=>h.mode!=='edit'&&(h.coverage?.assessed??h.coverage?.written)!==0)){
      if(!groups.has(h.rule))groups.set(h.rule,[]);
      groups.get(h.rule).push({...h,stage:['audio','visual'].includes(h.mode)?h.spelling??h.stage:h.stage});
      if(h.mode!=='commas'&&h.punctuation&&h.punctuation.first!==null){
        if(!groups.has('comma'))groups.set('comma',[]);
        groups.get('comma').push({...h,stage:h.punctuation.stage});
      }
    }
    if(groups.size){
      const table=document.createElement('table');
      const row=(values,head=false)=>{
        const tr=table.insertRow();
        values.forEach(v=>{
          const c=document.createElement(head?'th':'td');
          c.textContent=v;
          tr.append(c);
        });
      };
      row(['Тема','Сразу','После проверки','С помощью','Разбор'],true);
      for(const [k,items] of groups){
        const count=fn=>items.filter(fn).length;
        row([P.labels[k],count(x=>x.stage===0)+' / '+items.length,
          count(x=>x.stage===1&&!x.choice),count(x=>x.stage>1||x.stage===1&&x.choice),count(x=>x.stage<0)]);
      }
      $('ruSummary').append(table);
    }
    addLine('ruSummary','С первого раза · последние '+recent.length+' наблюдений');
    for(const [k,name] of Object.entries(modes)){
      const subset=recent.filter(x=>x.mode===k);
      if(!subset.length)continue;
      addLine('ruSummary',name+' · задание целиком · '+subset.filter(x=>x.stage===0).length+' из '+subset.length+
        (k==='edit'?'':' · сами исправлены '+subset.filter(x=>x.stage===1&&!x.choice).length));
    }
    const delayed=data.history.filter(x=>x.gap>=7*86400000 && x.mode==='audio');
    if(delayed.length)addLine('ruSummary','На слух после 7 дней и более · '+delayed.filter(x=>x.stage===0).length+' из '+delayed.length);
    if(data.focus?.until>data.round)addLine('ruSummary','Приоритет — '+P.labels[data.focus.rule]+' · осталось '+(data.focus.until-data.round));
    for(const h of recent.slice(-30).reverse()){
      const result=h.mode==='commas'?(labels[h.stage]||'Разбор'):h.punctuation?'Орфография · '+(labels[h.spelling]||'разбор')+' · запятые · '+
        (h.punctuation.first===null?'не оценивались':labels[h.punctuation.stage]||'разбор'):h.missed?'Пропуск':(h.mode==='edit'||h.choice)&&h.stage===1?'Повторная попытка':labels[h.stage]||'Потребовался разбор';
      const time=h.firstMs==null?'':' · '+Math.round(h.firstMs/1000)+' с';
      addLine('ruHistory',new Date(h.at).toLocaleDateString('ru-RU')+' · '+modes[h.mode]+' · '+h.text+' → '+
        (h.attempts.join(' → ')||'—')+' · '+result+(h.coverage?' · написано верно '+h.coverage.correct+'/'+(h.coverage.assessed??h.coverage.written)+(h.coverage.substitutions?.length?' · возможных замен '+h.coverage.substitutions.length:'')+' · полнота '+h.coverage.written+'/'+h.coverage.total:'')+time);
    }
  }
  $('ruAdd').onclick=()=>update({word:$('ruWord').value,rule:$('ruRule').value});
  $('suggestPhrase').onclick=async()=>{
    const word=$('phraseWord').value,key=$('ruKey').value;
    if(!word){$('phraseMsg').textContent='Сначала добавьте слово.';return;}
    $('ruKey').value='';
    $('suggestPhrase').disabled=true;
    $('phraseMsg').textContent='Составляем пример…';
    try{
      const result=await api.invoke('practice:advice',{word,key});
      $('phraseMsg').textContent=added(result);
    }catch(e){$('phraseMsg').textContent=e.message;}
    finally{configure();$('suggestPhrase').disabled=false;}
  };
  $('acceptPhrase').onclick=async()=>{
    const word=$('phraseWord').value,phrase=$('phrase').value.trim();
    if(!word){$('phraseMsg').textContent='Сначала добавьте слово.';return;}
    try{
      draw(await api.invoke('practice:advice',{word,phrase}));
      $('phraseMsg').textContent=phrase?'Фраза сохранена.':'Для повторения оставлено одно слово.';
    }catch(e){$('phraseMsg').textContent=e.message;}
  };
  const actions=['ruAnalyze','ruWeekly','ruBatch'];
  for(const action of actions)$(action).onclick=async()=>{
    const key=$('ruKey').value;
    $('ruKey').value='';
    actions.forEach(id=>$(id).disabled=true);

    $('ruApply').hidden=true;
    $('ruAdvice').textContent=action==='ruBatch'?'Создаём и добавляем задания…':'Анализируем результаты…';
    try{
      const generate=action==='ruBatch';
      const advice=await api.invoke('practice:advice',{key,weekly:action==='ruWeekly',generate});
      if(generate){
        $('ruAdvice').textContent=added(advice);
        return;
      }
      if(action==='ruWeekly')await $('ruRefresh').onclick();
      $('ruAdvice').textContent=[action==='ruWeekly'?'За неделю':'Последние 150 наблюдений или меньше',
        'Занятий в выборке · '+advice.sessions,
        advice.applicable?P.labels[advice.rule]:'Без изменения плана',
        advice.reason,advice.next,
        advice.applicable?'':'Для усиления нужны минимум три пробы и трудности в двух разных занятиях по выбранной теме.'].filter(Boolean).join('\n');
      $('ruApply').hidden=!advice.applicable;
      $('ruApply').onclick=async()=>{
        try{
          draw(await api.invoke('practice:advice',{apply:advice.rule}));
          $('ruApply').hidden=true;
        }catch(e){message(e.message);}
      };
    }catch(e){$('ruAdvice').textContent=e.message;}
    finally{configure();actions.forEach(id=>$(id).disabled=false);}
  };
  draw(state);
};
