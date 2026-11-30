(function(root){
'use strict';
const D=typeof module!=='undefined'&&module.exports?require('./ops-data.js'):root.OpsData;
const {clamp,weapon,enemies,stages}=D;
const laneX=[-4,0,4], freshStats=()=>({grenades:0,rockets:0,truck:0,heli:0,head:0,sniperHeads:0,focus:0,chain:0,kits:0,boss:0,shots:0,hits:0,nonSniper:0,kills:0});
function project(p,x,y,z){
 const sign=p.team===1?-1:1,depth=(z-p.z)*sign+3.6;
 return {x:500+((x-p.x)*sign-.86)*530/Math.max(.4,depth),y:202+(2.95-y)*530/Math.max(.4,depth),s:530/Math.max(.4,depth),depth};
}
function heightOf(e){return e.kind==='heli'?1.65:['truck','armor','tank'].includes(e.kind)?2:e.kind==='drone'?.9:e.kind==='boss'?2.7:e.duck?1.28:2.05;}
function bounds(p,e){
 const base=project(p,e.x,e.y||0,e.z),h=heightOf(e)*base.s;
 const vehicle=['truck','armor','tank','heli','drone'].includes(e.kind);
 return {x:base.x,y:base.y-h*.51,head:base.y-h*.88,w:base.s*(vehicle?(e.kind==='drone'?.95:2.15):.51),h:h*.54,depth:base.depth,base};
}
function makePlayer(i,p,team,bot){
 const max=100+p.suit*6+Math.min(15,Math.floor(p.xp/180));
 return {id:i,team,bot,kind:'operator',x:(i===0?0:(i%3-1)*3),z:team?15:0,y:0,lane:1,mx:0,mz:0,
  hp:max,maxHp:max,profile:p,slot:0,ammo:p.pair.map(k=>weapon[k].mag+p.parts[k][1]*2),reload:0,cool:0,
  held:false,duck:true,aimX:500,aimY:270,move:0,kits:1,grenades:2,rockets:1,focus:0,focusLeft:0,
  aid:3,uavs:1,droneTime:0,droneCool:0,down:0,respawn:0,life:0,chain:0,lastKill:-100,heat:0,overheat:false,stats:freshStats(),points:0,downs:0};
}
function maxAmmo(p){const k=p.profile.pair[p.slot];return weapon[k].mag+p.profile.parts[k][1]*2;}
function exposed(p,free){return !!(p.hp>0&&(free||p.held&&!p.reload&&!p.move));}
class Match {
 constructor(config={},profiles=[D.profile()],random=Math.random){
  this.config={mode:['campaign','challenge','coop','duel'].includes(config.mode)?config.mode:'campaign',
   stage:D.integer(config.stage,0,stages.length-1),difficulty:D.difficulties.includes(config.difficulty)?config.difficulty:'normal',
   free:!!config.free,teamSize:[1,2,4,5].includes(config.teamSize)?config.teamSize:1};
  if(this.duel){
   this.arena=D.arenaRules(this.config.free,this.config.teamSize,config.arenaId);
   this.config.arenaId=this.arena.id;
  }
  this.mission=stages[this.config.stage];this.map=this.mission.map;this.variant=this.mission.variants[this.config.difficulty];
  this.deployment=this.config.mode==='campaign'?D.deployment(this.variant):null;
  this.waves=this.deployment?this.deployment.waves.map(w=>w.events.map(e=>e.kind)):D.encounter(this.mission,this.config.difficulty);
  this.rand=random;this.t=0;this.wave=0;
  this.traits=this.config.mode==='campaign'?D.traits(this.variant.rawId):[];
  this.layout=this.config.mode==='campaign'?D.layout(this.variant.rawId):null;
  this.lanes=this.layout?this.layout.lanes:laneX;
  this.wait=1;this.queue=[];this.entities=[];this.fx=[];this.serial=0;this.state='playing';this.reason='';
  this.teamScore=[0,0];this.score=0;this.events=[];this.cover=[this.lanes.map(()=>110),this.lanes.map(()=>110)];this.resolved=false;
  this.civilian=!this.deployment&&this.variant.conditions.some(x=>x[0]==='civilianLost')&&this.config.mode==='campaign'?{id:-1,kind:'civilian',hp:100,x:-4,z:10,y:0}:null;
  const drumGoal=this.variant.goals.find(x=>x[0]==='drums');
  const barrels=drumGoal?drumGoal[1]:this.traits.includes('barrel')||this.mission.number%3===1?1:0;
  this.drums=Array.from({length:barrels},(_,i)=>({kind:'drum',id:-2-i,x:-1.2+i*4,z:12.3-i,y:0,hp:1}));
  const count=this.duel?this.config.teamSize*2:this.config.mode==='coop'?Math.max(2,profiles.length):1;
  this.players=Array.from({length:count},(_,i)=>makePlayer(i,D.profile(this.duel?{}:profiles[i]),this.duel?i%2:0,!profiles[i]));
  this.players.forEach(p=>{p.lane=this.duel?(1+Math.floor(p.id/2))%3:(Math.floor(this.lanes.length/2)+p.id)%this.lanes.length;p.x=this.lanes[p.lane];});
 }
 get duel(){return this.config.mode==='duel';}
 get free(){return this.duel&&this.config.free;}
 get turret(){return this.traits.includes('mounted');}
 get targetScore(){return this.arena?.target||0;}
 get waveCount(){return this.config.mode==='challenge'?Infinity:this.config.mode==='coop'?4:this.waves.length;}
 event(kind,more={}){this.events.push({kind,...more});if(this.events.length>40)this.events.shift();}
 input(id,op,a,b){
  const p=this.players[id];if(!p||this.state!=='playing'||p.hp<=0)return;
  if(op==='aim'){if(Number.isFinite(a)&&Number.isFinite(b)){p.aimX=clamp(a,0,1000);p.aimY=clamp(b,0,562);}return;}
  if(op==='fire'){p.held=a===true;return;}
  if(op==='walk'&&this.free){p.mx=clamp(Number(a)||0,-1,1);p.mz=clamp(Number(b)||0,-1,1);return;}
  if(op==='lane'&&!this.free&&!p.move){const n=clamp(p.lane+Math.sign(Number(a)||0)*(p.team?-1:1),0,this.lanes.length-1);if(n!==p.lane){p.lane=n;p.move=.36;}return;}
  if(op==='swap'&&!this.turret){p.slot=1-p.slot;p.reload=0;p.cool=.25;return;}
  if(op==='reload'&&!this.turret&&!p.reload&&p.ammo[p.slot]<maxAmmo(p)){const k=p.profile.pair[p.slot];p.reload=weapon[k].reload/(1+.055*p.profile.parts[k][2]);return;}
  if(op==='kit'&&p.kits&&p.hp<p.maxHp){p.kits--;p.stats.kits++;p.hp=Math.min(p.maxHp,p.hp+Math.round(p.maxHp*.45));this.event('heal');return;}
  if(op==='focus'&&!this.duel&&p.focus<=0){p.focus=14;p.focusLeft=4;p.stats.focus++;p.aid=.1;this.event('focus');return;}
  if(op==='support'&&!this.duel&&p.uavs>0){p.uavs--;p.stats.supportDrone=(p.stats.supportDrone||0)+1;p.droneTime=8;p.droneCool=0;this.event('support');return;}
  if(op==='revive'&&this.config.mode==='coop'){const ally=this.players.find(a=>a.hp<=0&&a.down>0);if(ally){ally.hp=Math.ceil(ally.maxHp*.45);ally.down=0;ally.life=2;this.event('revive');}return;}
  if((op==='grenade'||op==='rocket')&&p[op==='grenade'?'grenades':'rockets']>0){
   const key=op==='grenade'?'grenades':'rockets';p[key]--;p.stats[key]++;
   const targets=this.targets(p);const point=this.impactPoint(p,targets);const radius=op==='rocket'?3.9:3.1;
   this.explode(p,point,radius,op==='rocket'?160:70);this.event('blast');
  }
 }
 targets(p){return this.duel?this.players.filter(e=>e.team!==p.team&&e.hp>0):this.entities.filter(e=>e.hp>0&&e.kind!=='civilian');}
 aimHit(p,targets){
  let best=null,dist=Infinity;
  for(const e of targets){const q=bounds(p,e);if(q.depth<1)continue;
   const dx=(p.aimX-q.x)/(q.w+5),dy=(p.aimY-q.y)/(q.h+4);
   if(Math.abs(dx)>1||Math.abs(dy)>1)continue;
   const order=q.depth+.02*(dx*dx+dy*dy);if(order<dist){dist=order;best={e,head:!['truck','armor','tank','heli','drone','drum'].includes(e.kind)&&Math.abs(p.aimY-q.head)<q.h*.36&&Math.abs(dx)<.7};}
  }return best;
 }
 impactPoint(p,targets){
  const hit=this.aimHit(p,targets.concat(this.drums));if(hit)return hit.e;
  const sign=p.team?-1:1,depth=clamp(2.95*530/Math.max(55,p.aimY-202),7,20);
  return {x:p.x+sign*((p.aimX-500)*depth/530+.86),z:p.z+(depth-3.6)*sign,y:0};
 }
 fxAt(type,x,y,z,duration=.3){this.fx.push({type,x,y,z,end:this.t+duration});}
 explode(p,point,radius,damage){
  this.fxAt('blast',point.x,point.y||.8,point.z,.55);
  const affected=this.duel?this.targets(p):this.entities;
  for(const e of affected)if(Math.hypot(e.x-point.x,e.z-point.z)<=radius)this.damage(p,e,damage,false);
  for(const d of this.drums)if(d.hp>0&&Math.hypot(d.x-point.x,d.z-point.z)<radius){d.hp=0;p.stats.drums=(p.stats.drums||0)+1;this.explode(p,d,4,180);}
  if(this.civilian&&Math.hypot(this.civilian.x-point.x,this.civilian.z-point.z)<radius)this.civilian.hp=0;
 }
 damage(p,e,value,head){
  if(e.hp<=0||e.life>0)return;
  e.hp=Math.max(0,e.hp-value);e.hit=.15;
  if(e.hp>0)return;
  if(e.kind==='civilian'){
   if(this.deployment?.protectedId&&e.group===this.deployment.protectedId)this.end('lost','civilian lost');
   return;
  }
  if(e.group){
   const killed='unit:'+e.group;
   p.stats[killed]=(p.stats[killed]||0)+1;
   if(head){const key='headUnit:'+e.group;p.stats[key]=(p.stats[key]||0)+1;}
  }
  p.stats.kills++;p.stats.head+=Number(head);if(head&&e.kind==='sniper')p.stats.sniperHeads++;
  if(head){const key='head:'+e.kind;p.stats[key]=(p.stats[key]||0)+1;}
  if(['truck','heli','boss','drone','canister','infested'].includes(e.kind))p.stats[e.kind]=(p.stats[e.kind]||0)+1;
  p.infectedChain=e.kind==='infested'?(this.t-(p.lastInfected??-100)<=3?(p.infectedChain||0)+1:1):0;
  if(e.kind==='infested')p.lastInfected=this.t;p.stats.infectedChain=Math.max(p.stats.infectedChain||0,p.infectedChain);
  p.chain=this.t-p.lastKill<=3.0?p.chain+1:1;p.lastKill=this.t;p.stats.chain=Math.max(p.stats.chain,p.chain);
  this.score+=100+(head?60:0)+Math.min(10,p.chain-1)*25;
  this.fxAt('burst',e.x,(e.y||0)+1,e.z);
  if(this.duel){this.teamScore[p.team]++;p.points++;e.downs++;e.respawn=this.arena.respawn;e.held=false;e.mx=e.mz=0;
   if(this.teamScore[p.team]>=this.targetScore)this.end('time','score limit');}
 }
 shoot(p){
  const k=p.profile.pair[p.slot],w=weapon[k],mounted=this.turret;
  if(mounted){if(p.overheat)return;p.heat+=10;p.overheat=p.heat>=100;p.cool=.105;}
  else {if(!p.ammo[p.slot]){this.input(p.id,'reload');return;}p.ammo[p.slot]--;p.cool=w.interval;}
  p.stats.shots++;p.stats['fire:'+k]=(p.stats['fire:'+k]||0)+1;if(k!=='sniper'||mounted)p.stats.nonSniper++;
  const actors=this.duel?this.targets(p):this.entities.filter(e=>e.hp>0);
  const objects=actors.concat(this.drums.filter(d=>d.hp>0));if(this.civilian)objects.push(this.civilian);
  const hit=this.aimHit(p,objects);this.event('shot',{id:p.id});
  if(hit){
   const e=hit.e,head=hit.head;this.fxAt('hit',e.x,(e.y||0)+heightOf(e)*(head?.88:.5),e.z,.16);
   if(e.kind==='drum'){e.hp=0;p.stats.drums=(p.stats.drums||0)+1;this.explode(p,e,4.8,180);}
   else if(e===this.civilian)e.hp=0;
   else if(e.kind==='civilian')this.damage(p,e,e.hp,false);
   else if(this.duel&&!this.free&&!exposed(e,false)&&this.cover[e.team][e.lane]>0){this.cover[e.team][e.lane]=Math.max(0,this.cover[e.team][e.lane]-w.damage*.45);}
   else{
    p.stats.hits++;let damage=mounted?28+p.profile.vehicle*3:w.damage*(1+.10*p.profile.parts[k][0]);
    if(!mounted&&k==='shotgun')damage*=clamp(1.7-hit.e.z*.035,.8,1.6);
    if(e.kind==='shield'&&!head&&k!=='lmg')damage*=.4;
    this.damage(p,e,Math.ceil(damage*(head?1.9:1)),head);
   }
  }
  if(!mounted&&!p.ammo[p.slot])this.input(p.id,'reload');
 }
 waveList(){
  if(this.config.mode==='campaign'){return this.waves[this.wave-1];}
  if(this.config.mode==='coop')return [['grunt','runner','shield','medic'],['grenadier','sniper','grunt','rocket'],['infested','infested','medic','shield'],['boss','heli','rocket']][this.wave-1];
  const pool=['grunt','runner','grenadier','sniper','shield','rocket','medic','infested'];
  const seq=Array.from({length:Math.min(11,2+Math.floor(this.wave*.65))},(_,i)=>pool[(this.wave+i)%Math.min(pool.length,3+this.wave)]);
  if(this.wave%5===0)seq.push('boss');return seq;
 }
 startWave(){
  this.wave++;this.wait=-1;
  if(this.deployment){
   const wave=this.deployment.waves[this.wave-1];
   this.capacity=wave.capacity || Infinity;
   this.queue=wave.events.map((e,slot)=>({...e,slot,at:this.t+wave.delay+e.offset}));
  }else this.queue=this.waveList().map((kind,i)=>({kind,at:this.t+.68*i,slot:i}));
  this.event('wave');
  if(this.config.mode==='challenge'&&this.wave>1&&this.wave%5===1){this.players[0].kits++;this.players[0].grenades++;this.event('supply');}
 }
 spawn(q){
  const k=q.kind,i=q.slot,scale=(1+.25*D.difficulties.indexOf(this.config.difficulty))*(this.config.mode==='challenge'?1+.045*this.wave:1);
  const positions=this.layout&&this.layout.positions;
  const position=positions&&positions[(i+Math.max(0,this.wave-1)*5)%positions.length];
  const x=position?position[0]:k==='truck'?0:[-4.6,3.8,.2,6,-6.3,2.5][i%6],z=position?position[2]:k==='truck'?13:8.5+(i%3)*2.7+this.rand()*1.1;
  const lift=(position?position[1]:0)+(k==='heli'?3.7:k==='sniper'&&!position?1.1:k==='drone'?2.6:0),hp=k==='civilian'?100:Math.ceil(enemies[k][0]*scale);
  this.entities.push({id:++this.serial,kind:k,unitId:q.unitId,group:q.group,x,z,y:lift,home:x,alt:lift,hp,maxHp:hp,born:this.t,
   next:this.t+2.6+this.rand()*1.8,target:-1,lane:-1,hit:0,duck:false,seed:this.rand()*6.28});
 }
 hurtPlayer(p,n){if(p.hp<=0||p.life>0)return;p.hp=Math.max(0,p.hp-n);this.event('hurt',{id:p.id});
  if(!p.hp){p.held=false;p.down=12;p.downs++;this.event('down',{id:p.id});}}
 aiEnemy(e,dt){
  const age=this.t-e.born,k=e.kind; e.hit=Math.max(0,(e.hit||0)-dt);
  if(k==='civilian'){e.x=e.home+Math.sin(age*.6+e.seed)*.6;return;}
  e.x=e.home+Math.sin(age*(k==='runner'?1.6:.62)+e.seed)*(k==='truck'?.45:k==='heli'?2.4:.75);
  if(['runner','infested'].includes(k))e.z=Math.max(4.9,e.z-dt*.32);
  e.duck=k==='grunt'&&e.target<0&&Math.sin(age*1.5+e.seed)>.8;
  if(k==='bomb'){if(age>18)this.end('lost','bomb detonated');return;}
  if(k==='canister')return;
  if(k==='boss'&&age>42&&this.config.mode==='campaign'&&this.variant.conditions.some(x=>x[0]==='escapeBoss')){this.end('lost','commander escaped');return;}
  if(k==='heli')e.y=e.alt+Math.sin(age+e.seed)*.35;
  if(k==='boss'&&this.traits.includes('bossHeal')&&e.hp<e.maxHp*.65&&this.t>(e.feed||0)){
   const ally=this.entities.find(a=>a!==e&&a.hp>0&&a.kind==='infested');
   if(ally){ally.hp=0;e.hp=Math.min(e.maxHp,e.hp+Math.ceil(e.maxHp*.14));e.feed=this.t+8;this.fxAt('heal',e.x,2,e.z);}
  }
  if(k==='heli'&&!this.deployment&&this.traits.includes('airlift')&&age>5&&this.t>(e.airlift||0)&&this.entities.length<12){
   this.queue.push({kind:'grunt',at:this.t+.8,slot:e.id%5});this.queue.sort((a,b)=>a.at-b.at);e.airlift=this.t+8;
  }
  if(this.t<e.next)return;
  const alive=this.players.filter(p=>p.hp>0);if(!alive.length)return;
  if(k==='medic'){const ally=this.entities.find(a=>a!==e&&a.hp>0&&a.hp<a.maxHp);if(ally){ally.hp=Math.min(ally.maxHp,ally.hp+18);this.fxAt('heal',ally.x,1.8,ally.z);}}
  if(e.target<0){const target=alive[(e.id+Math.floor(this.t/4))%alive.length];e.target=target.id;e.lane=target.lane;e.next=this.t+(['grenadier','rocket','boss','heli'].includes(k)?1.8:.8);return;}
  const p=this.players[e.target],zone=['grenadier','rocket','boss','heli'].includes(k),dmg=Math.ceil(enemies[k][1]*(1+.2*D.difficulties.indexOf(this.config.difficulty)));
  if(p&&p.lane===e.lane&&p.hp>0){
   if(zone||k==='sniper'||exposed(p,false)||this.cover[0][p.lane]<=0)this.hurtPlayer(p,dmg);
   else if(!this.traits.includes('fixedCover'))this.cover[0][p.lane]=Math.max(0,this.cover[0][p.lane]-dmg*.8);
  }
  if(this.civilian&&this.civilian.hp>0&&e.kind==='captor')this.civilian.hp=Math.max(0,this.civilian.hp-5);
  if(this.deployment?.protectedId&&k==='captor'){
   const hostage=this.entities.find(unit=>unit.group===this.deployment.protectedId&&unit.hp>0);
   if(hostage)this.damage(this.players[0],hostage,5,false);
  }
  this.fxAt(zone?'blast':'incoming',this.lanes[e.lane],.65,.7,zone?.4:.15);
  e.target=-1;e.next=this.t+enemies[k][2];
 }
 bot(p){
  const ally=this.players.find(a=>a.hp<=0&&a.down>0);
  if(!this.duel&&ally&&ally.down<8)this.input(p.id,'revive');
  let target=this.targets(p)[0];if(!target){p.held=false;return;}
  if(this.t>=p.brain||p.brain===undefined){
   p.brain=this.t+.27+this.rand()*.3;const q=bounds(p,target);
   p.aimX=q.x+(this.rand()-.5)*q.w*1.5;p.aimY=q.y+(this.rand()-.5)*q.h*1.2;
   p.held=Math.sin(this.t*1.3+p.id)>.0;
   if(this.free){p.mx=Math.sin(this.t+p.id);p.mz=Math.cos(.8*this.t+p.id)*.6;}
   else if(this.rand()<.12)this.input(p.id,'lane',this.rand()<.5?-1:1);
   if(p.hp<p.maxHp*.36)this.input(p.id,'kit');
  }
 }
 updatePlayer(p,dt){
  if(p.hp<=0){p.down=Math.max(0,p.down-dt);if(this.duel&&(p.respawn-=dt)<=0){
    p.hp=p.maxHp;p.respawn=0;p.life=this.arena.invincible;p.held=false;p.reload=0;p.kits=1;p.grenades=2;p.rockets=1;p.ammo=p.profile.pair.map(k=>weapon[k].mag);p.z=p.team?15:0;
   }return;}
  p.life=Math.max(0,p.life-dt);p.hit=Math.max(0,(p.hit||0)-dt);
  if(p.bot)this.bot(p);
  p.cool=Math.max(0,p.cool-dt);p.move=Math.max(0,p.move-dt);p.focus=Math.max(0,p.focus-dt);p.focusLeft=Math.max(0,p.focusLeft-dt);
  if(this.free){const sign=p.team?-1:1,len=Math.max(1,Math.hypot(p.mx,p.mz));p.x=clamp(p.x+p.mx*dt*4*sign/len,-7,7);p.z=clamp(p.z+p.mz*dt*3.2*sign/len,p.team?8.2:-1,p.team?16:6.8);}
  else p.x+=(this.lanes[p.lane]-p.x)*(1-Math.exp(-dt*12));
  p.duck=!exposed(p,this.free);
  if(p.reload>0){p.reload=Math.max(0,p.reload-dt);if(!p.reload)p.ammo[p.slot]=maxAmmo(p);}
  p.heat=Math.max(0,p.heat-dt*(p.held?8:34));if(p.heat<25)p.overheat=false;
  if(p.held&&!p.cool&&!p.reload&&!p.move)this.shoot(p);
  if(!this.duel){
   p.droneTime=Math.max(0,p.droneTime-dt);p.droneCool=Math.max(0,p.droneCool-dt);
   if(p.droneTime>0&&!p.droneCool){const e=this.targets(p)[0];if(e){this.damage(p,e,9,false);this.fxAt('ally',e.x,1,e.z,.18);}p.droneCool=.8;}
   p.aid-=dt;if(p.aid<=0){const target=this.aimHit(p,this.targets(p))?.e||this.targets(p)[0];
    const c=p.profile.crew,rank=p.profile.training;
    if(c==='medic'&&p.hp<p.maxHp*.45)p.hp=Math.min(p.maxHp,p.hp+5+rank);
    else if(target){this.damage(p,target,(c==='heavy'?8:4)+rank+(p.focusLeft>0?12:0),false);this.fxAt('ally',target.x,1,target.z,.16);}
    p.aid=p.focusLeft>0?.52:3.3;
   }
  }
 }
 end(state,reason){if(this.state!=='playing')return;this.state=state;this.reason=reason;this.event('end');this.players.forEach(p=>p.held=false);}
 extract(){if(this.config.mode==='challenge'&&this.wave>0)this.end('bank','extracted');}
 tick(dt){
  if(this.state!=='playing')return;dt=clamp(dt,0,.1);this.t+=dt;
  this.fx=this.fx.filter(f=>f.end>this.t);
  for(const p of this.players){this.updatePlayer(p,dt);if(this.state!=='playing')return;}
  if(this.duel){if(this.t>=this.arena.duration)this.end('time','time limit');return;}
  if(this.wait>=0&&this.t>=this.wait)this.startWave();
  let alive=this.entities.filter(e=>e.hp>0&&e.kind!=='civilian').length;
  while(this.queue.length&&this.queue[0].at<=this.t){
   const next=this.queue[0];
   if(this.deployment&&next.kind!=='civilian'&&alive>=this.capacity)break;
   this.spawn(this.queue.shift());
   if(next.kind!=='civilian')alive++;
  }
  for(const e of this.entities)if(e.hp>0)this.aiEnemy(e,dt);
  if(this.state!=='playing')return;
  if(this.config.mode==='campaign'){
   const limit=this.variant.conditions.find(x=>x[0]==='timeout');
   if(limit&&limit[1]>0&&this.t>=limit[1]){this.end('lost','time expired');return;}
  }
  this.entities=this.entities.filter(e=>e.hp>0);
  if(this.civilian){this.civilian.x=-3+Math.sin(this.t*.21)*2;if(this.civilian.hp<=0){this.end('lost','civilian lost');return;}}
  if(!this.players.some(p=>p.hp>0)){this.end('lost','squad down');return;}
  if(this.config.mode==='campaign'&&['boss','infested','drone'].includes(this.variant.goals[0][0])){
   const required=this.variant.goals[0];
   const named=this.deployment?.goalIds[0];
   const value=this.players[0].stats[named?'unit:'+named:required[0]]||0;
   if((named||this.wave===this.waveCount)&&value>=required[1]){this.end('won','objective secured');return;}
  }
  if(!this.queue.length&&!this.entities.some(e=>e.kind!=='civilian')&&this.wait<0){
   this.entities.length=0;
   if(this.wave>=this.waveCount){
    const primary=this.variant.goals[0];
    if(this.config.mode==='campaign' && primary[0]!=='clear' && (this.goalValues()[primary[0]]||0)<primary[1])this.end('lost','objective missed');
    else this.end('won','area secured');
   }else this.wait=this.t+(this.deployment?0:1.45);
  }
 }
 goalValues(id=0){const p=this.players[id],s=p.stats;const values={...s,clear:Number(this.state==='won'),'head:any':s.head,
   'only:sniper':Number(s.shots>0&&s.shots===s['fire:sniper']),'only:lmg':Number(s.shots>0&&s.shots===s['fire:lmg']),
   noDrone:Number(!(s.supportDrone||0)),noItems:Number(!(s.grenades+s.rockets+s.kits+s.focus+(s.supportDrone||0))),noKits:Number(!s.kits),
   health:Math.floor(100*p.hp/p.maxHp),civilian:this.civilian?this.civilian.hp:100,time:Math.ceil(this.t)};
  if(this.deployment)this.deployment.goalIds.forEach((unit,i)=>{
   if(unit){const key=this.variant.goals[i][0];values[key]=s[(key.startsWith('head:')?'headUnit:':'unit:')+unit]||0;}
  });
  return values;
 }

 result(id=0){
  const p=this.players[id],v=this.goalValues(id),won=this.duel?this.teamScore[p.team]>this.teamScore[1-p.team]:this.state==='won';
  const goals=D.campaignGoals(this.mission,this.config.difficulty);
  const checks=goals.map(([k,n])=>k==='time'?v[k]<=n:v[k]>=n);
  return {won,checks,stars:this.state==='won'&&this.config.mode==='campaign'?checks.filter(Boolean).length:0,score:this.score,kills:p.stats.kills,wave:this.wave};
 }
}
function settle(profile,game,id=0){
 if(game.resolved||game.state==='playing')return 0;game.resolved=true;const r=game.result(id);
 if(game.config.mode==='duel')return 0;
 if(game.config.mode==='challenge')profile.record=Math.max(profile.record,r.score);
 const key=game.mission.id+game.config.difficulty;
 let reward=0;if(game.config.mode==='campaign'&&r.won){const old=profile.stars[key];profile.stars[key]=Math.max(old,r.stars);reward=35+r.stars*8+(old===0?40:0);}
 else if(game.config.mode==='challenge')reward=Math.min(150,Math.floor(r.score/80));
 else if(game.config.mode==='coop'&&r.won)reward=75;
 if(reward){profile.coins+=reward;profile.xp+=reward;if(r.won)profile.clears++;}return reward;
}
const api={Match,project,bounds,heightOf,exposed,maxAmmo,settle,laneX};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.OpsCore=api;
})(typeof window==='undefined'?globalThis:window);
