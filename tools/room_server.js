'use strict';
const http=require('node:http'),crypto=require('node:crypto'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const assets=path.join(__dirname,'../app/src/main/assets/game'),D=require(path.join(assets,'ops-data')),C=require(path.join(assets,'ops-core'));
const rooms=new Map(),ttl=15*60_000;
function error(status,message){const e=new Error(message);e.status=status;throw e;}
function snapshot(room,id){
 const response={code:room.code,id,host:id===0,count:room.members.filter(Boolean).length,capacity:room.capacity,config:room.config};
 const m=room.match;if(!m)return response;
 response.game={config:m.config,map:m.map,t:m.t,wave:m.wave,waveCount:m.waveCount,state:m.state,reason:m.reason,teamScore:m.teamScore,
  targetScore:m.targetScore,arena:m.arena,score:m.score,lanes:m.lanes,players:m.players.map(p=>({...p,profile:{pair:p.profile.pair}})),entities:m.entities,drums:m.drums,fx:m.fx,civilian:m.civilian,cover:m.cover};
 if(m.state!=='playing')response.result=m.result(id);
 return response;
}
function issueMember(room,id){const member={token:crypto.randomBytes(24).toString('hex'),last:Date.now(),seq:0};room.members[id]=member;return {...snapshot(room,id),token:member.token};}
function handle(body){
 const action=body.op;const now=Date.now();
 if(action==='create'){
  if(rooms.size>=128)error(503,'Room limit reached');
  let code;do{code=crypto.randomInt(100000,1000000).toString();}while(rooms.has(code));
  const mode=body.mode==='duel'?'duel':'coop',teamSize=[1,2,4,5].includes(body.teamSize)?body.teamSize:1;
  const r={code,members:[],match:null,updated:now,capacity:mode==='coop'?4:teamSize*2,config:{mode,teamSize,free:mode==='duel'&&!!body.free,stage:D.integer(body.stage,0,D.stages.length-1)}};
  if(mode==='duel')r.config.arenaId=D.arenaRules(r.config.free,teamSize,body.arenaId).id;
  rooms.set(code,r);return issueMember(r,0);
 }
 const r=rooms.get(String(body.code));if(!r)error(404,'Room closed or code incorrect');
 if(action==='join'){if(r.match)error(409,'Match already started');let id=0;while(r.members[id])id++;
  if(id>=r.capacity)error(409,'Room full');r.updated=now;return issueMember(r,id);}
 const id=Number(body.id),member=r.members[id];
 if(!Number.isInteger(id)||!member||member.token!==body.token)error(403,'Room session expired');
 member.last=now;r.updated=now;
 if(action==='leave'){if(!r.match&&id===0)rooms.delete(r.code);else{r.members[id]=null;if(r.match){r.match.players[id].bot=true;r.match.players[id].held=false;}}return {left:true};}
 if(action==='start'){
  if(id!==0)error(403,'Only the host can start');if(r.match)return snapshot(r,id);
  if(r.members.filter(Boolean).length<2)error(409,'A second player must join first');
  r.match=new C.Match(r.config,Array.from({length:r.config.mode==='coop'?r.members.length:r.capacity},(_,i)=>r.members[i]?D.profile():null));
 }
 if(action==='poll'&&r.match&&Number.isInteger(body.seq)&&body.seq>member.seq){
  member.seq=body.seq;const inputs=Array.isArray(body.inputs)?body.inputs.slice(0,32):[];
  for(const item of inputs)if(Array.isArray(item)&&['aim','fire','walk','lane','swap','reload','kit','grenade','rocket','revive','focus','support'].includes(item[0]))r.match.input(id,item[0],item[1],item[2]);
 }
 if(!['start','poll'].includes(action))error(400,'Unknown room action');
 return snapshot(r,id);
}
function advance(dt,now=Date.now()){
 for(const [code,r] of rooms){
  if(now-r.updated>ttl){rooms.delete(code);continue;}
  if(!r.match)continue;
  r.members.forEach((member,id)=>{if(!member)return;const idle=now-member.last;
   if(idle>1200){r.match.input(id,'fire',false);r.match.input(id,'walk',0,0);}
   r.match.players[id].bot=idle>12000;
  });r.match.tick(dt);r.match.events.length=0;
 }
}
function serve(req,res){
 const reply=(n,body,type='application/json')=>{res.writeHead(n,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(body);};
 if(req.url==='/api/room'&&req.method==='POST'){
  if(req.headers.origin){try{if(new URL(req.headers.origin).host!==req.headers.host)return reply(403,'{}');}catch{return reply(403,'{}');}}
  let data='',length=0;req.on('data',chunk=>{length+=chunk.length;if(length<=8192)data+=chunk;});
  req.on('end',()=>{if(length>8192)return reply(413,'{}');
   try{const b=JSON.parse(data);if(!b||typeof b!=='object')return reply(400,'{}');reply(200,JSON.stringify(handle(b)));}
   catch(e){reply(e.status||400,JSON.stringify({error:e.status?e.message:'Invalid request'}));}
  });return;
 }
 const name=(req.url||'/').split('?')[0].slice(1)||'operations.html';
 if(req.method!=='GET'||!/^([a-zA-Z0-9_-]+)\.(html|js|jpg|css)$/.test(name))return reply(404,'{}');
 const file=path.join(assets,name),ext=path.extname(name),mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.jpg':'image/jpeg','.css':'text/css; charset=utf-8'};
 fs.readFile(file,(err,data)=>err?reply(404,'{}'):reply(200,data,mime[ext]));
}
if(require.main===module){
 const port=Number(process.env.BREAKWATER_PORT||8787),server=http.createServer(serve);let prior=Date.now();
 const clock=setInterval(()=>{const now=Date.now();advance(Math.min(.1,(now-prior)/1000),now);prior=now;},50);
 server.on('close',()=>clearInterval(clock));server.on('error',e=>{console.error(e.message);clearInterval(clock);process.exitCode=1;});
 server.listen(port,'0.0.0.0',()=>{console.log('Breakwater private room server');for(const entries of Object.values(os.networkInterfaces()))for(const a of entries||[])if(a.family==='IPv4'&&!a.internal)console.log('Join from the same Wi-Fi: http://'+a.address+':'+port);});
}
module.exports={handle,advance,serve,rooms};
