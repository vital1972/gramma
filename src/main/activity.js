'use strict';
// Session time survives recreation of the renderer. Only explicit input restarts it.
class Activity {
  constructor(now=Date.now){
    this.now=now;
    this.last=now();
    this.started=false;
    this.active=0;
    this.wait=0;
    this.idle=0;
    this.left=0;
    this.paused=false;
    this.ended=false;
  }
  read(){
    const t=this.now(),dt=t-this.last;
    this.last=t;
    if(!this.paused&&!this.ended&&dt>0){
      if(dt>10000){this.left=0;return this.active;} // missed suspend or blocked process
      if(!this.started)this.wait+=dt;
      else{
        const work=Math.min(this.left,dt);
        this.active+=work;
        this.left-=work;
        this.idle+=dt-work;
      }
    }
    return this.active;
  }
  input(){
    if(this.paused||this.ended)return;
    this.read();
    this.started=true;
    this.left=45000;
  }
  pause(value){
    this.read();
    this.paused=value;
    if(value)this.left=0;
  }
  finish(){
    this.read();
    this.ended=true;
    return {seconds:Math.round(this.active/1000),waitSeconds:Math.round(this.wait/1000),idleSeconds:Math.round(this.idle/1000)};
  }
}
module.exports={Activity};
