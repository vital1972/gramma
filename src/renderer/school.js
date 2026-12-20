'use strict';
window.schoolPanel=function(api,data){
  if(!data)return;
  const $=id=>document.getElementById(id);
  const title=d=>d.slice(8)+'.'+d.slice(5,7);
  const week=$('schoolWeek');
  const drafts=data.weeks.map(w=>({...w,ru:[...(w.ru||[])],en:[...(w.en||[])]}));
  week.replaceChildren(...drafts.map((w,i)=>new Option((i?'Следующая':'Текущая')+' · '+title(w.start)+' – '+title(w.end),String(i))));
  const selected=()=>drafts[Number(week.value)];
  function summary(){
    const w=selected();
    $('schoolCount').textContent='Русский · '+(w.ru.length||'обычный план')+'   /   Английский · '+(w.en.length||'обычный план');
    $('schoolSave').textContent='Сохранить до '+title(w.end)+' включительно';
  }
  function draw(){
    const w=selected();
    $('schoolMsg').textContent='';
    for(const lang of ['ru','en']){
      const box=$('school-'+lang);
      box.replaceChildren();
      for(const {id,label} of data.topics[lang]){
        const row=document.createElement('label');
        row.className='check';
        const input=document.createElement('input');
        input.type='checkbox';input.value=id;input.checked=w[lang].includes(id);
        input.onchange=()=>{
          w[lang]=input.checked?w[lang].concat(id):w[lang].filter(k=>k!==id);
          $('schoolMsg').textContent='Есть несохранённые изменения';
          summary();
        };
        row.append(input,document.createTextNode(label));box.append(row);
      }
    }
    summary();
  }
  $('schoolClear').onclick=()=>{Object.assign(selected(),{ru:[],en:[]});draw();$('schoolMsg').textContent='Для отмены плана нажмите «Сохранить».';};
  $('schoolSave').onclick=async()=>{
    const w=selected();
    const saved=JSON.stringify(w);
    $('schoolSave').disabled=true;
    try{
      await api.invoke('settings:school',w);
      if(selected()===w&&saved===JSON.stringify(w))$('schoolMsg').textContent='Сохранено · '+title(w.start)+' – '+title(w.end);
    }catch(e){$('schoolMsg').textContent=e.message;}
    finally{$('schoolSave').disabled=false;}
  };
  week.onchange=draw;
  draw();
};
