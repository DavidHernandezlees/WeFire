'use strict';
const assert = require('node:assert/strict');
const http = require('node:http');
const D = require('../app/src/main/assets/game/ops-data');
const C = require('../app/src/main/assets/game/ops-core');
const rooms = require('./room_server');

function ticks(match, seconds) {
  for (let i = 0; i < Math.ceil(seconds * 20); i++) match.tick(.05);
}

function campaign(id = '1-1', difficulty = 'normal') {
  return new C.Match({stage:D.stages.findIndex(s => s.id === id), difficulty}, [D.profile()], () => .4);
}

function testCampaign() {
  assert.deepEqual(D.chapters.map((_, i) => D.stages.filter(s => s.map === i).length), [12,8,6,12,8]);
  const initial = D.profile();
  assert(D.available(initial, 0, 'normal'));
  assert(!D.available(initial, 0, 'hard'));
  initial.stars['4-1normal'] = 1;
  assert(D.available(initial, 0, 'hard'));
  const graph = new Map();
  for (const s of D.stages) for (const d of D.difficulties) {
    const v = s.variants[d], game = campaign(s.id, d);
    graph.set(v.rawId, v.previous);
    assert.equal(v.goals.length, 3);
    const enemies = game.waves.flat();
    enemies.forEach(k => assert.ok(D.enemies[k] || k === 'civilian', k));
    for (const [index, [key, count]] of v.goals.entries()) {
      const target = key.startsWith('head:') ? key.slice(5) : key;
      const group = game.deployment?.goalIds[index];
      if (group) assert(game.deployment.waves.flatMap(w => w.events).filter(e => e.group === group).length >= count);
      else if (D.enemies[target]) assert(enemies.filter(x => x === target).length >= count, s.id + ' ' + key);
      if (key === 'drums') assert(game.drums.length >= count);
      if (!game.deployment && (key === 'chain' || key === 'infectedChain')) assert(game.waves.some(w =>
        w.filter(k => key === 'chain' || k === 'infested').length >= count));
    }
    // Resolve every scheduled encounter through the same wave and objective state machine.
    for (let i = 0; i < 6000 && game.state === 'playing'; i++) {
      for (const e of game.targets(game.players[0])) game.damage(game.players[0], e, 5000, true);
      game.tick(.05);
    }
    assert.equal(game.state, 'won', s.id + ' ' + d);
    assert(game.result().stars >= 1);
  }
  assert.equal(graph.size, 184);
  for (let id of graph.keys()) {
    const seen = new Set();
    while (id) { assert(!seen.has(id)); seen.add(id); assert(graph.has(id)); id = graph.get(id); }
  }
  const normal = campaign('1-7'), hard = campaign('1-7','hard');
  assert.deepEqual(normal.variant.goals, [['clear',1],['kits',1],['health',50]]);
  assert.deepEqual(hard.variant.goals, [['clear',1],['chain',4],['health',60]]);
  normal.hurtPlayer(normal.players[0], 68);
  normal.input(0,'kit'); normal.end('won','test');
  assert.equal(normal.result().stars, 3);
  const reward = C.settle(initial,normal);
  assert(reward > 0);
  assert.equal(C.settle(initial,normal), 0);
  assert(D.sweep(initial,D.stages.indexOf(normal.mission),'normal'));
  assert(D.upgrade(initial,'gun',0));
  assert.equal(D.profile(JSON.parse(JSON.stringify(initial))).parts.rifle[0], 1);
  assert.equal(campaign('1-1').lanes.length,2);
  assert.equal(campaign('1-7').lanes.length,3);
  assert(campaign('4-4').turret);
  assert(!campaign('4-6').turret);
}

function testClientWaves() {
  const first = campaign();
  assert.deepEqual(first.waves.map(w => w.length), [2, 3, 3, 3]);
  ticks(first, 1.95);
  assert.equal(first.entities.length, 0);
  ticks(first, .1);
  assert.deepEqual(first.entities.map(e => e.unitId), [1010101]);
  ticks(first, 1);
  assert.deepEqual(first.entities.map(e => e.unitId), [1010101, 1010101]);
  const transport = campaign('1-4');
  assert.equal(transport.deployment.waves[0].delay, 3);
  assert(transport.deployment.waves[0].events.some(e => e.kind === 'truck' && e.unitId === -1010401));
  const grenadiers = campaign('1-3'), p = grenadiers.players[0];
  const troops = grenadiers.deployment.waves.flatMap(w => w.events);
  const variants = troops.filter(e => e.group === 1010303);
  assert.equal(new Set(variants.map(e => e.unitId)).size, 2);
  for (const [slot, e] of variants.entries()) {
    grenadiers.spawn({...e,slot});
    grenadiers.damage(p, grenadiers.entities.at(-1), 5000, true);
  }
  assert.equal(grenadiers.goalValues()['head:grenadier'], 2);
  const escort = campaign('3-1','hard');
  const hostage = escort.deployment.waves.flatMap(w => w.events).find(e => e.group === escort.deployment.protectedId);
  escort.spawn({...hostage,slot:0});
  assert.equal(escort.targets(escort.players[0]).length, 0);
  escort.damage(escort.players[0], escort.entities[0], 5000, false);
  assert.equal(escort.reason,'civilian lost');
}

