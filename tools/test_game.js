'use strict';
// Run with Node.js. No packages or network access are required.
const assert = require('node:assert/strict');
const {Game,missions,cleanSave,unlocked,position} =
  require('../app/src/main/assets/game/engine.js');
const step=(g,n)=>{for(let i=0;i<n;i++)g.tick(1/60);};
function test(name,fn){fn();console.log('PASS '+name);}
test('new and malformed saves',()=>{
  const s=cleanSave({best:[12,'bad',-1],sound:false});
  assert.deepEqual(s,{best:[3,0,0],sound:false});assert.equal(unlocked(s,1),true);
  assert.equal(unlocked(s,2),false);assert.equal(unlocked(cleanSave(),1),false);
});
test('cover limits, reload and medkit',()=>{
  const g=new Game(0,()=>.5);
  g.switchLane(-1);g.switchLane(-1);assert.equal(g.lane,0);step(g,30);
  g.switchLane(-1);assert.equal(g.move,0);g.trigger(true);step(g,6);g.trigger(false);
  assert.equal(g.ammo,17);assert.equal(g.exposed,false);g.startReload();g.trigger(true);
  step(g,60);assert.equal(g.shots,1);g.trigger(false);step(g,30);assert.equal(g.ammo,18);
  g.heal();assert.equal(g.kits,1);g.hp=43;g.heal();assert.equal(g.hp,83);g.heal();assert.equal(g.hp,83);
});
test('normal attacks, marked cover and defeat',()=>{
  const g=new Game(1,()=>.5);const e={kind:'scout',target:1,baseX:200,baseY:200,seed:0,born:0,entry:0};
  g.strike(e);assert.equal(g.hp,100);g.trigger(true);e.target=1;g.strike(e);assert.equal(g.hp,93);
  g.trigger(false);e.kind='jammer';e.target=1;g.strike(e);assert.equal(g.hp,78);
  e.target=1;g.switchLane(1);g.strike(e);assert.equal(g.hp,78);
  const idle=new Game(1,()=>.5);step(idle,60*130);assert.equal(idle.mode,'lost');assert.equal(idle.stars,0);
});
test('campaign clears, accuracy stars and automatic reload',()=>{
  const s=cleanSave();
  missions.forEach((m,index)=>{
    assert.ok(unlocked(s,index));const g=new Game(index,()=>.35);let reloads=0;
    for(let i=0;i<60*180 && g.mode==='playing';i++){
      const target=g.enemies[0];
      if(target){const p=position(target,g.t,g.camera);g.setAim(p.x,p.y);}
      g.trigger(!!target);g.tick(1/60);
      reloads+=g.events.filter(e=>e.type==='reload').length;g.events.length=0;
    }
    assert.equal(g.kills,m.waves.flat().length);assert.equal(g.mode,'won');
    assert.equal(g.stars,3);assert.ok(reloads>=1);s.best[index]=g.stars;
    const finalTime=g.t;g.tick(.05);assert.equal(g.t,finalTime);
    g.hits=0;g.hp=10;assert.equal(g.stars,1);
  });
});
