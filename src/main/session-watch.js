'use strict';
// Monotonic active time. A long event-loop gap can also mean Windows slept
// without sending suspend. Give the page time to answer after that gap.
class SessionWatch {
  constructor({now,log,open,reveal,visible}) {
    Object.assign(this,{now,log,open,reveal,visible});
    this.active=false;
    this.pauses=new Set();
  }
  start(){
    if(this.active)return;
    this.active=true;
    this.elapsed=0;
    this.last=this.now();
    this.failures=0;
    this.retryAt=0;
    this.replace('первый запуск');
  }
  stop(){this.active=false;this.win=null;}
  pause(reason){
    this.pauses.add(reason);
    this.log('Пауза Windows · '+reason);
  }
  resume(reason){
    this.pauses.delete(reason);
    this.log('Возврат Windows · '+reason);
    if(this.active&&!this.pauses.size)this.wake();
  }
  wake(){
    this.last=this.signal=this.now();
    this.force=true;
    this.retryAt=this.last;
    this.tick();
  }
  pulse(win){
    if(!this.active||!win||win!==this.win)return;
    if(!this.ready)this.log('Интерфейс занятия отвечает');
    this.ready=true;
    this.signal=this.now();
    if(this.signal-this.created>30000)this.failures=0;
  }
  fault(win,reason){
    if(!this.active||!win||win!==this.win||this.faultReason)return;
    this.faultReason=reason;
    this.log('Сбой занятия · '+reason);
  }
  replace(reason){
    this.log('Окно занятия · '+reason);
    this.win=null;
    this.ready=false;
    this.force=false;
    this.faultReason=null;
    this.created=this.signal=this.now();
    this.retryAt=this.created+Math.min(60000,2000*2**Math.min(this.failures++,5));
    try{this.win=this.open();}
    catch(e){this.log('Не удалось открыть окно · '+e.name);}
  }
  tick(){
    if(!this.active||this.pauses.size)return;
    const now=this.now(),gap=now-this.last;
    this.last=now;
    if(gap>10000||gap<0){
      this.log('Перерыв в работе · '+Math.round(gap/1000)+' с');
      this.signal=now;
      this.force=true;
    }else if(this.ready&&!this.faultReason)this.elapsed+=gap;
    const w=this.win;
    try{
      const reason=this.faultReason||(!w||w.isDestroyed()?'окно отсутствует':
        now-this.signal>20000?'нет ответа интерфейса':null);
      if(reason){
        if(now>=this.retryAt)this.replace(reason);
        return;
      }
      if(this.force||((this.ready||now-this.created>=4000)&&!this.visible(w))){
        this.force=false;
        this.reveal(w);
        if(!this.visible(w))this.fault(w,'не удалось показать окно');
      }
    }catch(e){this.fault(w,'проверка окна · '+e.name);}
  }
}
module.exports={SessionWatch};
