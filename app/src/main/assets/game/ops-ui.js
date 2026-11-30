(function(){
'use strict';
const D=OpsData,C=OpsCore,$=id=>document.getElementById(id);
let profile;const saveKey='breakwater.operations.v2';
try{profile=D.profile(JSON.parse(localStorage.getItem(saveKey))||{});}catch(_){profile=D.profile();}
let stage=D.stages.findIndex((m,i)=>D.available(profile,i,'normal')&&!profile.stars[m.id+'normal']);
if(stage<0)stage=0;
let tier='normal',mode='campaign',teamSize=1,free=false,chapter=D.stages[stage].map;
let arenaId=0;
let match=null,session=null,remote=null,noticeUntil=0,dialog='',last=0,queue=[],seq=0,busy=false,networkError=0,lastPoll=0,finished=false,pointer=null,fireId=null,padX=0,padZ=0,audio=null;
const names={campaign:['Campaign','46 operations'],challenge:['Challenge','Endurance score run'],coop:['Co-op','Squad raid'],duel:['Arena','Cover or free movement']};
function save(){try{localStorage.setItem(saveKey,JSON.stringify(profile));}catch(_){}}
function el(tag,txt,cls){const v=document.createElement(tag);if(txt!==undefined)v.textContent=txt;if(cls)v.className=cls;return v;}
function button(txt,fn,cls){const b=el('button',txt,cls);b.onclick=fn;return b;}
function row(txt,detail){const r=el('div',undefined,'row');r.append(el('span',txt));if(typeof detail==='string')r.append(el('small',detail));else if(detail)r.append(detail);return r;}
function line(txt){return el('p',txt);}
function stats(txt){return el('div',txt,'stat');}
function selector(pairs,selected,change){const s=el('select');for(const [value,label] of pairs){const o=el('option',label);o.value=value;s.append(o);}s.value=selected;s.onchange=()=>change(s.value);return s;}
function tabs(values,current,change){const wrap=el('div',undefined,'tabs');for(const [v,text] of values)wrap.append(button(text,()=>change(v),v===current?'on':''));return wrap;}
function scene(){return match||remote;}
function pid(){return session?session.id:0;}
function instruction(m){return D.campaignGoals(m,tier).map(D.objectiveText).join('  /  ');}
function activate(){if(!profile.sound)return;try{const A=window.AudioContext||window.webkitAudioContext;if(!A)return;if(!audio)audio=new A();if(audio.state==='suspended')audio.resume().catch(()=>{});}catch(_){}}
function blip(freq=460,volume=.035){if(!profile.sound||!audio||audio.state!=='running')return;const o=audio.createOscillator(),v=audio.createGain(),t=audio.currentTime;o.type='triangle';o.frequency.setValueAtTime(freq,t);o.frequency.exponentialRampToValueAtTime(Math.max(45,freq*.35),t+.09);v.gain.setValueAtTime(volume,t);v.gain.exponentialRampToValueAtTime(.0001,t+.1);o.connect(v);v.connect(audio.destination);o.start(t);o.stop(t+.11);o.onended=()=>{o.disconnect();v.disconnect();};}
function hub(){
 const m=D.stages[stage];$('modes').replaceChildren(...Object.entries(names).map(([key,[name,sub]])=>{
  const b=button('',()=>{mode=key;hub();},'mode'+(key===mode?' sel':''));b.append(el('strong',name),el('small',sub));return b;}));
 const arena=D.arenaRules(free,teamSize,arenaId);
 const description={campaign:m.id+'  '+m.name+'  ·  '+D.maps[m.map]+'  ·  '+tier,
 challenge:'Survive successive waves. Health carries over. Personal best '+profile.record+'.',
 coop:'Complete four waves with a squadmate. Revive downed teammates to stay in the fight.',
 duel:(free?'Free movement':'Cover positions')+'  ·  '+teamSize+' vs '+teamSize+'  ·  '+arena.name+'  ·  '+arena.duration/60+' min'};
 $('brief').textContent=description[mode];$('wallet').textContent=profile.coins+' CREDITS  /  LV '+(1+Math.floor(profile.xp/180));
 $('setup').textContent=mode==='campaign'?'Select mission':mode==='duel'?'Match rules':'Briefing';
 $('deploy').textContent=mode==='duel'||mode==='coop'?'Play with bots ▸':'Deploy ▸';
}
function clearInput(){if(scene())command('fire',false);if(scene())command('walk',0,0);pointer=fireId=null;padX=padZ=0;}
function modal(kind,kicker,title,body,actions){clearInput();dialog=kind;$('overlay').hidden=false;$('kicker').textContent=kicker;$('title').textContent=title;
 $('content').replaceChildren(...body);$('actions').replaceChildren(...actions.map(([text,fn],i)=>button(text,fn,i===0?'accent':'')));}
function close(){dialog='';$('overlay').hidden=true;last=0;}
function showGuide(){modal('guide','FIELD GUIDE','Operator controls',[
 line('Touch a target to aim. Hold FIRE to expose yourself and shoot, then release to duck. On desktop, aim with the mouse and hold left click or Space.'),
 line('Move with the arrows or A/D. Use W/S in free movement. R reloads, Q changes weapons, H heals, G throws a grenade, T launches a rocket, F orders focus fire, U deploys the support UAV, and E revives a teammate.'),
 line('Campaign objectives and supported wave rosters come from the 4.34.0 client. The offline game supplies combat behavior, arena scenery and encounters for the remaining stages.'),
 row('Sound',button(profile.sound?'On':'Off',()=>{profile.sound=!profile.sound;save();activate();showGuide();})),
 row('Original Breakwater build',button('Coastal missions',()=>location.assign('index.html?legacy=1')))
 ],[['Close',close]]);}
function armory(){
 const k=profile.pair[0],gun=D.weapon[k], gunOpt=Object.entries(D.weapon).map(([id,g])=>[id,g.name+' · '+g.family]);
 function equip(slot,value){const other=1-slot;if(value===profile.pair[other])profile.pair[other]=profile.pair[slot];profile.pair[slot]=value;save();armory();}
 function shop(name,key,rank,i){const cost=40+rank*30,max=key==='gun'?10:12;const b=button(rank>=max?'MAX':cost+' credits',()=>{if(D.upgrade(profile,key,i)){save();armory();}});b.disabled=rank>=max||profile.coins<cost;return row(name+' · '+rank,b);}
 modal('armory','LOADOUT / '+profile.coins+' CREDITS','Squad armory',[
 row('Primary',selector(gunOpt,k,v=>equip(0,v))),row('Secondary',selector(gunOpt,profile.pair[1],v=>equip(1,v))),
 row('Mercenary',selector(Object.entries(D.crew),profile.crew,v=>{profile.crew=v;save();armory();})),
 stats(gun.name.toUpperCase()+' COMPONENTS'),...['Damage','Magazine','Reload'].map((n,i)=>shop(n,'gun',profile.parts[k][i],i)),
 shop('Operator armor','suit',profile.suit),shop('Mercenary training','training',profile.training),shop('Turret vehicle','vehicle',profile.vehicle)
 ],[['Done',()=>{close();hub();}]]);}
function missionList(){
 const m=D.stages[stage],variants=D.difficulties.map(x=>[x,x[0].toUpperCase()+x.slice(1)]);
 const ch=selector(D.chapters.map((t,i)=>[String(i),(i+1)+' · '+t]),String(chapter),v=>{chapter=+v;missionList();});
 const body=[row('Chapter',ch),tabs(variants,tier,v=>{tier=v;missionList();})];
 for(const [i,s] of D.stages.entries())if(s.map===chapter){
  const n=profile.stars[s.id+tier],allowed=D.available(profile,i,tier);
  const b=button(allowed?(n?'★'.repeat(n):'Select'):'Locked',()=>{stage=i;close();hub();briefing();});
  b.disabled=!allowed;body.push(row(s.id+'  '+s.name,b));
 }
 modal('missions','CAMPAIGN / '+D.maps[chapter],'Mission select',body,[['Back',()=>{if(!D.available(profile,stage,tier))tier='normal';close();hub();}]]);
}
function arenaSelector(movement,players,current,change){
 const maps=D.arenas(movement,players);
 const options=maps.length?maps.map(a=>[String(a.id),a.name+' (#'+a.id+')']):[['0','Practice arena']];
 return selector(options,String(D.arenaRules(movement,players,current).id),v=>change(+v));
}
function briefing(){
 if(mode==='duel'){const arena=D.arenaRules(free,teamSize,arenaId);modal('brief','ARENA / RULES','Match settings',[
 row('Movement',selector([['cover','Cover positions'],['free','Free movement']],free?'free':'cover',v=>{free=v==='free';briefing();})),
 row('Teams',selector([1,2,4,5].map(x=>[String(x),x+' vs '+x]),String(teamSize),v=>{teamSize=+v;briefing();})),
 row('Arena rules',arenaSelector(free,teamSize,arena.id,v=>{arenaId=v;briefing();})),
 line(arena.duration/60+' minutes. First to '+arena.target+' eliminations wins. Respawn after '+arena.respawn+' s with '+arena.invincible+' s protection. A tied score at time is a draw.')
 ],[['Done',()=>{close();hub();}]]);return;}
 if(mode!=='campaign'){modal('brief','OPERATIONS',names[mode][0],mode==='challenge'?[line('Health, ammo, and consumables carry across waves. Earn score for eliminations, headshots, and chains. A boss appears every fifth wave. Extract through Pause to bank your score.')]:[line('Two to four players face four waves. A teammate can revive a downed operator before the timer expires. Both operators down ends the run.')],[['Deploy',launch],['Back',close]]);return;}
 const m=D.stages[stage],v=m.variants[tier];const options=[['Deploy',launch],['Missions',missionList]];
 if(profile.stars[m.id+tier]===3)options.push(['Sweep · 15 credits',()=>{if(D.sweep(profile,stage,tier)){save();briefing();hub();}}]);
 options.push(['Back',close]);modal('brief','MISSION '+m.id+' / '+tier.toUpperCase(),m.name,[
 ...v.goals.map(g=>row('☆  '+D.objectiveText(g))),stats(D.maps[m.map]+'  /  '+profile.coins+' credits  /  '+profile.xp+' XP')
 ],options);
}
function config(){return {mode,stage,difficulty:tier,free:mode==='duel'&&free,teamSize,arenaId};}
function enter(){close();$('desk').hidden=true;$('battle').hidden=false;finished=false;noticeUntil=0;$('notice').textContent='';last=0;}
function launch(){if(mode==='campaign'&&!D.available(profile,stage,tier)){missionList();return;}activate();match=new C.Match(config(),[profile]);remote=null;enter();toast(mode==='campaign'?D.stages[stage].name:names[mode][0],2);}
function toast(msg,seconds=1.4){$('notice').textContent=msg;noticeUntil=(scene()?.t||0)+seconds;}
function returnHome(){const old=session;clearInput();if(old)api({op:'leave',...creds(old)}).catch(()=>{});session=null;remote=null;match=null;queue=[];finished=false;close();$('battle').hidden=true;$('desk').hidden=false;hub();}
function result(r,g){
 if(finished)return;finished=true;const id=pid(),rew=match?C.settle(profile,match,id):0;
 if(!match&&g.config.mode==='coop'&&r.won){profile.coins+=75;profile.xp+=75;}save();
 const isDuel=g.config.mode==='duel',draw=isDuel&&g.teamScore[0]===g.teamScore[1],isCampaign=g.config.mode==='campaign';
 const title=draw?'Draw':isDuel?(r.won?'Match won':'Match lost'):g.state==='bank'?'Run banked':r.won?'Operation complete':'Squad down';
 const body=isCampaign?D.campaignGoals(D.stages[g.config.stage],g.config.difficulty).map((v,i)=>row((r.won&&r.checks[i]?'★  ':'☆  ')+D.objectiveText(v))):[];
 if(isDuel)body.push(line('Team score  '+g.teamScore.join(' – ')));
 body.push(stats('Wave '+g.wave+'  /  '+r.kills+' eliminations  /  '+g.score+' score'),line(g.reason+(rew?' · +'+rew+' credits':'')));
 const acts=[['Command',returnHome]];if(match)acts.push(['Replay',launch]);
 if(isCampaign&&r.won&&stage+1<D.stages.length&&D.available(profile,stage+1,tier))acts.unshift(['Next mission',()=>{stage++;chapter=D.stages[stage].map;launch();}]);
 modal('result',isCampaign?r.stars+' / 3 STARS':names[g.config.mode][0].toUpperCase(),title,body,acts);
}
function pause(){const g=scene();if(!g||finished||dialog)return;
 const acts=[['Resume',close]];if(match&&g.config.mode==='challenge'&&g.wave>0)acts.push(['Extract',()=>{close();match.extract();result(match.result(),match);}]);acts.push(['Leave operation',returnHome]);
 modal('pause',session?'LIVE ROOM / MATCH CONTINUES':'SIMULATION PAUSED','Operations menu',g.config.mode==='campaign'?D.campaignGoals(D.stages[stage],tier).map(v=>row(D.objectiveText(v))):[line(names[g.config.mode][0])],acts);
}
function updateHud(g){
 const p=g.players[pid()]||g.players[0],mode=g.config.mode,free=mode==='duel'&&g.config.free,m=D.stages[g.config.stage];
 const arena=g.arena;
 $('health').textContent=Math.ceil(p.hp)+' / '+p.maxHp;$('meter').style.width=p.hp/p.maxHp*100+'%';$('place').textContent=(mode==='campaign'?m.id+' · ':'')+(arena?arena.name:D.maps[g.map]);
 $('wave').textContent=mode==='duel'?g.teamScore.join(' – ')+'  /  '+Math.max(0,Math.ceil(arena.duration-g.t))+'s':'Wave '+Math.max(1,g.wave)+(mode==='challenge'?' · '+g.score:' / '+g.waveCount);
 const turret=mode==='campaign'&&D.traits(m.variants[g.config.difficulty].rawId).includes('mounted');
 $('switch').textContent=turret?'Turret':D.weapon[p.profile.pair[p.slot]].name;$('switch').disabled=turret;
 $('ammo').textContent=turret?'Heat '+Math.round(p.heat)+'%':p.reload?'Loading '+p.reload.toFixed(1):p.ammo[p.slot]+' · Reload';
 $('forwardrow').hidden=$('backrow').hidden=!free;
 document.querySelectorAll('.inventory button').forEach(b=>{const op=b.dataset.op;const remaining={kit:p.kits,rocket:p.rockets,grenade:p.grenades,support:p.uavs??1};
 b.hidden=(op==='revive'&&mode!=='coop')||((op==='focus'||op==='support')&&mode==='duel');
 const names={kit:'Medkit',grenade:'Grenade',rocket:'Rocket',focus:'Focus',support:'UAV',revive:'Revive'};b.textContent=names[op]+(op in remaining?' '+remaining[op]:op==='focus'&&p.focus>0?' '+Math.ceil(p.focus):'');
 b.disabled=p.hp<=0||(op in remaining&&remaining[op]<=0)||(op==='kit'&&p.hp===p.maxHp)||(op==='focus'&&p.focus>0)||(op==='revive'&&!g.players.some(a=>a.down>0&&a.hp<=0));});
 if(g.t>noticeUntil)$('notice').textContent='';
 const danger=g.entities.some(e=>e.target===p.id&&e.lane===p.lane&&['grenadier','heli','boss','rocket'].includes(e.kind));
 $('hint').textContent=p.hp<=0?(mode==='duel'?'Respawning…':'Down · awaiting revive'):p.overheat?'Turret overheated · release fire':danger?'Incoming impact · change cover':(g.civilian||g.entities.some(e=>e.kind==='civilian'))?'Protect the civilian':p.stats.shots===0&&g.t<8?'Aim at a target · hold FIRE to shoot':'';
}
function command(op,a,b){if(session){if(op==='aim'){const old=queue.findIndex(x=>x[0]==='aim');if(old>=0)queue.splice(old,1);}queue.push([op,a,b]);if(queue.length>32)queue.shift();}else if(match)match.input(0,op,a,b);}
function ready(){return !!scene()&&!dialog&&!finished;}
function aim(ev){const b=$('arena').getBoundingClientRect();command('aim',(ev.clientX-b.left)/b.width*1000,(ev.clientY-b.top)/b.height*562);}
function capture(e){try{e.target.setPointerCapture(e.pointerId);}catch(_){}}
$('arena').onpointerdown=e=>{if(!ready()||e.button>0)return;activate();capture(e);pointer=e.pointerId;aim(e);if(e.pointerType==='mouse')command('fire',true);};
$('arena').onpointermove=e=>{if(ready()&&(e.pointerId===pointer||e.pointerType==='mouse'))aim(e);};
function releaseAim(e){if(e.pointerId===pointer){pointer=null;if(e.pointerType==='mouse')command('fire',false);}}
$('arena').onpointerup=$('arena').onpointercancel=$('arena').onlostpointercapture=releaseAim;
$('fire').onpointerdown=e=>{if(ready()){activate();capture(e);fireId=e.pointerId;command('fire',true);}};
$('fire').onpointerup=$('fire').onpointercancel=$('fire').onlostpointercapture=e=>{if(e.pointerId===fireId){fireId=null;command('fire',false);}};
document.querySelectorAll('[data-op]').forEach(b=>b.onclick=()=>{if(ready())command(b.dataset.op);});
function move(key,down){if(!scene())return;const f=scene().config.mode==='duel'&&scene().config.free;
 if(!f){if(down&&(key==='left'||key==='right'))command('lane',key==='left'?-1:1);return;}
 if(key==='left'||key==='right')padX=down?(key==='left'?-1:1):0;else padZ=down?(key==='up'?1:-1):0;
 command('walk',padX,padZ);}
document.querySelectorAll('[data-key]').forEach(b=>{b.onpointerdown=e=>{if(ready()){capture(e);move(b.dataset.key,true);}};b.onpointerup=b.onpointercancel=b.onlostpointercapture=()=>move(b.dataset.key,false);});
const directions={a:'left',arrowleft:'left',d:'right',arrowright:'right',w:'up',arrowup:'up',s:'down',arrowdown:'down'};
const shortcuts={q:'swap',r:'reload',g:'grenade',t:'rocket',h:'kit',f:'focus',u:'support',e:'revive'};
window.onkeydown=e=>{if(e.key==='Escape'){back();return;}if(!ready())return;const k=e.key.toLowerCase();if(k in directions||k===' ')e.preventDefault();if(e.repeat)return;if(k in directions)move(directions[k],true);if(k in shortcuts)command(shortcuts[k]);if(k===' ')command('fire',true);if(k==='p')pause();};
window.onkeyup=e=>{if(!scene())return;const k=e.key.toLowerCase();if(k===' ')command('fire',false);if(k in directions)move(directions[k],false);};
function back(){if(dialog==='result'||dialog==='lobby'){returnHome();return true;}if(dialog){close();hub();return true;}if(scene()){pause();return true;}return false;}
window.breakwaterBack=back;window.breakwaterPause=pause;window.addEventListener('blur',pause);document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
$('armory').onclick=armory;$('manual').onclick=showGuide;$('pause').onclick=pause;$('setup').onclick=()=>mode==='campaign'?missionList():briefing();$('deploy').onclick=()=>mode==='campaign'?briefing():launch();
function creds(s){return {code:s.code,id:s.id,token:s.token};}
async function api(body){const ctrl=new AbortController(),limit=setTimeout(()=>ctrl.abort(),4000);try{const res=await fetch('/api/room',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:ctrl.signal});const v=await res.json();if(!res.ok)throw Error(v.error||'Room request failed');return v;}finally{clearTimeout(limit);}}
function field(ph,val=''){const n=el('input');n.placeholder=ph;n.value=val;n.setAttribute('aria-label',ph);return n;}
function lan(){
 if(location.protocol!=='http:'||location.hostname==='breakwater.invalid'){
  const addr=field('Room server IPv4 address');modal('lan','PRIVATE MULTIPLAYER','Connect to a host PC',[line('Start node tools/room_server.js on a computer on the same Wi-Fi. Enter the IPv4 address it displays.'),addr],[['Connect',()=>{
   const ip=addr.value.trim();if(!/^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|127\.)/.test(ip)||ip.split('.').length!==4||ip.split('.').some(x=>!/^\d{1,3}$/.test(x)||+x>255)){addr.setCustomValidity('Enter a private IPv4 address');addr.reportValidity();return;}
   if(location.hostname==='breakwater.invalid')location.assign('breakwater-room://'+ip+':8787');else location.assign('http://'+ip+':8787/operations.html');
  }],['Back',close]]);return;
 }
 const code=field('Six-digit room code');const note=line('Host a room or enter the code shown on the other device. Open slots are filled by bots when the host starts.');
 const gameType=selector([['coop','Co-op raid'],['duel','Arena']],mode==='duel'?'duel':'coop',()=>{}),size=selector([1,2,4,5].map(n=>[String(n),n+' vs '+n]),String(teamSize),()=>{}),movement=selector([['cover','Cover'],['free','Free movement']],free?'free':'cover',()=>{});
 let roomArenaId=arenaId;
 const arenaRow=row('Arena rules');
 function updateArena(){
  const control=arenaSelector(movement.value==='free',+size.value,roomArenaId,v=>{roomArenaId=v;});
  roomArenaId=+control.value;
  arenaRow.replaceChildren(el('span','Arena rules'),control);
  arenaRow.hidden=gameType.value!=='duel';
 }
 size.onchange=movement.onchange=gameType.onchange=updateArena;
 updateArena();
 async function connect(create){if(busy)return;busy=true;try{const v=await api(create?{op:'create',mode:gameType.value,teamSize:+size.value,free:movement.value==='free',arenaId:roomArenaId,stage}:{op:'join',code:code.value.trim()});
 session={...creds(v),token:v.token};seq=0;queue=[];lastPoll=0;networkError=0;lobby(v);}catch(e){note.textContent=e.message;}finally{busy=false;}}
 modal('lan','LOCAL NETWORK','Room setup',[note,row('Mode',gameType),row('Arena teams',size),row('Arena movement',movement),arenaRow,code],[['Create room',()=>connect(true)],['Join code',()=>connect(false)],['Back',close]]);
}
function lobby(v){const note=line(v.count+' of '+v.capacity+' players joined.');note.id='members';
 const options=[];if(v.host)options.push(['Start match',async()=>{try{const s=session;if(!s)return;const r=await api({op:'start',...creds(s)});if(s===session)adopt(r);}catch(e){note.textContent=e.message;}}]);options.push(['Leave',returnHome]);
 modal('lobby','ROOM '+v.code,v.config.mode==='coop'?'Squad room':'Arena room',[line('Share code '+v.code+' with the other player.'),note],options);}
