/* World coordinates use a 1000 by 562 design surface. All timers use seconds. */
(function (root) {
  'use strict';
  const missions = [
    {name:'First Light', place:'Kestrel Dock', time:'06:40', weather:'Clear', code:'KD',
     brief:'Hold the dock while the relay comes online.', waves:[['scout','scout'],['scout','striker','scout'],['striker','scout','striker']], accuracy:45, health:50, tint:'dawn'},
    {name:'Crosswind', place:'Greywater Pier', time:'14:10', weather:'Squall', code:'GP',
     brief:'Keep the pier open as a squall brings jammers in from the bay.', waves:[['scout','jammer','scout'],['striker','jammer','striker'],['jammer','striker','jammer','scout']], accuracy:50, health:55, tint:'rain'},
    {name:'Last Signal', place:'Beacon Nine', time:'19:25', weather:'Dusk', code:'B9',
     brief:'Break the carrier’s escort and keep Beacon Nine transmitting.', waves:[['jammer','scout','striker'],['striker','jammer','striker'],['carrier','scout','jammer']], accuracy:55, health:60, tint:'dusk'}
  ];
  const types = {
    scout:   {hp:3, radius:23, damage:7, period:4.8, windup:1.2, speed:1.00},
    striker: {hp:5, radius:29, damage:11, period:5.6, windup:1.4, speed:0.74},
    jammer:  {hp:4, radius:25, damage:15, period:6.5, windup:2.5, speed:1.13},
    carrier: {hp:18,radius:47, damage:20, period:6.0, windup:2.8, speed:0.48}
  };
  const coverX = [210,500,790];
  const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
  function freshSave(){return {best:[0,0,0], sound:true};}
  function cleanSave(raw) {
    const s=freshSave();
    if(raw && Array.isArray(raw.best)) s.best=s.best.map((_,i)=>clamp(Math.floor(Number(raw.best[i]))||0,0,3));
    s.sound=!(raw && raw.sound===false);
    return s;
  }
  function unlocked(save,i){return i===0 || save.best[i-1]>0;}
  function position(e, t, camera){
    const s=types[e.kind], age=Math.max(0,t-e.born);
    const arrive=Math.max(0,1-age/0.9);
    return {x:e.baseX+Math.sin(age*s.speed+e.seed)*28+arrive*arrive*e.entry-camera*42,
      y:e.baseY+Math.sin(age*1.2+e.seed)*9-arrive*arrive*68};
  }
  class Game {
    constructor(index, random=Math.random) {
      this.index=index; this.mission=missions[index];this.random=random;
      this.mode='playing';this.t=0;this.hp=100;this.maxAmmo=18;this.ammo=18;this.kits=1;
      this.reload=0;this.cooldown=0;this.move=0;this.lane=1;this.camera=0;this.held=false;
      this.aim={x:500,y:225}; this.wave=0;this.enemies=[];this.queue=[];this.nextWave=1;
      this.events=[];this.kills=0;this.shots=0;this.hits=0;this.serial=0;this.flash=0;this.hurt=0;
      this.beams=[];this.bursts=[];this.lastTarget=null;
    }
    signal(type,extra={}) {this.events.push(Object.assign({type},extra));}
    setAim(x,y) {this.aim={x:clamp(x,15,985),y:clamp(y,45,455)};}
    trigger(down){this.held=this.mode==='playing' && down;}
    get exposed(){return this.held && !this.move && !this.reload && this.ammo>0;}
    get accuracy(){return this.shots ? Math.round(this.hits*100/this.shots):0;}
    get stars(){return this.mode==='won' ? 1+Number(this.hp>=this.mission.health)+Number(this.accuracy>=this.mission.accuracy):0;}
    switchLane(dir){
      if(this.mode!=='playing'||this.move) return;
      const lane=clamp(this.lane+dir,0,2);if(lane===this.lane) return;
      this.lane=lane;this.move=.43;this.signal('move');
    }
    startReload(){
      if(this.mode!=='playing'||this.reload||this.ammo===this.maxAmmo)return;
      this.reload=1.4;this.signal('reload');
    }
    heal(){
      if(this.mode!=='playing'||this.kits===0||this.hp>=100)return;
      this.hp=Math.min(100,this.hp+40);this.kits--;this.signal('heal');
    }
    beginWave(){
      const sequence=this.mission.waves[this.wave++];this.nextWave=-1;
      this.queue=sequence.map((kind,i)=>({kind,i,count:sequence.length,at:this.t+i*.95}));
      this.signal('wave');
    }
    spawn(q){
      const k=types[q.kind], r=this.random, seed=r()*6.28;
      const xs=q.count===2?[365,650]:q.count===3?[285,692,497]:[230,690,435,810];
      const e={id:++this.serial,kind:q.kind,hp:k.hp,baseX:xs[q.i]+(r()-.5)*36,
        baseY:q.kind==='carrier'?167:179+((q.i+this.wave)%3)*34,seed,entry:q.i%2?130:-130,
        born:this.t,warn:0,target:-1,next:this.t+3+r()*1.4,hit:0};
      this.enemies.push(e);
    }
    shoot(){
      this.ammo--;this.shots++;this.cooldown=.145;this.flash=.095;
      let best=null,nearest=Infinity;
      for(const e of this.enemies){
        const p=position(e,this.t,this.camera), r=types[e.kind].radius*1.35;
        const d=Math.hypot((this.aim.x-p.x)/1.24,this.aim.y-p.y);
        if(d<=r && d/r<nearest){best=e;nearest=d/r;}
      }
      this.lastTarget=best?position(best,this.t,this.camera):{...this.aim};
      if(best){
        this.hits++;best.hp--;best.hit=.13;
        if(best.hp===0){
          this.kills++;this.bursts.push({...this.lastTarget,time:this.t,seed:best.seed});
          this.enemies=this.enemies.filter(e=>e!==best);this.signal('destroy');
        }
      }
      this.signal('shot',{hit:!!best});
      if(!this.ammo)this.startReload();
    }
    strike(e){
      const zone=e.kind==='jammer'||e.kind==='carrier';
      const hit=e.target===this.lane && (zone||this.exposed||this.move>0);
      const p=position(e,this.t,this.camera);
      this.beams.push({x:p.x,y:p.y,lane:e.target,time:this.t,zone});
      this.signal('incoming');
      if(hit){this.hp=Math.max(0,this.hp-types[e.kind].damage);this.hurt=.32;this.signal('damage');}
      e.target=-1;e.warn=0;e.next=this.t+types[e.kind].period;
    }
    finish(won){
      this.mode=won?'won':'lost';this.held=false;this.signal(this.mode);
    }
    tick(dt){
      if(this.mode!=='playing')return;
      dt=clamp(dt,0,.05);this.t+=dt;
      this.cooldown=Math.max(0,this.cooldown-dt);this.flash=Math.max(0,this.flash-dt);
      this.hurt=Math.max(0,this.hurt-dt);this.move=Math.max(0,this.move-dt);
      this.camera+=(this.lane-1-this.camera)*(1-Math.exp(-dt*10));
      if(this.reload>0){this.reload=Math.max(0,this.reload-dt);if(!this.reload){this.ammo=this.maxAmmo;this.signal('ready');}}
      if(this.nextWave>=0 && this.t>=this.nextWave)this.beginWave();
      while(this.queue.length && this.queue[0].at<=this.t)this.spawn(this.queue.shift());
      if(this.exposed&&!this.cooldown)this.shoot();
      for(const e of this.enemies){
        e.hit=Math.max(0,e.hit-dt);
        if(e.target<0 && this.t>=e.next){e.target=this.lane;e.warn=types[e.kind].windup;}
        else if(e.target>=0 && (e.warn-=dt)<=0)this.strike(e);
        if(this.hp===0){this.finish(false);return;}
      }
      this.beams=this.beams.filter(x=>this.t-x.time<.24);
      this.bursts=this.bursts.filter(x=>this.t-x.time<.52);
      if(!this.enemies.length&&!this.queue.length&&this.wave>0&&this.nextWave<0){
        if(this.wave===this.mission.waves.length)this.finish(true);
        else {this.nextWave=this.t+1.8;this.signal('clear');}
      }
    }
  }
  const api={Game,missions,types,position,coverX,clamp,cleanSave,freshSave,unlocked};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.Breakwater=api;
})(typeof window!=='undefined'?window:globalThis);
