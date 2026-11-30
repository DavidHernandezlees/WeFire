(function(root){
'use strict';
const {project,heightOf,bounds}=OpsCore;
const canvas=document.getElementById('arena'),c=canvas.getContext('2d',{alpha:false});
const palettes=[
 ['#92b8bf','#f2d1a6','#9c856d','#baa185','#725e50','#d38e5c'],
 ['#839ba8','#d6c3a2','#756d65','#a39587','#5b6264','#ba7555'],
 ['#293c48','#738285','#536268','#6d7976','#324b53','#bf9462'],
 ['#617f91','#abbbc0','#637774','#788b85','#485b5d','#a99775'],
 ['#91afbd','#e5e5d8','#a6b5b5','#cad3cc','#667d85','#c88765']
];
function poly(points,color){if(points.some(q=>q.depth!==undefined&&q.depth<.35))return;c.beginPath();points.forEach((p,i)=>i?c.lineTo(p.x,p.y):c.moveTo(p.x,p.y));c.closePath();c.fillStyle=color;c.fill();}
function line(x,y,x2,y2,color,w=1){c.beginPath();c.moveTo(x,y);c.lineTo(x2,y2);c.strokeStyle=color;c.lineWidth=w;c.stroke();}
function rect(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h);}
function ellipse(x,y,w,h,color){c.beginPath();c.ellipse(x,y,Math.max(.1,w),Math.max(.1,h),0,0,Math.PI*2);c.fillStyle=color;c.fill();}
function label(s,x,y,color='#fcf0d7',size=10){c.fillStyle=color;c.font='bold '+size+'px Arial';c.textAlign='center';c.fillText(s,x,y);}
function paintArena(g,id){
 const p=g.players[id]||g.players[0],pal=palettes[g.map],items=[],sgn=p.team?-1:1;
 const proj=(x,y,z)=>project(p,x,y,z);const add=(z,fn)=>items.push([z*sgn,fn]);
 function box(x,y,z,w,h,d,col,detail){
  const near=z-sgn*d/2,far=z+sgn*d/2;const a=proj(x-w/2,y+h,near),b=proj(x+w/2,y+h,near),aa=proj(x-w/2,y+h,far),bb=proj(x+w/2,y+h,far);
  if(a.depth<.4||Math.max(a.x,b.x,aa.x,bb.x)<-20||Math.min(a.x,b.x,aa.x,bb.x)>1020)return;
  poly([aa,bb,b,a],col[0]);const side=x>p.x?-1:1;
  poly([proj(x+side*w/2,y,far),proj(x+side*w/2,y,near),proj(x+side*w/2,y+h,near),proj(x+side*w/2,y+h,far)],col[2]);
  const lo=proj(x-w/2,y,near),hi=proj(x+w/2,y,near);poly([a,b,hi,lo],col[1]);
  if(detail){const x0=Math.min(a.x,b.x),ww=Math.abs(a.x-b.x),hh=lo.y-a.y;
   if(detail==='wall'&&ww>12){for(let u=.13;u<.93;u+=.27)for(let v=.16;v<.76;v+=.36){rect(x0+ww*u,a.y+hh*v,ww*.14,hh*.2,'#344a50');rect(x0+ww*u,a.y+hh*v,ww*.14,Math.max(1,hh*.027),pal[5]);}}
   else if(detail==='cover'){rect(x0+ww*.12,a.y+hh*.15,ww*.25,Math.max(1,hh*.12),'#d9a26c');line(x0,a.y+hh*.63,x0+ww,a.y+hh*.63,'#485752',1);}
  }
 }
 const sky=c.createLinearGradient(0,0,0,280);sky.addColorStop(0,pal[0]);sky.addColorStop(1,pal[1]);c.fillStyle=sky;c.fillRect(0,0,1000,562);
 ellipse(786-p.x*2,94,27,27,'#f8dab0');
 for(let layer=0;layer<2;layer++){const ridge=[];for(let j=-1;j<=26;j++)ridge.push({x:j*42-p.x*2,y:161+layer*20+Math.sin(j*.58+g.map+layer)*24+Math.cos(j*1.63)*13});ridge.push({x:1100,y:238},{x:-100,y:238});poly(ridge,layer?'#758986':'#98a9a0');}
 const floor=c.createLinearGradient(0,195,0,562);floor.addColorStop(0,pal[3]);floor.addColorStop(1,pal[2]);c.fillStyle=floor;c.fillRect(0,202,1000,360);
 for(let j=-20;j<22;j+=3){const a=proj(j,0,p.z-2*sgn),b=proj(j,0,p.z+40*sgn);line(a.x,a.y,b.x,b.y,'rgba(41,54,54,.18)',1);}
 for(let j=-3;j<=31;j+=3){const a=proj(-18,0,j),b=proj(18,0,j);if(a.depth>1)line(a.x,a.y,b.x,b.y,'rgba(50,58,52,.20)',1);}
 const steel=[pal[3],pal[4],'#445456'];
 for(let side of [-1,1])for(let j=-1;j<9;j++){
  const x=side*(10.9+(j%3)*.6),z=j*5.3,h=3.2+Math.abs(Math.sin(j*5+g.map+side))*4.2;
  add(z,()=>{box(x,0,z,3.5,h,4.3,[pal[3],pal[2],pal[4]],'wall');box(x,h,z,3.8,.23,4.6,steel);
   if(j%3===0)box(x,h+.1,z,.19,2.1,.18,steel);});
 }
 for(let z of [-5,28])for(let x of [-7,0,7])add(z,()=>box(x,0,z,5.8,2.8+(x===0?2:0),2.6,steel,'wall'));
 for(let z of [3,9,16,23])add(z,()=>{box(-8.8,0,z,.16,5,.16,steel);box(-7.9,4.9,z,1.9,.12,.15,steel);});
 if(g.map===2){for(let z of [-2,4,10,16,22,28])add(z,()=>{box(0,6.8,z,21,.36,.4,steel);box(0,6.55,z,3.5,.13,.28,['#ffe2a1','#ffcf81','#e9a85e']);});}
 function drawActor(e,allied=false,own=false){
  const b=proj(e.x,e.y||0,e.z);if(b.depth<.6||b.x<-130||b.x>1130)return;
  const vehicle=['heli','truck','drone','canister','bomb','drum'].includes(e.kind),h=heightOf(e)*b.s;
  const shadow=proj(e.x,0,e.z);ellipse(shadow.x,shadow.y,Math.abs(b.s)*(vehicle?1.4:.55),Math.max(1,b.s*.12),'rgba(32,39,40,.22)');
  c.save();c.translate(b.x,b.y);c.scale(b.s,b.s);
  if(e.kind==='drum'||e.kind==='canister'||e.kind==='bomb'){
   const color=e.kind==='bomb'?'#292f36':e.kind==='canister'?'#78974f':'#bb643c';rect(-.41,-1.05,.82,1.05,color);ellipse(0,-1.05,.41,.1,'#cadaaa');rect(-.41,-.68,.82,.12,'#e0b787');rect(-.41,-.2,.82,.08,'#395153');
   if(e.kind==='bomb')ellipse(.08,-.42,.12,.12,Math.sin(g.t*9)>0?'#ff6c54':'#f1d5b2');
  }else if(['truck','armor','tank'].includes(e.kind)){
   rect(-1.8,-1.48,2.4,1.1,'#586b59');rect(.54,-1.31,1.04,1,'#977956');rect(.7,-1.15,.7,.39,'#2e4855');
   for(const x of [-1.24,.99]){ellipse(x,-.25,.37,.37,'#293b40');ellipse(x,-.25,.18,.18,'#849192');}rect(-1.85,-.53,3.55,.2,'#3a4741');
  }else if(e.kind==='heli'||e.kind==='drone'){
   const small=e.kind==='drone'?.62:1;c.scale(small,small);ellipse(0,-.73,1.4,.51,'#405956');ellipse(.59,-.87,.65,.37,'#8cafb2');rect(-2.5,-.88,1.65,.19,'#4a605d');rect(-2.4,-1.2,.17,.49,'#976f4d');rect(-.1,-1.5,.2,.44,'#394841');
   line(-2.6*Math.cos(g.t*18),-1.52,2.6*Math.cos(g.t*18),-1.52,'#233735',.07);line(-.8,-.12,.92,-.12,'#364746',.09);
  }else{
   const crouch=!!e.duck, armor=e.kind==='civilian'?'#d8b760':allied?'#486c76':e.kind==='medic'?'#849d82':e.kind==='infested'?'#7d996b':e.kind==='boss'?'#793f42':'#8a6657';
   const scale=e.kind==='boss'?1.25:1;c.scale(scale,scale);const top=crouch?1.28:2.05;
   const moving=e.move>0||e.kind==='runner'||e.kind==='infested',swing=moving?Math.sin(g.t*7+(e.id||0))*.15:0;
   const pts=(v)=>v.map(([x,y])=>({x,y}));
   const knee=crouch?.28:.48;
   for(const side of [-1,1]){line(side*.18,-top*.45,side*.32+swing,-knee,'#374851',.21);line(side*.32+swing,-knee,side*.33-swing,-.1,'#344048',.18);rect(side*.33-swing-.12,-.14,.35,.13,'#263a40');}
   poly(pts([[-.4,-top*.76],[-.26,-top*.88],[.24,-top*.87],[.41,-top*.71],[.29,-top*.43],[-.27,-top*.43]]),armor);
   rect(-.19,-top*.76,.43,.17,allied?'#94b9b3':'#c6ac8d');rect(-.3,-top*.5,.58,.07,'#33454a');
   ellipse(0,-top*.91,.23,.24,'#a88d76');ellipse(-.02,-top*.964,.26,.13,allied?'#546f74':'#4f5150');rect(-.17,-top*.925,.38,.09,'#2e4047');
   if(e.kind!=='civilian'){line(-.33,-top*.74,-.43,-top*.59,armor,.18);line(.3,-top*.73,.54,-top*.65,armor,.18);rect(.1,-top*.714,.71,.115,'#33434a');rect(.69,-top*.715,.23,.055,'#9aaca2');}
   if(e.kind==='shield'){rect(-.54,-1.48,.48,1.12,'#465a5d');rect(-.49,-1.35,.38,.12,'#b7c5b7');}
   if(e.kind==='medic'){rect(-.32,-top*.76,.18,.06,'#d5ebd1');rect(-.26,-top*.82,.06,.18,'#d5ebd1');}
  }
  c.restore();
  if(!own&&e.hp>0&&e.kind!=='drum'){
   const col=allied?'#a1e9d6':e.kind==='civilian'?'#f6da82':'#ff9b73',y=b.y-h-8;
   rect(b.x-16,y,32,3,'#263a40');rect(b.x-16,y,32*Math.min(1,e.hp/(e.maxHp||100)),3,col);
   if(e.kind==='boss'||e.kind==='bomb'||e.kind==='civilian'||e.kind==='heli'||allied)label(allied?'SQUAD':e.kind.toUpperCase(),b.x,y-3,col,9);
   if(e.target===p.id)line(b.x,y-1,b.x+7,y-10,'#ffd097',2);
  }
 }
 const teamSides=g.config.mode==='duel'?[0,1]:[0];
 if(!g.config.free)for(const team of teamSides)for(let i=0;i<g.lanes.length;i++){
  const z=team?13.7:1.3,x=g.lanes[i],hp=g.cover[team][i];add(z,()=>box(x,0,z,2.55,hp>0?1.16:.22,.48,[pal[3],'#687774','#465852'],'cover'));
 }
 for(const e of g.entities.concat(g.drums)){if(e.hp>0)add(e.z,()=>drawActor(e));}
 if(g.civilian)add(g.civilian.z,()=>drawActor(g.civilian));
 for(const a of g.players)if(a.hp>0)add(a.z,()=>drawActor(a,a.team===p.team,a.id===p.id));
 if(!g.duel&&g.config.mode!=='duel'){const ally={kind:'operator',x:p.x+sgn*2.3,z:p.z+sgn*1.9,hp:100,maxHp:100,duck:true};add(ally.z,()=>drawActor(ally,true));}
 items.sort((a,b)=>b[0]-a[0]);for(const item of items)item[1]();
 for(const f of g.fx){const q=proj(f.x,f.y,f.z);if(q.depth<=0)continue;const age=f.end-g.t;
  if(f.type==='blast'||f.type==='burst'){c.globalAlpha=Math.min(1,age*4);ellipse(q.x,q.y,Math.max(2,(.59-age)*q.s*2.1),Math.max(2,(.59-age)*q.s*1.25),'#ffaf59');c.globalAlpha=1;}
  else if(f.type==='hit'||f.type==='ally')line(q.x,q.y,proj(p.x,1.4,p.z).x,400,f.type==='ally'?'#9ae4cb':'#ffdf96',1.3);
 }
 if(p.hp>0){const x=p.aimX,y=p.aimY;c.strokeStyle='#fff2b7';c.lineWidth=1.6;c.beginPath();c.arc(x,y,9,0,6.29);c.stroke();for(const [dx,dy] of [[0,1],[0,-1],[1,0],[-1,0]])line(x+dx*6,y+dy*6,x+dx*14,y+dy*14,'#fff2b7',1.6);}
 if(g.map===3){for(let i=0;i<39;i++){const x=(i*189+1100-g.t*100%1100)%1100,y=(i*71+g.t*170)%562;line(x,y,x-4,y+10,'rgba(208,233,239,.32)');}}
}
function draw(g,id){const b=canvas.getBoundingClientRect(),ratio=Math.min(devicePixelRatio||1,1.5);
 const w=Math.max(1,Math.round(b.width*ratio)),h=Math.max(1,Math.round(b.height*ratio));if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}c.setTransform(w/1000,0,0,h/562,0,0);paintArena(g,id);}
root.OpsRender={draw};
})(window);
