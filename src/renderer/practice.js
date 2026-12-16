'use strict';
window.runPractice = function(task, {card, esc, api, done}) {
  const $ = id => document.getElementById(id);
  const P = window.Practice;
  const grammar = task.mode === 'grammar';
  const commas=task.mode==='commas';
  let mode = task.mode, firstMs, plays = 0, started = api.clock();
  const attempts = [];
  const answer = task.answer || task.text;
  const synth = window.speechSynthesis;
  const heading = () => '<div class="case-head"><h2>' +
    (commas?'Расставь запятые':grammar ? 'Проверка версии' : mode === 'audio' ? 'Пишем на слух' : 'Фотопамять') +
    '</h2><span class="pill">' + (commas?'Пунктуация':grammar ? 'Русский язык' : task.review ? 'Личный словарь' : 'Диктант') + '</span></div>';
  function remember() {
    mode = 'visual';
    synth?.cancel();
    card(heading() + '<div class="say">Прочитай и запомни. Потом напиши по памяти.</div><div class="paper">' +
      esc(task.text) + '</div><button class="btn-main" id="hideSample">Скрыть и написать</button>');
    $('hideSample').onclick = write;
    $('hideSample').focus();
  }
  function speak() {
    const voice = synth?.getVoices().find(v => /^ru(-|_|$)/i.test(v.lang) && v.localService);
    if (!voice) return remember();
    synth.cancel();
    const msg = new SpeechSynthesisUtterance(task.text);
    msg.lang = 'ru-RU';
    msg.voice = voice;
    msg.rate = 0.85;
    msg.onerror = e => {
      if (!attempts.length && $('listenRu') && !['interrupted','canceled'].includes(e.error)) remember();
    };
    plays++;
    try { synth.speak(msg); } catch { remember(); }
  }
  function choose() {
    const options=task.options.map(esc);
    const controls=task.fields ? task.fields.map(label=>
      '<label style="display:grid;gap:6px">'+esc(label)+'<select required style="font:inherit;padding:10px">'+
      '<option value="">Выбери слово</option>'+options.map(v=>'<option>'+v+'</option>').join('')+'</select></label>'
    ).join('') : options.map((v,i)=>
      '<label style="display:flex;gap:10px;align-items:center;cursor:pointer;padding:12px;border:1px solid #786b84;border-radius:10px">'+
      '<input type="radio" required name="option" id="choice'+i+'" value="'+v+'">'+v+'</label>'
    ).join('');
    card(heading()+'<div class="paper">'+esc(task.text)+'</div><div class="say" id="instruction">'+esc(task.ask)+'</div>'+
      '<div id="options" role="group" aria-labelledby="instruction" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(195px,1fr));gap:10px">'+controls+'</div>'+
      '<div class="actions"><button class="btn-ghost" id="giveUp">Разобрать вместе</button><button class="btn-main" disabled id="sendRu">Проверить</button></div>');
    const fields=[...$('options').querySelectorAll('select')];
    const value=()=>fields.length ? fields.map(f=>f.value).join(' ') : $('options').querySelector(':checked')?.value;
    $('options').onchange=()=>{
      firstMs ??= api.clock()-started;
      $('sendRu').disabled=fields.length ? fields.some(f=>!f.value)||fields[0].value===fields[1].value : !value();
    };
    function submit(skip){
      firstMs ??= api.clock()-started;
      const v=skip?'':value();
      attempts.push(v);
      if(skip || attempts.length===2 || !P.diff(answer,v).length){
        $('options').inert=true;
        return finish();
      }
      $('instruction').textContent='Попробуй ещё раз. '+task.ask;
      for(const field of $('options').querySelectorAll('select,input')){
        if(field.type==='radio'){
          if(field.checked)field.disabled=true;
          field.checked=false;
        }else field.value='';
      }
      $('sendRu').disabled=true;
    }
    $('sendRu').onclick=()=>submit(false);
    $('giveUp').onclick=()=>submit(true);
  }
  function arrange(){
    const words=answer.replaceAll(',','').split(' ');
    const selected=new Set(task.wrong?[task.wrong]:[]);
    card(heading()+'<div id="instruction" class="say">Нажимай между словами, чтобы поставить запятую или убрать лишнюю. Проверь всё предложение.</div>'+
      '<div class="paper" id="commaLine"></div><div class="actions"><button id="giveUp" class="btn-ghost">Разобрать вместе</button><button id="sendRu" class="btn-main">Проверить</button></div>');
    const line=$('commaLine');
    words.forEach((word,i)=>{
      const group=document.createElement('span');
      group.style.whiteSpace='nowrap';
      group.textContent=word;
      if(i<words.length-1){
        const btn=document.createElement('button');
        btn.id='commaGap'+(i+1);
        btn.setAttribute('aria-label','Запятая после слова '+word);
        function paint(){
          const on=selected.has(i+1);
          btn.textContent=on?',':'·';
          btn.setAttribute('aria-pressed',String(on));
          btn.style.cssText='vertical-align:middle;cursor:pointer;font-size:24px;font-weight:bold;border-radius:8px;padding:0;width:32px;height:38px;margin:4px;border:1px dashed #896a41;'+(on?'background:#ffc65b;color:#251c10':'background:transparent;color:#907c63');
        }
        btn.onclick=()=>{firstMs??=api.clock()-started;if(!selected.delete(i+1))selected.add(i+1);paint();};
        paint();group.append(btn);
      }else group.append('.');
      line.append(group,' ');
    });
    function submit(skip){
      const value=words.map((w,i)=>w+(selected.has(i+1)?',':'')).join(' ');
      attempts.push(skip?'':value);
      if(skip||attempts.length===2||P.check(task,value).ok){line.inert=true;return finish();}
      $('instruction').textContent='Проверь ещё раз, где нужна запятая, а где её нужно убрать.';
    }
    $('sendRu').onclick=()=>submit(false);
    $('giveUp').onclick=()=>submit(true);
  }
  function write() {
    const audio = mode === 'audio';
    card(heading() + (grammar ? '<div class="paper">'+esc(task.text)+'</div>' : '') +
      '<div class="say" id="instruction"></div>' +
      (audio ? '<div class="row" id="audioRow"><button class="btn-main" id="listenRu">▶ Послушать</button> <button class="btn-ghost" id="visualRu">Не слышно? Показать текст</button></div>' : '') +
      '<div class="edit"><input aria-label="Твой ответ" id="ruInput" maxlength="240" autocomplete="off" spellcheck="false" placeholder="Напиши здесь"></div>' +
      '<div class="actions"><button class="btn-ghost" id="giveUp">Разобрать вместе</button><button class="btn-main" id="sendRu">Готово</button></div>');
    const input = $('ruInput');
    const hint=document.createElement('div');
    hint.id='manualEntry';
    hint.className='toast';
    hint.setAttribute('role','status');
    input.parentElement.after(hint);
    input.addEventListener('input',()=>{hint.textContent='';});
    $('instruction').textContent = grammar ? task.ask : (audio ? 'Послушай и запиши.' : 'Запиши по памяти.') +
      (task.punctuation?' Проверь написание слов и поставь запятые.':' Проверяем написание слов.')+' Точку, регистр и разницу е/ё не учитываем.';
    if (audio) {
      $('listenRu').onclick = () => { speak(); if ($('ruInput')) input.focus(); };
      $('visualRu').onclick = remember;
      $('listenRu').focus();
    } else input.focus();
    function submit(skip) {
      if ($('sendRu').disabled) return;
      const value = input.value.trim();
      if (!skip && !P.norm(value)) { input.focus(); return; }
      firstMs ??= api.clock() - started;
      attempts.push(value);
      if (audio) { synth?.cancel(); $('audioRow').hidden = true; }
      const {errors,comma}=P.check(task,value);
      if(comma===false)errors.push({comma:true});
      if (skip || attempts.length === 4 || (attempts.length > 1 && !errors.length)) return finish();
      // Даже при безошибочном вводе даём одинаковое приглашение к самопроверке.
      if (attempts.length === 1) {
        $('instruction').textContent = 'Перечитай свой ответ. Если всё правильно, оставь как есть.';
        $('sendRu').textContent = 'Я проверил';
      } else if (attempts.length === 2) {
        $('instruction').textContent = 'Мест для проверки: '+errors.length+'. Попробуй их найти.';
      } else {
        $('instruction').textContent = 'Проверь по порядку: '+errors.map(e =>
          e.comma?'расстановку запятых':!e.got?'пропущено слово № '+(e.index+1):e.extra ? 'лишнее слово «'+e.got+'»' : 'слово № '+(e.index+1)).join(', ')+'.';
      }
      input.focus();
    }
    $('sendRu').onclick = () => submit(false);
    $('giveUp').onclick = () => submit(true);
    input.onkeydown = event => {
      if (event.key === 'Enter' && !event.repeat) { event.preventDefault(); submit(false); }
    };
  }
  async function finish(){
    $('sendRu').disabled = $('giveUp').disabled = true;
    const {stage,finalOK,spelling,punctuation,coverage}=P.scores(task,attempts);
    let result;
    try {
      result = await api.invoke('practice:save', {text:task.text,mode,attempts,firstMs,plays,seconds:Math.round((api.clock()-started)/1000)});
    } catch {
      card('<p>Не удалось сохранить ответ. Продолжим обычное дело.</p><button id="resumeRu" class="btn-main">Дальше</button>');
      $('resumeRu').onclick = () => done(null);
      return;
    }
    const grade=n=>n===0?'сразу верно':n===1?'исправлено самостоятельно':n>1?'после подсказки':'сверь с образцом';
    const details=commas?'':coverage?'<p>Первая попытка</p><p>Орфография · верно '+coverage.correct+' из '+coverage.assessed+' проверенных слов'+(coverage.substitutions.length?' · возможная замена слова · '+coverage.substitutions.length:'')+(coverage.missingLetters?' · пропуск буквы в словах · '+coverage.missingLetters:'')+'</p><p>Полнота · '+coverage.written+' из '+coverage.total+' слов'+
      (coverage.extra?' · лишних слов '+coverage.extra:'')+(coverage.fragment?' · пропущена часть предложения':'')+'</p>'+
      (punctuation?'<p>Орфография · '+grade(spelling)+'</p><p>Запятые · '+
      (punctuation.first===null?'не оценивались из-за количества слов':grade(punctuation.stage))+'</p>':''):'';
    const message = !finalOK ? 'Сравни с образцом' :
      ['Верно с первого раза',task.options?'Верно со второй попытки':'Ты сам нашёл и исправил ошибку','Получилось после подсказки','Теперь верно'][stage];
    card(heading()+'<div class="say">'+message+' · +'+result.coins+' коинов</div>'+
      '<div class="rule">'+details+(!finalOK && attempts.at(-1) ? '<div>Твой ответ: '+esc(attempts.at(-1))+'</div>' : '')+
      '<h3>Правильный ответ</h3><div class="paper">'+esc(answer)+'</div>'+
      esc(task.why)+'</div><button class="btn-main" id="resumeRu">Дальше →</button>');
    $('resumeRu').onclick = () => done(result,stage);
    $('resumeRu').focus();
  }
  if(commas)arrange();else if (task.options) choose(); else if (mode === 'visual') remember(); else write();
};