function adopt(v){
 if(!v.game){if($('members'))$('members').textContent=v.count+' of '+v.capacity+' players joined.';return;}
 if(!remote){mode=v.config.mode;enter();}
 remote=v.game;if(remote.state!=='playing')result(v.result,remote);
}
async function poll(now){
 if(!session||busy||finished||now-lastPoll<(remote?85:450))return;lastPoll=now;busy=true;const s=session;
 const inputs=queue.splice(0,32);try{const v=await api({op:'poll',...creds(s),seq:++seq,inputs});if(session===s){networkError=0;adopt(v);}}
 catch(e){if(s===session){command('fire',false);networkError++;if(networkError>3){const msg=e.message;returnHome();modal('error','MULTIPLAYER','Connection lost',[line(msg)],[['Back',close]]);}}}finally{busy=false;}
}
$('rooms').onclick=lan;
function frame(now){
 const dt=last?Math.min(.075,(now-last)/1000):0;last=now;
 if(session)poll(now);
 if(match&&!dialog&&!finished){match.tick(dt);for(const e of match.events){
  if(e.kind==='wave')toast('Wave '+match.wave+' inbound');else if(e.kind==='shot'&&e.id===0)blip(215,.025);else if(e.kind==='heal'||e.kind==='focus'||e.kind==='revive'||e.kind==='supply')toast(e.kind.toUpperCase());else if(e.kind==='blast')blip(96,.06);
 }match.events.length=0;if(match.state!=='playing')result(match.result(),match);}
 const g=scene();if(g){OpsRender.draw(g,pid());updateHud(g);}requestAnimationFrame(frame);
}
hub();requestAnimationFrame(frame);
})();
