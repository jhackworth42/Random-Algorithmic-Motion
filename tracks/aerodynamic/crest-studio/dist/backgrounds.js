'use strict';
const concepts=[
 ['Current aura','A soft wash at the outer edge.'],
 ['Inward tide','Parallel blue arcs roll in from both sides.'],
 ['Amber shutters','Warm vertical slats open toward the center.'],
 ['Floor reflection','A silver reflection spreads across the floor.'],
 ['Laser wings','Two low red fans fold toward the temples.'],
 ['Orbit traces','Broken copper ellipses turn behind the crown.'],
 ['Afterglow','Violet pinlights rise and dissolve like distant stage haze.']
];
const beat=60/123.047,start=31.52,end=start+16*beat;
const cues=[];
for(const hit of ATTACKS.pulses){
  if(hit[1]>=.55&&(!cues.length||hit[0]-cues.at(-1)[0]>=4*beat))cues.push(hit);
}
const helmet=new Image();helmet.src='study-helmet.png';
const panels=concepts.map(([title,detail])=>{
  const f=document.createElement('figure'),canvas=document.createElement('canvas');
  canvas.width=420;canvas.height=280;
  canvas.setAttribute('aria-label',title);
  const cap=document.createElement('figcaption'),name=document.createElement('strong'),desc=document.createElement('small');
  name.textContent=title;desc.textContent=detail;cap.append(name,desc);f.append(canvas,cap);document.getElementById('studies').append(f);
  return canvas.getContext('2d');
});
function draw(ctx,kind,t){
  const hit=cues.findLast(h=>h[0]<=t),p=hit?Math.min(1,(t-hit[0])/beat):1;
  const e=Math.sin(Math.PI*p)**2*(hit?.[1]||0),phase=(t-start)/(beat*16);
  ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,420,280);
  ctx.save();ctx.translate(210,140);ctx.lineWidth=1.2;
  function line(x,y,u,v){ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.stroke();}
  function arc(x,y,rx,ry,tilt,a,b){ctx.beginPath();ctx.ellipse(x,y,rx,ry,tilt,a,b);ctx.stroke();}
  if(kind===0){
    const g=ctx.createRadialGradient(0,0,62,0,0,224);g.addColorStop(0,'transparent');g.addColorStop(.64,'#af8055');g.addColorStop(1,'transparent');
    ctx.globalAlpha=.17*e;ctx.fillStyle=g;ctx.fillRect(-210,-140,420,280);
  }else if(kind===1){
    ctx.strokeStyle='#7dc8ee';for(const s of [-1,1])for(let i=0;i<8;i++){
      ctx.globalAlpha=.10+.47*e*(1-i/9);arc(s*(252-18*e),0,64+i*12,126+i*9,0,0,Math.PI*2);}
  }else if(kind===2){
    ctx.fillStyle='#e8a45b';for(const s of [-1,1])for(let i=0;i<10;i++){
      ctx.globalAlpha=.11+.46*e*(1-i/12);ctx.fillRect(s*(102+12*i)-2,-94+i*3,2+6*e,188-i*6);}
  }else if(kind===3){
    ctx.strokeStyle='#c6d9ed';for(let i=0;i<15;i++){
      const y=62+i*i*.36;ctx.globalAlpha=(.12+.47*e)*(1-i/18);
      line(-60-i*11,y,60+i*11,y+1.5*Math.sin(i*.8+phase*6.28));}
  }else if(kind===4){
    ctx.strokeStyle='#e15943';for(const s of [-1,1])for(let i=0;i<8;i++){
      ctx.globalAlpha=.15+.42*e;line(s*(60-8*e),-9+i*2,s*221,(i-3.5)*(25-6*e));}
  }else if(kind===5){
    ctx.strokeStyle='#d3a373';for(let i=0;i<5;i++){
      const a=phase*Math.PI*2+i*.44;ctx.globalAlpha=.28+.30*e;
      arc(0,0,112+i*12,53+i*6,-.28,a,a+1.92);arc(0,0,112+i*12,53+i*6,-.28,a+Math.PI,a+Math.PI+1.92);}
  }else{
    ctx.fillStyle='#b9a3e1';for(let i=0;i<140;i++){
      const u=(i*.618034)%1,v=(i*.414214+phase*.18)%1;
      ctx.globalAlpha=(.15+.47*e)*Math.sin(v*Math.PI)**2;ctx.beginPath();ctx.arc((u-.5)*425,132-264*v,1+(i%5)*.23,0,Math.PI*2);ctx.fill();}
  }
  ctx.globalAlpha=1;ctx.globalCompositeOperation='destination-out';
  ctx.save();ctx.scale(83,106);const mask=ctx.createRadialGradient(0,0,.88,0,0,1.21);
  mask.addColorStop(0,'#000');mask.addColorStop(1,'transparent');ctx.fillStyle=mask;ctx.fillRect(-2,-2,4,4);ctx.restore();
  ctx.globalCompositeOperation='screen';if(helmet.naturalWidth)ctx.drawImage(helmet,-115,-115,230,230);ctx.restore();
}
const music=document.getElementById('music'),button=document.getElementById('play'),label=document.getElementById('status');
const poster=(cues.find(h=>h[0]>=start)?.[0]??start)+beat*.45;
function paint(t){panels.forEach((c,i)=>draw(c,i,t));}
helmet.onload=()=>paint(music.paused?poster:music.currentTime);paint(poster);
function tick(){if(music.paused)return;if(music.currentTime>=end)music.currentTime=start;paint(music.currentTime);requestAnimationFrame(tick);}
music.addEventListener('play',()=>{button.textContent='Pause';label.textContent='Playing · four-bar loop';requestAnimationFrame(tick);});
music.addEventListener('pause',()=>{button.textContent='Play comparison';label.textContent='Paused · Full Groove';});
button.onclick=async()=>{if(!music.paused){music.pause();return;}if(music.currentTime<start||music.currentTime>=end)music.currentTime=start;try{await music.play();}catch{label.textContent='Audio could not start. Press Play to retry.'}};
