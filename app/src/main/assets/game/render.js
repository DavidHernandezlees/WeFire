(function(){
  'use strict';
  const {types,position,coverX}=window.Breakwater;
  const canvas=document.getElementById('world'), c=canvas.getContext('2d',{alpha:false});
  const bg=new Image();bg.src='harbor.jpg';
  const W=1000,H=562,tau=Math.PI*2;
  function poly(points,color,stroke){
    c.beginPath();c.moveTo(points[0][0],points[0][1]);
    for(let i=1;i<points.length;i++)c.lineTo(points[i][0],points[i][1]);
    c.closePath();c.fillStyle=color;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=1;c.stroke();}
  }
  function line(x,y,xx,yy,color,width=1){c.beginPath();c.moveTo(x,y);c.lineTo(xx,yy);c.strokeStyle=color;c.lineWidth=width;c.stroke();}
  function ellipse(x,y,rx,ry,color){c.beginPath();c.ellipse(x,y,rx,ry,0,0,tau);c.fillStyle=color;c.fill();}
  function rect(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h);}
  function ring(x,y,r,color,lw,from=0,to=tau){c.beginPath();c.arc(x,y,r,from,to);c.strokeStyle=color;c.lineWidth=lw;c.stroke();}
  function txt(str,x,y,size,color,align='center'){c.font='bold '+size+'px monospace';c.textAlign=align;c.fillStyle=color;c.fillText(str,x,y);}
  function fallback(){
    const g=c.createLinearGradient(0,0,0,H);g.addColorStop(0,'#82afb8');g.addColorStop(.5,'#eacdb0');g.addColorStop(.53,'#638e91');g.addColorStop(1,'#253d46');c.fillStyle=g;c.fillRect(0,0,W,H);
    ellipse(740,100,42,42,'#ffe3a4');poly([[0,235],[75,189],[130,218],[260,117],[324,189],[386,148],[490,233],[537,201],[608,233],[749,131],[805,172],[865,150],[1000,224],[1000,271],[0,271]],'#738e93');
    poly([[0,300],[300,270],[560,278],[1000,259],[1000,H],[0,H]],'#56686b');
    for(let i=0;i<6;i++)line(490,270,i*320-360,H,'#859192',2);
    for(let i=0;i<3;i++){const x=740+i*90;line(x,260,x,120-i*14,'#7d5d4d',8);line(x,120-i*14,x-83,88-i*14,'#bf7651',9);line(x-78,90-i*14,x-78,160,'#3a5054',1);}
  }
  function scenery(camera,t,tint,menu){
    if(bg.complete&&bg.naturalWidth){
      const ar=bg.naturalWidth/bg.naturalHeight, scale=Math.max(W/bg.naturalWidth,H/bg.naturalHeight)*1.055;
      const w=bg.naturalWidth*scale,h=w/ar;c.drawImage(bg,(W-w)/2-camera*20,(H-h)/2,w,h);
    }else fallback();
    if(tint==='rain'){rect(0,0,W,H,'rgba(43,75,89,.34)');for(let i=0;i<63;i++){const x=((i*137-t*90)%1070+1070)%1070-20,y=(i*51+t*213)%620-28;line(x,y,x-4,y+12,'rgba(209,236,238,.32)',1);}}
    if(tint==='dusk'){rect(0,0,W,H,'rgba(81,51,83,.31)');const gl=c.createLinearGradient(0,0,0,H);gl.addColorStop(0,'rgba(51,34,81,.35)');gl.addColorStop(.62,'rgba(247,106,84,.07)');gl.addColorStop(1,'rgba(22,30,58,.34)');c.fillStyle=gl;c.fillRect(0,0,W,H);}
    if(menu)return;
    const grad=c.createLinearGradient(0,350,0,H);grad.addColorStop(0,'rgba(11,30,35,0)');grad.addColorStop(1,'rgba(10,23,27,.55)');c.fillStyle=grad;c.fillRect(0,350,W,H-350);
  }
  function rotor(x,y,r,t,mirror){
    c.save();c.translate(x,y);c.scale(mirror,1);
    poly([[-r-5,-1],[-r+1,-8],[r-3,-10],[r+5,-5],[r+4,3],[r-2,8],[-r,7]],'#223337','#17252b');
    ellipse(0,-3,r+2,7,'#a7b3a8');ellipse(0,-3,r-2,5,'#2a3d42');
    for(let i=0;i<3;i++){const a=t*15+i*tau/3;line(0,-3,Math.cos(a)*(r-3),-3+Math.sin(a)*3,'#9ea99a',1.5);}ellipse(0,-3,3,2,'#e1d0a1');
    rect(-r+1,2,r*.75,3,'#df8456');c.restore();
  }
  function drone(kind,x,y,scale,t,hit,tilt=0){
    const heavy=kind==='carrier', jam=kind==='jammer', strike=kind==='striker';
    const wing=heavy?51:jam?38:strike?34:29;
    const plate=heavy?'#b05942':jam?'#79749a':strike?'#cb7951':'#cb9b68', light=heavy?'#f19b65':jam?'#c0b3c8':strike?'#f2ad77':'#e7c49c';
    c.save();c.translate(x,y);c.scale(scale,scale);c.rotate(tilt);
    if(heavy){
      poly([[-44,-3],[-60,-23],[-54,-28],[-28,-17],[28,-17],[54,-28],[60,-23],[43,0]],'#394449','#1c2b30');
      rotor(-43,-22,15,t,1);rotor(43,-22,15,t+.3,-1);
    }
    for(const side of [-1,1]){
      c.save();c.scale(side,1);
      poly([[8,-5],[wing-4,-13],[wing+7,-6],[wing+2,3],[13,10],[6,5]],'#35474a','#1d2e31');
      poly([[10,-6],[wing-3,-12],[wing+4,-8],[17,2]],plate);
      line(14,-5,wing-2,-10,light,1.3);
      if(jam){line(wing-8,-9,wing+2,-26,'#313f46',2);ellipse(wing+2,-26,1.5,1.5,'#f3aeb5');}
      rotor(wing,-5,heavy?17:11,t,1);
      poly([[13,5],[21,3],[19,15],[13,18],[10,13]],'#28373e');
      rect(14,13,4,3,'#f9a065');c.restore();
    }
    poly([[-19,-5],[-12,-14],[6,-17],[18,-9],[20,3],[12,13],[0,18],[-15,10]],'#293b40','#192c31');
    poly([[-19,-5],[-10,-13],[6,-15],[17,-8],[10,-2],[-9,2]],hit?'#ffeed6':light);
    poly([[-10,2],[10,-2],[17,-8],[20,1],[13,7],[-9,10],[-17,6]],hit?'#fff3d0':plate);
    poly([[-12,7],[1,3],[14,2],[12,9],[0,13],[-12,12]],'#152c33');line(-7,8,8,5,'#ff6947',2.6);
    ellipse(3,6,2,2,'#ffe2a9');line(-9,-10,5,-12,'#f9e2b6',1);line(-4,-8,9,-10,'#736e60',1);
    if(heavy||strike){poly([[-5,12],[6,10],[9,18],[6,24],[-3,25],[-7,20]],'#35474b');ellipse(1,21,4,2.8,'#181f25');ellipse(1,20,2,1,'#f2a26b');}
    c.restore();
  }
  function barrier(x,y,marked,selected,index){
    c.save();c.translate(x,y);const top=marked?'#bf684f':selected?'#94a99f':'#82918b';
    poly([[-115,3],[-102,-9],[93,-9],[113,2],[106,43],[91,52],[-109,44]],'#3b5154','#273d40');
    poly([[-115,3],[-102,-9],[93,-9],[113,2],[96,7],[-106,9]],top);
    poly([[-100,13],[92,10],[84,32],[65,40],[-90,35]],'#526b69');
    for(let i=0;i<4;i++)poly([[44+i*9,13],[49+i*9,13],[40+i*9,26],[35+i*9,26]],marked?'#ffa869':'#cab080');
    rect(-84,17,34,3,'#a6b2a5');txt('N / 0'+(index+1),-81,30,6,'#cad0ba','left');
    for(const j of [-100,98]){ellipse(j,14,2,2,'#172f33');line(j-3,36,j+3,36,'#9baca0',1);}
    c.restore();
  }
  function operator(x,y,exposed,t,flash,aim){
    c.save();c.translate(x,y);c.scale(.95,.95);const bob=Math.sin(t*2.6)*1.3;c.translate(0,bob);
    // Back of a weather-sealed relay operator. Layer the tool and shoulder armor over the coat.
    poly([[-38,80],[-33,40],[-46,23],[-43,7],[-28,-7],[-3,-13],[16,-7],[30,9],[40,41],[30,85]],'#243a40','#13292e');
    poly([[-39,7],[-25,-5],[-8,-9],[9,3],[8,20],[-5,33],[-29,27],[-43,17]],'#ca7752');
    poly([[-41,14],[-28,6],[-13,6],[-11,14],[-28,21],[-41,21]],'#efaa77');
    poly([[-35,28],[-11,31],[7,23],[14,31],[4,66],[-33,63]],'#40575a');
    poly([[-28,27],[-21,31],[-25,61],[-34,62]],'#7b8476');line(-22,44,1,47,'#9a9d84',3);
    poly([[1,-9],[0,-18],[14,-20],[19,-10],[12,0]],'#26373b');
    poly([[-18,-18],[-19,-34],[-10,-45],[5,-48],[18,-40],[23,-26],[15,-12],[0,-7]],'#263b41','#132a2f');
    poly([[-19,-32],[-11,-43],[4,-46],[16,-39],[17,-30],[2,-34],[-10,-28]],'#809597');
    poly([[-15,-32],[-6,-42],[1,-43],[-3,-34]],'#e0aa74');
    poly([[2,-32],[17,-31],[23,-27],[21,-20],[7,-20],[-1,-24]],'#142b34');line(7,-28,19,-26,'#a4ddce',2);
    ellipse(-8,-22,7,8,'#526969');ellipse(-8,-22,4,5,'#273f43');
    c.save();c.translate(18,12);c.rotate(exposed?Math.atan2(aim.y-y,aim.x-x)*.09:.25);
    poly([[0,-2],[12,-12],[30,-12],[36,-16],[58,-16],[62,-10],[53,-5],[25,-2],[14,9],[4,10]],'#33484b','#1c3134');
    rect(29,-13,24,4,'#94a99c');rect(52,-14,11,6,'#273b40');rect(14,-12,8,4,'#e88a54');
    if(flash>0){poly([[62,-14],[78,-20],[74,-14],[87,-12],[70,-9],[77,-4],[62,-7]],'#ffe6a6');}
    c.restore();
    poly([[7,7],[13,1],[24,4],[29,10],[40,4],[46,10],[32,21],[22,22],[9,16]],'#a7694a','#304143');
    poly([[4,4],[11,-1],[21,0],[25,7],[17,13],[7,10]],'#d68c60');c.restore();
  }
  function label(e,x,y,t){
    const k=types[e.kind],w=e.kind==='carrier'?65:35, yy=y-k.radius-10;
    rect(x-w/2-1,yy-1,w+2,5,'#1b3038');rect(x-w/2,yy,w*e.hp/k.hp,3,e.hit?'#fff2c2':'#fc9d74');
    if(e.target>=0){const f=1-e.warn/k.windup;ring(x,y,k.radius+7,'rgba(255,186,113,.45)',1.1);
      ring(x,y,k.radius+7,'#ffad66',2.5,-Math.PI/2,-Math.PI/2+tau*f);}
    if(e.kind==='carrier')txt('CARRIER',x,yy-5,8,'#fff8df');
  }
  function menu(t,index){
    const tint=window.Breakwater.missions[index].tint;scenery(.12*Math.sin(t*.12),t,tint,true);
    const drift=Math.sin(t*.9)*5;drone('scout',810+drift,171,1.15,t,0,-.07);
    drone(index===2?'carrier':index===1?'jammer':'striker',726+drift*1.4,225+Math.sin(t*1.2)*5,2.05,t,0,.07);
  }
  function play(g){
    const t=g.t, cam=g.camera;scenery(cam,t,g.mission.tint,false);
    const bx=i=>coverX[i]-cam*42;
    for(const e of g.enemies){
      const p=position(e,t,cam),sc=types[e.kind].radius/28;
      ellipse(p.x,323+p.y*.13,32*sc,4*sc,'rgba(20,46,48,.16)');
      drone(e.kind,p.x,p.y,sc,t+e.seed,e.hit,Math.sin(t*1.3+e.seed)*.07);label(e,p.x,p.y,t);
    }
    for(let i=0;i<3;i++){
      const threat=g.enemies.find(e=>e.target===i&&(e.kind==='jammer'||e.kind==='carrier'));
      barrier(bx(i),436,!!threat,i===g.lane,i);
      if(threat){txt('⚠  MOVE',bx(i),420,14,'#ffe3a7');ring(bx(i),428,120,'#ffa666',2,Math.PI*1.08,Math.PI*1.92);}
    }
    const operatorX=500+cam*290-cam*42-47,operatorY=g.exposed?401:438;
    operator(operatorX,operatorY,g.exposed,t,g.flash,g.aim);
    if(g.flash>0&&g.lastTarget){line(operatorX+67,operatorY-1,g.lastTarget.x,g.lastTarget.y,'rgba(255,231,163,.83)',1.7);}
    for(const b of g.beams){const alpha=1-(t-b.time)/.24;c.globalAlpha=alpha;line(b.x,b.y,bx(b.lane),435,b.zone?'#ffc578':'#ff9273',b.zone?4:2);c.globalAlpha=1;}
    for(const b of g.bursts){
      const f=(t-b.time)/.52; c.globalAlpha=1-f;ring(b.x,b.y,3+f*44,'#ffcf83',2.6);
      for(let i=0;i<12;i++){const a=i*.524+b.seed, r=(18+i%3*12)*f;line(b.x+Math.cos(a)*r,b.y+Math.sin(a)*r,b.x+Math.cos(a)*(r+7),b.y+Math.sin(a)*(r+7),'#ffb66a',2);}
      c.globalAlpha=1;
    }
    const a=g.aim,target=g.enemies.some(e=>{const p=position(e,t,cam);return Math.hypot((a.x-p.x)/1.24,a.y-p.y)<=types[e.kind].radius*1.35;});
    const col=target?'#ffd6a1':'#eef9ed';c.save();c.shadowColor='#11333b';c.shadowBlur=3;
    for(let i=0;i<4;i++)ring(a.x,a.y,target?11:10,col,1.7,i*Math.PI/2+.18,i*Math.PI/2+.9);
    ellipse(a.x,a.y,1.7,1.7,col);c.restore();
    if(g.hurt>0){const gradient=c.createRadialGradient(500,270,128,500,270,595);gradient.addColorStop(0,'rgba(170,36,27,0)');gradient.addColorStop(1,'rgba(206,63,44,'+(g.hurt*1.8)+')');c.fillStyle=gradient;c.fillRect(0,0,W,H);}
  }
  function draw(game,t,index){
    const box=canvas.getBoundingClientRect(),dpr=Math.min(window.devicePixelRatio||1,1.65);
    const w=Math.max(1,Math.round(box.width*dpr)),h=Math.max(1,Math.round(box.height*dpr));
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    c.setTransform(w/W,0,0,h/H,0,0);if(game)play(game);else menu(t,index);
  }
  window.BreakwaterRender={draw};
})();
