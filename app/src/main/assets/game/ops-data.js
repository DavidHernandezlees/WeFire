(function(root){
'use strict';
const weapon = {
 rifle:{name:'Vela AR',family:'Assault rifle',mag:24,damage:16,interval:.145,reload:1.45},
 sniper:{name:'Meridian SR',family:'Sniper rifle',mag:5,damage:55,interval:.78,reload:1.9},
 shotgun:{name:'Breaker SG',family:'Shotgun',mag:7,damage:40,interval:.58,reload:1.65},
 lmg:{name:'Anchor MG',family:'Machine gun',mag:46,damage:12,interval:.105,reload:2.55}
};
const enemies={
 grunt:[46,8,3.8],sniper:[38,13,5],grenadier:[60,16,6],shield:[86,8,4],
 medic:[44,6,4.5],runner:[33,12,3],rocket:[70,22,6.5],truck:[130,10,6],
 heli:[165,14,5],boss:[225,18,5],infested:[35,11,3],drone:[35,9,3.5]
};
const maps=['Sand terminal','Old quarter','Metro platform','Rainworks','Summit array'];
const crew={scout:'Scout',medic:'Field medic',heavy:'Support gunner'};
const chapters=['First deployment','City under watch','Underground','Flood line','Last transmission'];
const difficulties=['normal','hard','veteran','nightmare'];
const records=typeof module!=='undefined'&&module.exports?require('./ops-rules.js'):root.OpsRules;
const layout=typeof module!=='undefined'&&module.exports?require('./ops-field.js'):root.OpsField;
const traits=typeof module!=='undefined'&&module.exports?require('./ops-context.js'):root.OpsContext;
const spawns=typeof module!=='undefined'&&module.exports?require('./ops-spawns.js'):root.OpsSpawns;
const groups=new Map();
for(const [rawId,title,goals,conditions,previous] of records){
 const chapter=Math.floor(rawId/1000000),tier=Math.floor(rawId/1000)%1000,number=rawId%1000;
 const id=chapter+'-'+number;
 if(!groups.has(id))groups.set(id,{id,name:title,map:chapter-1,number,variants:{}});
 groups.get(id).variants[difficulties[tier-1]]={rawId,goals,conditions,previous};
}
const stages=Array.from(groups.values()).sort((a,b)=>a.map-b.map||a.number-b.number);
Object.assign(enemies,{bomber:[45,12,4],engineer:[52,8,4],captor:[43,10,4],shotgun:[65,11,4],trainer:[54,10,4],canister:[22,0,99999],bomb:[26,0,99999]});
Object.assign(enemies,{armor:[155,14,5.5],tank:[235,20,6],gunner:[70,11,3.4]});
const labels={clear:'Clear the area',grenades:'Use grenades',rockets:'Use rockets',truck:'Destroy transports',heli:'Down gunships',drums:'Destroy fuel drums',focus:'Give focus-fire orders',chain:'Longest elimination chain',kits:'Use medkits',health:'Finish with health',time:'Finish within',boss:'Defeat commanders',drone:'Down UAVs',infested:'Defeat infected',infectedChain:'Longest infected chain',canister:'Destroy toxic tanks',noItems:'Use no consumables',noKits:'Use no medkits',noDrone:'Deploy no support drone'};
function objectiveText([k,n]){
 if(k.startsWith('head:'))return 'Headshot eliminations · '+(k==='head:any'?'any enemy':k.slice(5))+' × '+n;
 if(k.startsWith('only:'))return 'Fire only the '+weapon[k.slice(5)].family.toLowerCase();
 if(k==='clear'||k.startsWith('no'))return labels[k];
 return (labels[k]||k)+' · '+n+(k==='health'?'%':k==='time'?' s':'');
}
function campaignGoals(m,d){return m.variants[d].goals;}
function arenas(free,size){
 return spawns.arenas.filter(a=>a.free===free && a.minimum<=size && size<=a.maximum);
}
function arenaRules(free,size,id){
 const options=arenas(free,size);
 const arena=options.find(a=>a.id===id)||options[0];
 if(!arena)return {id:0,name:'Practice arena',duration:300,respawn:2.3,invincible:1.6,target:size===1?5:size===2?10:25};
 const scoreColumn={1:0,2:1,4:2,3:3,5:4};
 return {...arena,target:arena.scores[scoreColumn[size]]};
}
function deployment(variant){
 const record=spawns.missions[variant.rawId];
 if(!record || variant.conditions.some(([key])=>key==='bomb'))return null;
 const [goalIds,protectedId,rawWaves]=record;
 const waves=rawWaves.map(([delay,capacity,events])=>({
  delay:delay/1000,capacity,
  events:events.map(([unitId,ms])=>({unitId,group:spawns.groups[unitId]||unitId,kind:spawns.actors[unitId],offset:ms/1000}))
 }));
 const all=waves.flatMap(w=>w.events);
 // Some client goals depend on an event, reinforcement pool or unit outside the static roster.
 // Keep those stages playable with their objective-aware encounter generator.
 for(const [i,[key,needed]] of variant.goals.entries()){
  if(goalIds[i] && all.filter(e=>e.group===goalIds[i]).length<needed)return null;
  if(['heli','truck'].includes(key) && all.filter(e=>e.kind===key).length<needed)return null;
  if(key==='chain'||key==='infectedChain'){
   const eligible=e=>key==='infectedChain'?e.kind==='infested':e.kind!=='civilian';
   let chain=0,longest=0;
   for(const wave of waves){
    const targets=wave.events.filter(eligible);
    if(!targets.length||wave.delay+targets[0].offset>=3)chain=0;
    chain+=targets.length;
    longest=Math.max(longest,chain);
   }
   if(longest<needed)return null;
  }
 }
 if(protectedId && !all.some(e=>e.group===protectedId))return null;
 return {waves,goalIds,protectedId};
}
function encounter(m,d){
 const v=m.variants[d], goals=v.goals, tier=difficulties.indexOf(d),final=[];
 const pool=m.map===3?['infested','infested','runner']:['grunt','runner','grenadier','sniper','shield','medic'];
 const count=4+Math.min(8,m.map+m.number%4+tier);
 const troops=Array.from({length:count},(_,i)=>pool[(m.number+i)%pool.length]);
 const ensure=(k,n)=>{for(let i=troops.filter(e=>e===k).length;i<n;i++)troops.push(k);};
 for(const k of traits(v.rawId))if(enemies[k]&&!['boss','heli','truck','tank','armor','drone'].includes(k))ensure(k,1);
 for(const [k,n] of goals){
  if(k.startsWith('head:')&&k!=='head:any')ensure(k.slice(5),n+1);
  if(k==='infested'||k==='infectedChain')ensure('infested',n+2);
  if(k==='head:any'||k==='chain')while(troops.length<n+3)troops.push(pool[troops.length%pool.length]);
  if(['truck','heli','boss','drone','canister'].includes(k))for(let i=0;i<n;i++)final.push(k);
 }
 if(goals.some(([k])=>k==='infectedChain'))troops.sort((a,b)=>Number(a==='infested')-Number(b==='infested'));
 for(const k of traits(v.rawId))if(['boss','heli','truck','tank','armor','drone'].includes(k)&&!final.includes(k))final.push(k);
 if(v.conditions.some(x=>x[0]==='bomb'))final.unshift('bomb');
 if(m.map===0&&m.number===4&&!final.includes('truck'))final.unshift('truck');
 const mid=Math.ceil(troops.length/2);
 const waves=[troops.slice(0,mid),troops.slice(mid).concat(final)];
 // Keep a full uninterrupted chain achievable within one wave.
 const chain=goals.find(([k])=>k==='chain'||k==='infectedChain');
 if(chain){const eligible=waves[1].filter(k=>chain[0]==='chain'||k==='infested').length;
  waves[1].unshift(...Array(Math.max(0,chain[1]-eligible)).fill(chain[0]==='infectedChain'?'infested':'grunt'));}
 return waves;
}
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
const integer=(n,a,b)=>Number.isFinite(n)?clamp(Math.floor(n),a,b):a;
function profile(raw={}){
 raw=raw||{};const input=raw.stars||{}, stars={};
 for(const m of stages)for(const d of difficulties)stars[m.id+d]=integer(input[m.id+d],0,3);
 const guns=Object.keys(weapon),parts={};for(const k of guns){const a=(raw.parts||{})[k]||[];parts[k]=[0,1,2].map(i=>integer(a[i],0,10));}
 const pair=Array.isArray(raw.pair)?raw.pair:[];const primary=guns.includes(pair[0])?pair[0]:'rifle';
 const secondary=guns.includes(pair[1])&&pair[1]!==primary?pair[1]:guns.find(k=>k!==primary);
 return {stars,parts,pair:[primary,secondary],crew:Object.keys(crew).includes(raw.crew)?raw.crew:'scout',
   coins:integer(raw.coins??120,0,9999999),xp:integer(raw.xp,0,9999999),suit:integer(raw.suit,0,12),
   training:integer(raw.training,0,12),vehicle:integer(raw.vehicle,0,12),record:integer(raw.record,0,9999999),
   clears:integer(raw.clears,0,9999999),sound:raw.sound!==false};
}
const prerequisites = new Map(stages.flatMap(stage => difficulties.map(d => [stage.variants[d].rawId,stage.id+d])));
function available(p,i,d){
 if(!stages[i])return false;
 const rank=difficulties.indexOf(d);if(rank<0)return false;
 const prev=stages[i].variants[d].previous;
 return prev===0 || p.stars[prerequisites.get(prev)]>0;
}
function upgrade(p,part,index=0){
 const gun=p.pair[0],isGun=part==='gun';if(!isGun&&!['training','suit','vehicle'].includes(part))return false;
 if(isGun&&![0,1,2].includes(index))return false;
 const rank=isGun?p.parts[gun][index]:p[part], cost=40+rank*30;
 if(rank>=(isGun?10:12)||p.coins<cost)return false;
 p.coins-=cost;if(isGun)p.parts[gun][index]++;else p[part]++;return true;
}
function sweep(p,index,d){const m=stages[index];if(!m||p.stars[m.id+d]!==3||p.coins<15)return false;p.coins-=15;p.xp+=30;return true;}
const api={arenas,arenaRules,deployment,traits,layout,weapon,enemies,maps,crew,chapters,stages,objectiveText,campaignGoals,encounter,difficulties,clamp,integer,profile,available,upgrade,sweep};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.OpsData=api;
})(typeof window==='undefined'?globalThis:window);