function testCombat() {
  const g = campaign(), p = g.players[0];
  g.wait = 1e5;
  g.spawn({kind:'grunt',slot:0});
  const target = g.entities[0], pos = C.bounds(p,target);
  g.input(0,'aim',pos.x,pos.head);
  g.input(0,'fire',true); ticks(g,.05);
  assert(p.stats.hits > 0 && p.ammo[0] === D.weapon.rifle.mag-1);
  assert(!p.duck);
  g.input(0,'fire',false); g.input(0,'reload'); ticks(g,1.6);
  assert(p.duck && p.ammo[0] === D.weapon.rifle.mag);
  g.input(0,'swap'); assert.equal(p.slot,1);
  g.input(0,'lane',-1); ticks(g,.5); assert.equal(p.lane,0);
  g.input(0,'grenade'); assert.equal(p.stats.grenades,1);
  g.input(0,'support'); assert.equal(g.goalValues().noDrone,0);
  g.input(0,'focus'); g.input(0,'focus'); assert.equal(p.stats.focus,1);
  const hostage = campaign('3-1');
  hostage.civilian.hp=0; hostage.tick(.05); assert.equal(hostage.reason,'civilian lost');
  const late = campaign();
  late.t=late.variant.conditions.find(([k])=>k==='timeout')[1]; late.tick(.05);
  assert.equal(late.reason,'time expired');
  const bank = new C.Match({mode:'challenge'});
  ticks(bank,2); bank.extract(); assert.equal(bank.state,'bank');
  const raid = new C.Match({mode:'coop'}, [D.profile(),D.profile()]);
  raid.hurtPlayer(raid.players[1],1000); raid.input(0,'revive'); assert(raid.players[1].hp>0);
  raid.players[1].life=0; raid.hurtPlayer(raid.players[1],1000); raid.hurtPlayer(raid.players[0],1000);
  raid.tick(.05); assert.equal(raid.state,'lost');
  const arena = new C.Match({mode:'duel',teamSize:5,free:true});
  assert.equal(arena.players.length,10); assert.equal(arena.targetScore,30);
  assert.equal(arena.arena.duration,600);
  arena.input(0,'walk',1,1); ticks(arena,.4); assert(arena.players[0].z>0);
  arena.teamScore[0]=29; arena.damage(arena.players[0],arena.players[1],1000,false);
  assert(arena.result(0).won && !arena.result(1).won);
  const cover=new C.Match({mode:'duel',teamSize:4,arenaId:21});
  assert.equal(cover.arena.duration,900);
  cover.damage(cover.players[0],cover.players[1],1000,false);
  assert.equal(cover.players[1].respawn,3);
  ticks(cover,3.05);
  assert(cover.players[1].life>1.8);
  cover.t=899.99; cover.tick(.05); assert.equal(cover.reason,'time limit');
}

async function testRooms() {
  const server = http.createServer(rooms.serve);
  await new Promise((resolve,reject) => {server.on('error',reject);server.listen(0,'127.0.0.1',resolve);});
  try {
    const base = 'http://127.0.0.1:'+server.address().port;
    const post = async data => {
      const r = await fetch(base+'/api/room',{method:'POST',body:JSON.stringify(data)});
      return [r.status,await r.json()];
    };
    assert.match(await fetch(base).then(r=>r.text()), /operations.css/);
    const [,host] = await post({op:'create',mode:'duel',free:true,teamSize:2});
    const cmd = (user,op,extra={}) => post({op,code:host.code,id:user.id,token:user.token,...extra});
    assert.equal((await cmd(host,'start'))[0],409);
    const [,guest] = await post({op:'join',code:host.code});
    assert.equal((await cmd(guest,'start'))[0],403);
    const [status,start] = await cmd(host,'start'); assert.equal(status,200);
    assert.equal(start.game.players.length,4);
    await cmd(guest,'poll',{seq:1,inputs:[['walk',1,1],['grenade']]});
    await cmd(guest,'poll',{seq:1,inputs:[['grenade']]});
    rooms.advance(.1);
    const [,h] = await cmd(host,'poll'), [,v] = await cmd(guest,'poll');
    assert.deepEqual(h.game,v.game);
    assert.equal(h.game.players[1].stats.grenades,1); assert(h.game.players[1].z < 15);
    assert.equal(h.game.players[1].profile.stars,undefined);
    const match = rooms.rooms.get(host.code).match;
    match.teamScore=[10,4]; match.end('time','score limit');
    assert((await cmd(host,'poll'))[1].result.won);
    assert(!(await cmd(guest,'poll'))[1].result.won);
    await cmd(guest,'leave'); assert(match.players[1].bot);
  } finally {
    server.closeAllConnections();
    await new Promise(resolve=>server.close(resolve));
  }
}
function testRoomState() {
  const host = rooms.handle({op:'create',mode:'duel',teamSize:4,arenaId:21});
  const guest = rooms.handle({op:'join',code:host.code});
  const call = (user,op,extra={}) => rooms.handle({op,code:host.code,id:user.id,token:user.token,...extra});
  assert.equal(call(host,'start').game.arena.duration,900);
  call(guest,'poll',{seq:1,inputs:[['grenade']]});
  call(guest,'poll',{seq:1,inputs:[['grenade']]});
  rooms.advance(.1);
  const a=call(host,'poll'), b=call(guest,'poll');
  assert.deepEqual(a.game,b.game);
  assert.equal(b.game.players[guest.id].stats.grenades,1);
  assert.equal(b.game.config.arenaId,21);
  rooms.rooms.delete(host.code);
}
(async () => {
  testCampaign(); testClientWaves(); testCombat(); testRoomState();
  console.log('PASS: 184 campaign variants, wave timing, objective IDs, progression, combat, squad revival, arena rules and two room sessions.');
  if(process.argv.includes('--offline'))return;
  await testRooms();
  console.log('PASS: 184 campaign variants, progression, combat, squad revival, arena, two-client HTTP room.');
})().catch(e=>{console.error(e);process.exitCode=1;});
