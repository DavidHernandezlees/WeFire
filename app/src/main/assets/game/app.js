(function(){
  'use strict';
  const {Game,missions,cleanSave,unlocked}=window.Breakwater;
  const $=id=>document.getElementById(id), canvas=$('world');
  let save;try{save=cleanSave(JSON.parse(localStorage.getItem('breakwater.v1')));}catch(_){save=cleanSave(null);}
  let selected=Math.max(0,missions.findIndex((m,i)=>unlocked(save,i)&&!save.best[i]));
  let game=null,dialog='',audio=null,previous=0,elapsed=0,noticeUntil=0,firePointer=null,aimPointer=null,ignoreMouse=false;
  function persist(){try{localStorage.setItem('breakwater.v1',JSON.stringify(save));}catch(_){}}
  function activateAudio(){
    if(!save.sound)return;
    try{const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return;
      if(!audio)audio=new Audio();if(audio.state==='suspended')audio.resume().catch(()=>{});
    }catch(_){}
  }
  function tone(hz,end,duration,shape='sine',volume=.07,delay=0){
    if(!save.sound||!audio||audio.state!=='running')return;
    try{const t=audio.currentTime+delay,osc=audio.createOscillator(),vol=audio.createGain();
      osc.type=shape;osc.frequency.setValueAtTime(hz,t);osc.frequency.exponentialRampToValueAtTime(end,t+duration);
      vol.gain.setValueAtTime(.0001,t);vol.gain.exponentialRampToValueAtTime(volume,t+.008);
      vol.gain.exponentialRampToValueAtTime(.0001,t+duration);osc.connect(vol);vol.connect(audio.destination);
      osc.start(t);osc.stop(t+duration+.01);osc.onended=()=>{osc.disconnect();vol.disconnect();};
    }catch(_){}
  }
  function sound(evt){
    if(evt.type==='shot'){tone(220,52,.075,'sawtooth',.038);if(evt.hit)tone(750,480,.045,'sine',.033,.012);}
    if(evt.type==='destroy'){tone(132,30,.21,'sawtooth',.07);tone(620,170,.14,'triangle',.06);}
    if(evt.type==='move')tone(112,78,.14,'triangle',.05);
    if(evt.type==='reload'||evt.type==='ready')tone(evt.type==='ready'?480:195,evt.type==='ready'?680:120,.12,'triangle',.07);
    if(evt.type==='damage')tone(92,47,.22,'square',.04);
    if(evt.type==='heal'||evt.type==='won'){tone(392,410,.16,'sine',.09);tone(587,630,.24,'sine',.08,.13);}
    if(evt.type==='wave'||evt.type==='incoming')tone(evt.type==='wave'?400:190,evt.type==='wave'?540:96,.12,'triangle',.04);
  }
  function selectView(){
    $('brief').textContent=missions[selected].brief;$('totalStars').textContent=save.best.reduce((a,b)=>a+b,0)+' / 9 STARS';
    $('missionList').textContent='';
    missions.forEach((m,i)=>{
      const available=unlocked(save,i),b=document.createElement('button');
      b.className='mission'+(selected===i?' selected':'')+(available?'':' locked');
      b.setAttribute('aria-label',m.name+(available?', select mission':', locked'));b.setAttribute('aria-pressed',String(selected===i));
      b.innerHTML='<span class="mission-code">0'+(i+1)+'</span><span><span class="mission-name">'+m.name+'</span><span class="mission-place">'+m.place+'</span></span><span class="mark">'+(available?(save.best[i]?'★'.repeat(save.best[i]):'↗'):'')+'</span>';
      b.onclick=()=>{activateAudio();if(available){selected=i;selectView();tone(420,530,.08);}else locked(i);};$('missionList').appendChild(b);
    });
    $('sound').textContent=save.sound?'Sound on':'Sound off';$('sound').setAttribute('aria-pressed',String(save.sound));
  }
  function stopInputs(){aimPointer=null;firePointer=null;ignoreMouse=false;if(game)game.trigger(false);$('fire').classList.remove('active');}
  function showDialog(kind,kicker,title,content,buttons){
    stopInputs();dialog=kind;$('dialogKicker').textContent=kicker;$('dialogTitle').textContent=title;
    $('dialogBody').innerHTML=content;$('dialogActions').textContent='';
    buttons.forEach((item,i)=>{const b=document.createElement('button');b.textContent=item[0];b.className=i===0?'primary':'secondary';
      b.onclick=()=>{activateAudio();item[1]();};$('dialogActions').appendChild(b);});
    $('overlay').hidden=false;
    $('home').setAttribute('aria-hidden','true');$('hud').setAttribute('aria-hidden','true');
    $('dialogActions').firstChild.focus({preventScroll:true});
  }
  function dismiss(){dialog='';$('overlay').hidden=true;$('home').setAttribute('aria-hidden',String(!!game));$('hud').setAttribute('aria-hidden',String(!game));previous=0;}
  function home(){game=null;stopInputs();dismiss();$('shell').classList.remove('playing');$('hud').hidden=true;$('home').hidden=false;selectView();$('deploy').focus({preventScroll:true});}
  function guide(){
    const rows=[['Aim','Touch or drag over a drone. On desktop, move the mouse.'],['Fire','Hold FIRE to rise and shoot. Release to duck. Mouse click or Space also fires.'],
      ['Cover','Tap ‹ or › to shift position (A / D). Move when a jammer marks your cover.'],['Supplies','Reload (R) behind cover. One medkit (+ or H) restores up to 40 integrity.'],
      ['Stars','Clear each mission, finish at or above its integrity target, and meet its accuracy goal.']];
    showDialog('guide','OPERATOR MANUAL','Field guide',rows.map(r=>'<div class="guide-row"><b>'+r[0]+'</b><span>'+r[1]+'</span></div>').join(''),[['Got it',()=>{dismiss();$('guideOpen').focus();}]]);
  }
  function locked(i){showDialog('locked','MISSION ACCESS',missions[i].name,'<p>Clear '+missions[i-1].name+' to unlock this operation.</p>',[['Back to campaign',()=>{dismiss();selectView();}]]);}
  function notify(s,duration){$('notice').textContent=s;noticeUntil=game.t+duration;}
  function launch(i){
    if(!unlocked(save,i))return;activateAudio();selected=i;game=new Game(i);dismiss();stopInputs();
    $('home').hidden=true;$('hud').hidden=false;$('shell').classList.add('playing');$('hudPlace').textContent=game.mission.place.toUpperCase();
    $('notice').textContent='';noticeUntil=0;previous=0;updateHud();
  }
  function pause(){if(!game||game.mode!=='playing'||dialog)return;
    showDialog('pause','COMMS ON STANDBY','Paused','<p>'+game.mission.name+' · Wave '+Math.max(1,game.wave)+' of 3</p>',[['Resume',dismiss],['Restart',()=>launch(selected)],['Campaign',home]]);
  }
  function result(){
    const won=game.mode==='won',s=game.stars,m=game.mission;
    if(won){save.best[selected]=Math.max(save.best[selected],s);persist();}
    const goals=[['Clear all three waves',won],['Finish with '+m.health+'% integrity or more',won&&game.hp>=m.health],['Reach '+m.accuracy+'% accuracy',won&&game.accuracy>=m.accuracy]];
    const body=goals.map(g=>'<div class="star-row '+(g[1]?'earned':'')+'"><i>'+(g[1]?'★':'☆')+'</i>'+g[0]+'</div>').join('')+
      '<div class="statrow">'+game.kills+' DRONES  /  '+game.accuracy+'% ACCURACY  /  '+game.hp+'% INTEGRITY</div>';
    const next=won&&selected<missions.length-1;
    const buttons=next?[['Next mission',()=>launch(selected+1)],['Replay',()=>launch(selected)],['Campaign',home]]:
      won?[['Campaign',home],['Replay',()=>launch(selected)]]:[['Try again',()=>launch(selected)],['Campaign',home]];
    showDialog('result',m.name.toUpperCase()+'  /  '+(won?s+' OF 3 STARS':'SIGNAL LOST'),won?(selected===2?'Coast secured':'Relay secured'):'Relay offline',body,buttons);
  }
  function setText(id,s){const el=$(id);s=String(s);if(el.textContent!==s)el.textContent=s;}
  function updateHud(){
    if(!game)return;const g=game;
    setText('hp',g.hp);$('hpbar').style.width=g.hp+'%';$('hpbar').style.background=g.hp<35?'#ff8968':'#8ce2bd';
    setText('wave','WAVE '+Math.max(1,g.wave)+' / '+g.mission.waves.length);setText('ammo',g.reload?Math.ceil(g.reload*10)/10:g.ammo);
    setText('reloadLabel',g.reload?'LOADING':'RELOAD');$('reload').disabled=!!g.reload||g.ammo===g.maxAmmo;
    $('kit').disabled=!g.kits||g.hp>=100;$('kit').querySelector('span').textContent=g.kits?'MEDKIT':'USED';
    $('left').disabled=g.lane===0||g.move>0;$('right').disabled=g.lane===2||g.move>0;
    setText('post','COVER 0'+(g.lane+1));setText('pose',g.move?'MOVING':g.reload?'RELOADING':g.exposed?'EXPOSED':'IN COVER');
    if(g.t>=noticeUntil)setText('notice','');
    const zone=g.enemies.some(e=>e.target===g.lane&&(e.kind==='jammer'||e.kind==='carrier'));
    let hint='';
    if(zone)hint='COVER MARKED  ·  Move left or right';
    else if(selected===0&&g.t<10&&g.kills===0)hint='Aim at a drone  ·  Hold FIRE to shoot';
    else if(selected===0&&g.t<23&&g.kills>0&&g.kills<3)hint='Release FIRE to duck behind cover';
    setText('tutorial',hint);$('fire').classList.toggle('active',g.exposed);
  }
  function screenAim(ev){
    const b=canvas.getBoundingClientRect();game.setAim((ev.clientX-b.left)*1000/b.width,(ev.clientY-b.top)*562/b.height);
  }
  function ready(){return game&&game.mode==='playing'&&!dialog;}
  function capture(el,id){try{el.setPointerCapture(id);}catch(_){}}
  canvas.addEventListener('pointerdown',ev=>{
    if(!ready()||ev.button>0||aimPointer!==null)return;ev.preventDefault();activateAudio();aimPointer=ev.pointerId;capture(canvas,ev.pointerId);screenAim(ev);
    if(ev.pointerType==='mouse'){ignoreMouse=true;game.trigger(true);}
  });
  canvas.addEventListener('pointermove',ev=>{if(ready()&&(ev.pointerId===aimPointer||ev.pointerType==='mouse'))screenAim(ev);});
  function endAim(ev){if(ev.pointerId===aimPointer){aimPointer=null;if(ignoreMouse&&game){game.trigger(false);ignoreMouse=false;}}}
  ['pointerup','pointercancel','lostpointercapture'].forEach(k=>canvas.addEventListener(k,endAim));
  $('fire').addEventListener('pointerdown',ev=>{if(!ready()||firePointer!==null)return;ev.preventDefault();activateAudio();firePointer=ev.pointerId;capture($('fire'),ev.pointerId);game.trigger(true);});
  function endFire(ev){if(firePointer===ev.pointerId){firePointer=null;if(game)game.trigger(false);}}
  ['pointerup','pointercancel','lostpointercapture'].forEach(k=>$('fire').addEventListener(k,endFire));
  const actions={left:()=>game.switchLane(-1),right:()=>game.switchLane(1),kit:()=>game.heal(),reload:()=>game.startReload()};
  Object.keys(actions).forEach(id=>$(id).onclick=()=>{if(ready()){activateAudio();actions[id]();}});
  function back(){if(dialog==='pause'||dialog==='guide'||dialog==='locked'){dismiss();return true;}if(dialog==='result'){home();return true;}if(ready()){pause();return true;}return false;}
  window.breakwaterBack=back;window.breakwaterPause=pause;
  window.addEventListener('keydown',ev=>{
    const key=ev.key.toLowerCase();if(key==='escape'||key==='p'){if(!ev.repeat&&back())ev.preventDefault();return;}
    if(!ready())return;
    if([' ','a','d','arrowleft','arrowright','r','h'].includes(key))ev.preventDefault();
    if(ev.repeat)return;
    if(key===' ')game.trigger(true);if(key==='a'||key==='arrowleft')actions.left();if(key==='d'||key==='arrowright')actions.right();
    if(key==='r')actions.reload();if(key==='h')actions.kit();
  });
  window.addEventListener('keyup',ev=>{if(ev.key===' '&&game&&!firePointer)game.trigger(false);});
  window.addEventListener('blur',pause);document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
  $('guideOpen').onclick=guide;$('sound').onclick=()=>{save.sound=!save.sound;persist();selectView();activateAudio();tone(450,620,.12);};
  $('pause').onclick=pause;$('deploy').onclick=()=>launch(selected);selectView();
  function frame(now){
    const dt=previous?Math.min(.05,(now-previous)/1000):0;previous=now;elapsed+=dt;
    if(ready()){
      game.tick(dt);
      for(const e of game.events){
        sound(e);
        if(e.type==='wave')notify('WAVE 0'+game.wave+' INBOUND',1.6);
        if(e.type==='clear')notify('WAVE CLEAR',1.5);
        if(e.type==='heal')notify('MEDKIT APPLIED',1.3);
      }
      game.events.length=0;updateHud();if(game.mode!=='playing')result();
    }
    window.BreakwaterRender.draw(game,elapsed,selected);requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
