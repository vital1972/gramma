'use strict';
const fs=require('node:fs');
const path=require('node:path');
const day=86400000;
const periods={weekly:7,batch:14};
class Automation {
  constructor(dir,storage,now=Date.now,fetcher=globalThis.fetch){
    this.file=path.join(dir,'deepseek-local.json');
    this.storage=storage;
    this.now=now;
    this.fetcher=fetcher;
    this.version=0;
    this.state=fs.existsSync(this.file)?JSON.parse(fs.readFileSync(this.file,'utf8')):
      {limit:50,months:{},enabled:false,secret:'',jobs:{}};
    if(!this.state.months||!Number.isInteger(this.state.limit))throw Error('Настройки DeepSeek повреждены.');
  }
  write(next){
    const tmp=this.file+'.tmp';
    fs.writeFileSync(tmp,JSON.stringify(next),{mode:0o600});
    fs.renameSync(tmp,this.file);
    this.state=next;
  }
  month(){
    const d=new Date(this.now());
    return d.getFullYear()+'-'+(d.getMonth()+1);
  }
  info(){
    const {limit,enabled,secret,jobs,months}=this.state;
    return {events:this.state.events||[],busy:!!this.busy,limit,enabled,saved:!!secret,jobs,calls:months[this.month()]||0};
  }
  configure({key,enabled,limit,remove}){
    const next=structuredClone(this.state);
    if(remove){
      next.secret='';next.enabled=false;
    }else{
      if(!Number.isInteger(limit)||limit<0||limit>50)throw Error('Лимит от 0 до 50 центов.');
      if(key?.trim()){
        if(!this.storage.isEncryptionAvailable())throw Error('Шифрование недоступно. Ключ не сохранён.');
        next.secret=this.storage.encryptString(key.trim()).toString('base64');
      }
      if(!next.secret)throw Error('Введите ключ DeepSeek.');
      next.enabled=!!enabled;
      next.limit=limit;
      for(const [name,n] of Object.entries(periods)){
        next.jobs[name]||={due:this.now()+n*day};
        if(key?.trim())delete next.jobs[name].retry;
      }
    }
    this.write(next);this.version++;
    return this.info();
  }
  event(message){
    const events=[...(this.state.events||[]),{at:this.now(),message}].slice(-100);
    this.write({...this.state,events});
  }
  client(input,onCharge){
    const version=this.version;
    let key=input?.trim();
    if(!key&&this.state.secret){
      try{key=this.storage.decryptString(Buffer.from(this.state.secret,'base64'));}
      catch{throw Error('Не удалось расшифровать ключ. Сохраните его заново.');}
    }
    return {key,request:(url,opts)=>{
      if(version!==this.version)throw Error('Настройки изменены.');
      const month=this.month(),calls=this.state.months[month]||0;
      if(!Number.isSafeInteger(calls)||calls<0||calls>=25||(calls+1)*2>this.state.limit)
        throw Error('Месячный лимит DeepSeek исчерпан.');
      // 48 kB of UTF-8 + chat overhead and 2048 output tokens at peak Flash prices.
      if(Buffer.byteLength(opts.body)>48000)throw Error('Слишком большой запрос DeepSeek.');
      this.write({...this.state,months:{...this.state.months,[month]:calls+1}});
      onCharge?.();
      return this.fetcher(url,opts).then(response=>{
        this.event('Ответ API · HTTP '+(response?.status||'получен'));
        return response;
      });
    }};
  }
  async tick(run,manual=false){
    if(manual){
      this.event('Ручная проверка · запрос принят');
      if(this.busy)throw Error('Цикл уже выполняется.');
      if(!this.state.secret)throw Error('Сначала сохраните ключ DeepSeek.');
    }else if(this.busy||!this.state.enabled)return;
    const summary={calls:0};
    this.busy=true;
    const version=this.version;
    try{
      for(const [name,n] of Object.entries(periods)){
        const job=this.state.jobs[name],now=this.now();
        if(!manual&&(now<job.due||now<(job.retry||0)))continue;
        const title=(manual?'Проверка':'Расписание')+' · '+(name==='weekly'?'отчёт':'задания');
        this.event(title+' · начало');
        const valid=()=>version===this.version;
        let result;
        try{result=await run(name,()=>{
          const c=this.client(undefined,()=>{summary.calls++;this.event(title+' · отправка № '+summary.calls);});
          this.event(title+' · ключ прочитан');
          return c;
        },valid,Math.min(2,Math.max(0,3-summary.calls)));}
        catch(e){
          if(!valid())throw Error('Настройки изменены. Проверка остановлена.');
          const msg=/^(DeepSeek вернул код|Месячный лимит|Не удалось расшифровать|Слишком большой запрос|Не удалось связаться|Не удалось проверить|После трёх попыток|Недостоверный ответ|Введите ключ|Нет подходящих слов)/.test(e.message)?e.message:'Ошибка запроса DeepSeek.';
          this.event(title+' · '+msg);
          if(manual){summary[name]=msg;continue;}
          this.write({...this.state,jobs:{...this.state.jobs,[name]:{...job,error:msg,retry:now+day}}});
          continue;
        }
        if(!valid())throw Error('Настройки изменены. Проверка остановлена.');
        this.event(title+' · '+String(result||'Прервано'));
        if(manual){summary[name]=result||'Операция прервана.';continue;}
        this.write({...this.state,jobs:{...this.state.jobs,[name]:{due:now+n*day,last:now,result}}});
      }
      if(manual)return summary;
    }finally{this.busy=false;}
  }
}
module.exports={Automation};
