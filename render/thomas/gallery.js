// Project the original cylindrical Thomas surface atlas through the approved camera.
const geo=THOMAS.geometry;
const bytes=Uint8Array.from(atob(geo.grid),c=>c.charCodeAt(0));
const atlasGrid=new Int16Array(bytes.buffer);
const outlinePlate=new Image();
outlinePlate.src='data:image/png;base64,'+THOMAS.outline;
const zAt=p=>geo.z[1]-(p/PHIMAX)*(geo.z[1]-geo.z[0]);
const phiAt=z=>(geo.z[1]-z)/(geo.z[1]-geo.z[0])*PHIMAX;
const column=t=>((t/TAU+.5)*geo.w%geo.w+geo.w)%geo.w;
const visibleVisor=geo.bounds.map((b,i)=>b?i:-1).filter(i=>i>=0);
const visorLimit=(Math.max(...visibleVisor)/geo.w-.5)*TAU;
function visorBounds(t){
  const i=Math.round(column(Math.max(-visorLimit,Math.min(visorLimit,t))))%geo.w;
  return geo.bounds[i]||geo.bounds[geo.w>>1];
}
vC=t=>{const b=visorBounds(t);return phiAt((b[0]+b[1])/2);};
vH=t=>{const b=visorBounds(t);return Math.max(.005,(phiAt(b[0])-phiAt(b[1]))/2);};
visorPt=(u,v)=>{const t=u*visorLimit*.985;return [t,vC(t)+v*vH(t)];};
lensD=(t,p)=>Math.abs(t)>visorLimit?9:((p-vC(t))/vH(t))**2;
surf=(theta,phi,inflation)=>{
  const x=column(theta), y=Math.max(0,Math.min(geo.h-1,(zAt(phi)-geo.z[0])/(geo.z[1]-geo.z[0])*(geo.h-1)));
  const i=Math.floor(x),j=Math.floor(y),fx=x-i,fy=y-j;
  const a=(j*geo.w+i)*6,b=(j*geo.w+(i+1)%geo.w)*6;
  const c=(Math.min(j+1,geo.h-1)*geo.w+i)*6,d=(Math.min(j+1,geo.h-1)*geo.w+(i+1)%geo.w)*6;
  for(let k=0;k<6;k++)_S[k]=((1-fy)*((1-fx)*atlasGrid[a+k]+fx*atlasGrid[b+k])+fy*((1-fx)*atlasGrid[c+k]+fx*atlasGrid[d+k]))/8192;
  for(let k=0;k<3;k++)_S[k]+=_S[k+3]*inflation;
  const Y=_S[1],ny=_S[4];_S[1]=_S[2];_S[2]=-Y;_S[4]=_S[5];_S[5]=-ny;
};
Ren.prototype.P=function(x,y,z,nx,ny,nz){
  const dy=y-.20,dz=11.8-z,len=Math.hypot(11.7,.2);
  const depth=(11.7*dz-.2*dy)/len, up=(11.7*dy+.2*dz)/len;
  this.sx=this.W*(.5+118/36*x/depth);this.sy=this.H*(.5-118/36*up/depth);this.z=z;
  if(nx!==undefined)this.f=(-x*nx-dy*ny+dz*nz)/Math.hypot(x,dy,dz);
};
const music=THOMAS.score;
const fixtures=['Jaw ripple','Left earpiece','Right earpiece','Lower visor','Brow sweep','Crown arc'];
const region=[[.34,.776,.66,.776],[.164,.54,.183,.63],[.837,.54,.817,.63],[.26,.664,.74,.664],[.26,.39,.74,.39],[.38,.215,.62,.215]];
let scored=false,sourceFile=null;
const enabled=fixtures.map(()=>true);
function finishThomas(x,D,w,h,main){
  x.globalCompositeOperation='screen';
  if(outlinePlate.complete&&outlinePlate.naturalWidth)x.drawImage(outlinePlate,0,0,w,h);
  if(main&&scored&&document.getElementById('ramStack').checked){
    const t=audioEl?.currentTime||0, frame=Math.floor(t*music.fps);
    x.save();x.scale(w,h);x.lineWidth=.0025;
    for(let i=0;i<music.layers.length;i++){
      const layer=music.layers[i],q=Number(layer.gain[Math.floor(t/music.step)]||0)/9;
      if(!enabled[i]||q<.26||!layer.windows.some(([a,b])=>a<=t&&t<b))continue;
      const ev=layer.events.findLast(e=>e[0]<=t);
      const pulse=ev?ev[1]*Math.exp(-(t-ev[0])*11):0;
      const [a,b,c,d]=region[i];
      x.strokeStyle=D.pal.c[i%D.pal.c.length];x.globalAlpha=q*(.32+.68*pulse);
      if(ev?.[2] && pulse>.04){
        const pitch=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'].indexOf(ev[2])/11;
        x.fillStyle=x.strokeStyle;x.fillRect(.29+pitch*.41,.547,.009,.005);
      }
      x.beginPath();x.moveTo(a,b);x.quadraticCurveTo((a+c)/2,(b+d)/2+(i===5?-.13:.048),c,d);x.stroke();
    }
    const bell=music.bells.findLast(time=>time<=t);
    if(bell!==undefined && t-bell<1.2){x.globalAlpha=.8*Math.exp(-4*(t-bell));x.drawImage(outlinePlate,0,0,1,1);}
    const hat=Number(music.hats[frame]||0)/9,bass=Number(music.bass[frame]||0)/9;
    x.fillStyle=D.pal.c[0];x.globalAlpha=hat*.8;
    for(let i=0;i<9;i++)x.fillRect(.31+i*.046,.548,.022,.003);
    x.strokeStyle=D.pal.c[1];x.globalAlpha=bass*.7;x.beginPath();
    x.moveTo(.33,.735);x.quadraticCurveTo(.5,.81+bass*.035,.67,.735);x.stroke();
    const kick=Number(music.kick[frame]||0)/9;
    if(kick>.22){x.globalAlpha=kick*.48;x.strokeStyle=D.pal.c[0];x.beginPath();x.ellipse(.5,.53,.38+.08*(1-kick),.42+.08*(1-kick),0,0,TAU);x.stroke();}
    const lead=music.lead.findLast(e=>e[0]<=t);
    if(t>=62.72&&t<93.92&&lead){x.globalAlpha=lead[1]*Math.exp(-(t-lead[0])*13);x.fillStyle=D.pal.c[1];x.fillRect(music.lead.indexOf(lead)%2?.59:.32,.536,.09,.004);}
    x.restore();
  }
  x.globalAlpha=1;x.globalCompositeOperation='source-over';
}
function setupThomas(){
  const play=$('ramPlay'),seek=$('ramTime'),sections=$('ramSection'),status=$('ramStatus');
  for(const [t,name] of music.sections)sections.add(new Option(name,t));
  const start=()=>{
    if(!THOMAS.audio){status.textContent='Load the matching recording first.';return;}
    if(!sourceFile)sourceFile=new File([Uint8Array.from(atob(THOMAS.audio),c=>c.charCodeAt(0))],'Aerodynamic.mp3',{type:'audio/mpeg'});
    loadTrack(sourceFile);scored=true;
  };
  play.onclick=()=>{if(!scored){start();return;}if(audioEl.paused)audioEl.play();else audioEl.pause();};
  function jump(t){if(!scored)start();if(!scored)return;if(audioEl.readyState)audioEl.currentTime=t;else audioEl.addEventListener('loadedmetadata',()=>audioEl.currentTime=t,{once:true});}
  sections.onchange=()=>jump(Number(sections.value));seek.oninput=()=>jump(Number(seek.value));
  $('file').addEventListener('change',async e=>{const f=e.target.files[0];scored=false;if(!f)return;const h=await crypto.subtle.digest('SHA-256',await f.arrayBuffer());scored=Array.from(new Uint8Array(h),v=>v.toString(16).padStart(2,'0')).join('')===music.source_sha256;},true);
  $('demo').addEventListener('click',()=>scored=false,true);
  music.layers.forEach((l,i)=>{
    const row=document.createElement('p'),box=document.createElement('input');box.type='checkbox';box.checked=true;box.onchange=()=>enabled[i]=box.checked;
    row.append(box,' '+fixtures[i]+' · tonal component '+l.id+' · '+l.center_hz+' Hz spectral center · ');
    const sel=document.createElement('select');sel.add(new Option('Audition an active window',''));
    l.windows.forEach(([a,b])=>sel.add(new Option(a.toFixed(1)+'–'+b.toFixed(1)+' s',a)));
    sel.onchange=()=>{if(sel.value!=='')jump(Number(sel.value));};row.append(sel);$('ramRows').append(row);
  });
  $('ramExport').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(music)],{type:'application/json'}));a.download='aerodynamic-component-score.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);};
  setInterval(()=>{if(!scored||!audioEl)return;const t=audioEl.currentTime;
    seek.value=t;play.textContent=audioEl.paused?'Play Aerodynamic':'Pause Aerodynamic';
    const sec=music.sections.findLast(s=>s[0]<=t)||music.sections[0];sections.value=sec[0];
    const phrase=music.phrases.find(p=>p[0]<=t&&t<p[1]);status.textContent=t.toFixed(1)+' s · '+sec[1]+(phrase?' · motif candidate '+phrase[2]:'');
  },200);
}
