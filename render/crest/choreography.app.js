
/* ================= track timing data (analysis only, no audio) ================= */
const B=60/CUES.bpm,T0=CUES.t0,FPS=CUES.fps;
const AUD={src:'cue',bpm:123,level:0,bass:0,mid:0,high:0,kick:0,hat:0,beat:0,section:'',bins:new Float32Array(48),wave:new Float32Array(128)};
const SECS=CUES.sections;
function secAt(t){let s=SECS[0];for(const x of SECS)if(t>=x[0]-0.02)s=x;return s;}
function val(str,i){const c=str.charCodeAt(Math.min(str.length-1,Math.max(0,i)))-48;return c/9;}
function lerpv(str,t){const x=t*FPS,i=Math.floor(x),f=x-i;return val(str,i)*(1-f)+val(str,i+1)*f;}
function setAudio(t){
  AUD.level=lerpv(CUES.level,t);AUD.bass=lerpv(CUES.bass,t);AUD.kick=lerpv(CUES.kick,t);AUD.hat=lerpv(CUES.hat,t);AUD.mid=lerpv(CUES.mid,t);AUD.high=AUD.hat;
  AUD.beat=Math.max(0,(t-T0)/B);
  AUD.kick*=gate('Kick',t);AUD.hat*=Math.max(0.15,gate('Hats',t));
  for(let i=0;i<48;i++){const b=CUES.bins[Math.min(15,Math.floor(i/3))];AUD.bins[i]=lerpv(b,t);}
  for(let i=0;i<128;i++){const x=i/127;AUD.wave[i]=AUD.level*(0.5*Math.sin(TAU*x*(2+AUD.bass*2)+AUD.beat*PI)*(0.35+AUD.bass)+0.3*Math.sin(TAU*x*11-AUD.beat*TAU)*AUD.mid+0.15*Math.sin(TAU*x*27+AUD.beat*9)*AUD.hat);}
  AUD.section=secAt(t)[1];
  for(let i=0;i<32;i++){const st=CUES.bins32[i];EQ32[i]=lerpv(st,t);let pk=0;for(let k=0;k<20;k++){const tt=t-k/30;if(tt<0)break;pk=Math.max(pk,val(st,Math.round(tt*FPS))-k/30*1.3);}PK32[i]=Math.max(pk,EQ32[i]);}
  for(let i=0;i<12;i++){const st=CUES.chroma[i];CH12[i]=Math.min(1,lerpv(st,t)*1.1);let pk=0;for(let k=0;k<20;k++){const tt=t-k/30;if(tt<0)break;pk=Math.max(pk,val(st,Math.round(tt*FPS))-k/30*1.3);}PK12[i]=Math.max(pk,CH12[i]);}
  updateHarmony(t);
}
/* harmony colors from the repo's stage-look palettes, weighted by the per-beat estimate */
const HK=CUES.harmony.keys,HP=CUES.harmony.palettes;
const HARM={name:'Harmony shift',c:['#88aaff','#cfe0ff','#ffffff'],s:'#e6ecff',lensHi:'#0e1626',lensLo:'#020306'};
const hx=v=>Math.round(Math.max(0,Math.min(1,v))*255).toString(16).padStart(2,'0');
const rgbHex=c=>'#'+hx(c[0])+hx(c[1])+hx(c[2]);
function updateHarmony(t){const bt=Math.max(0,(t-T0)/B),i=Math.floor(bt),f=bt-i;let w=HK.map((k,j)=>{const s=CUES.harmony.w[j];return val(s,i)*(1-f)+val(s,i+1)*f;});
  const tot=w.reduce((a,b)=>a+b,0)||1;w=w.map(x=>x/tot);const c1=[0,0,0],c2=[0,0,0];
  HK.forEach((k,j)=>{for(let q=0;q<3;q++){c1[q]+=w[j]*HP[k][0][q];c2[q]+=w[j]*HP[k][1][q];}});
  const c3=c1.map((v,q)=>0.5*v+0.5*c2[q]*0.6+0.4);HARM.c=[rgbHex(c1),rgbHex(c2),rgbHex(c3)];HARM.lensHi=`rgb(${10+c1[0]*18|0},${14+c1[1]*18|0},${22+c1[2]*20|0})`;HARM.w=w;}
/* big beats above a threshold */
const BB=CUES.bigbeats;
function recentBig(t,win,th){const out=[];let lo=0,hi=BB.length;while(lo<hi){const m=(lo+hi)>>1;if(BB[m][0]<t-win)lo=m+1;else hi=m;}
  for(let i=lo;i<BB.length&&BB[i][0]<=t;i++)if(BB[i][1]>=th)out.push(BB[i]);return out;}
const RAINBOW=['#ff2a4a','#ff6a2a','#ffaa2a','#ffe02a','#b4ff2a','#3cff5a','#2affc0','#2ad0ff','#2a8cff','#5a5aff','#a04aff','#ff4ad8'];
const bar=t=>Math.floor((t-T0)/(4*B))+1;
// bell strikes in the intro, then the same 2-bar phrase accent afterwards
function phraseFlash(t){
  let last=-99;for(const b of CUES.bells)if(b<=t)last=b;
  if(t>=CUES.sections[1][0]){const p=8*B,k=Math.floor((t-T0)/p);last=Math.max(last,T0+k*p);}
  return{e:Math.exp(-(t-last)/1.15),age:t-last,isBell:t<CUES.sections[1][0]};
}

/* ================= custom layers ================= */
function bellRings(R,t,k,col,only){ // light rings radiating from the visor after each strike
  const th=R.th,ph=R.ph,out=[0,0];let age=phraseFlash(t).age;if(only){let last=-99;for(const b of CUES.bells)if(b<=t)last=b;age=t-last;}if(age>8*B)return;
  const o=paramDir(0,PHL),u=[0,1,0];let e1=[o[1]*u[2]-o[2]*u[1],o[2]*u[0]-o[0]*u[2],o[0]*u[1]-o[1]*u[0]];const l=Math.hypot(...e1);e1=e1.map(x=>x/l);
  const e2=[o[1]*e1[2]-o[2]*e1[1],o[2]*e1[0]-o[0]*e1[2],o[0]*e1[1]-o[1]*e1[0]];
  for(let r=0;r<5;r++){const rho=0.25+age*0.55-r*0.16;if(rho<0.2||rho>PI*0.95)continue;const fade=Math.exp(-age*0.55)*(1-r*0.17);
    const cr=Math.cos(rho),sr=Math.sin(rho);
    for(let j=0;j<90;j++){const a=TAU*j/89,ca=Math.cos(a),sa=Math.sin(a);dirToParam(o[0]*cr+(e1[0]*ca+e2[0]*sa)*sr,o[1]*cr+(e1[1]*ca+e2[1]*sa)*sr,o[2]*cr+(e1[2]*ca+e2[2]*sa)*sr,out);th[j]=out[0];ph[j]=out[1];}
    R.poly(th,ph,90,null,k*fade,0.006,(col+r)%3,0);}
}
function beatLadder(R,t,k,bright){ // 8 bands = the 8 beats of one 2-bar phrase, lit top to bottom
  const th=R.th,ph=R.ph,b=AUD.beat,cur=Math.floor(b)%8,fb=fract(b);
  for(let band=0;band<8;band++){const age=(cur-band+8)%8,e=age===0?Math.exp(-fb*2.5):0,base=0.05+0.25*Math.exp(-age*0.8)*bright;
    for(let l=0;l<3;l++){const p=0.12+(PHIMAX-0.2)*(band*3+l+0.5)/24;for(let j=0;j<72;j++){th[j]=-PI+TAU*j/71;ph[j]=p;}R.poly(th,ph,72,null,k*(base+e*(band===0?1:0.8)),0.004,band%3,0);}}
}
function sliceChase(R,t,k){ // 16 vertical slices around the head, one per 16th note
  const th=R.th,ph=R.ph,s=AUD.beat*4,st=Math.floor(s)%16,fs=fract(s);
  for(let i=0;i<16;i++){const age=(st-i+16)%16,e=age===0?1-fs*0.4:Math.exp(-age*0.7)*0.7;
    for(let l=0;l<4;l++){const a=-PI+TAU*(i*4+l)/64;for(let j=0;j<30;j++){th[j]=a+0.25*(j/29)*Math.sin(AUD.beat*0.5);ph[j]=0.03+(PHIMAX-0.04)*j/29;}R.poly(th,ph,30,null,k*(0.05+0.95*e),0.004,i%6,0);}}
}

/* ================= the two looks ================= */
function mkD(pal,cm,visor){return{id:7,seed:1,fam:'x',spec:{motion:'sway'},palKey:pal,pal:PALS[pal],cmode:cm,lensMode:visor,shell:0.2,back:0,lensOver:0.12,width:1.0,bloom:0.85,finGlow:true,react:0.9,zoom:1,focusY:0,pgain:1};}
const DA=mkD('gold','rand','flash'),DB=mkD('ice','rand','sweep');
const IN={};function inst(key,fam,v,D){return IN[key]||(IN[key]=FAM[fam](RNG(1847+FAMS.indexOf(fam)*1013+v*7919+1),D));}
const FAMS=Object.keys(FAM);
const sm=(a,b,x)=>smooth(a,b,x);
const S1=SECS[1][0],S2=SECS[2][0],S3=SECS[3][0];
function lookA(R,t){
  const D=DA,s=secAt(t)[1],pf=phraseFlash(t);let shell=0.12,visor='flash',vis=0;
  if(s==='Bell intro'){D.pal=PALS.gold;D.cmode='rand';
    shell=0.1+0.85*pf.e;bellRings(R,t,1,0);
    const rise=sm(13.4,S1,t);if(rise>0){R.gain=rise*(0.4+AUD.hat);inst('A_par','particles',2,D).draw(R,t*0.8);R.gain=1;}
    vis=pf.e;}
  else if(s==='Beat enters'||s==='Beat returns'){D.pal=PALS.gold;D.cmode='rand';
    bellRings(R,t,0.55,0);R.gain=0.3+0.55*AUD.kick+0.2*AUD.hat;inst('A_str','strands',1,D).draw(R,t*0.6);R.gain=1;
    shell=0.15+0.4*pf.e;visor='seq';SEQ=CUES.steps.enter;}
  else if(s==='Full groove'||s==='Full groove II'||s==='Outro groove'){D.pal=PALS.fireice;D.cmode='height';
    bellRings(R,t,0.5,0);R.gain=0.45+0.45*AUD.kick;inst('A_str','strands',1,D).draw(R,t*0.75);
    R.gain=0.25+0.75*AUD.bass*AUD.kick;inst('A_rng','rings',3,D).draw(R,t*0.5);R.gain=1;
    shell=0.18+0.35*pf.e;visor='seq';SEQ=CUES.steps.groove;}
  else if(s==='Solo'){D.pal=PALS.cyanmag;D.cmode='rand';
    const hit=Math.exp(-(t-S3)*2.5);R.gain=0.35+0.65*AUD.mid;inst('A_edd','eddies',2,D).draw(R,t*1.6);
    R.gain=0.3+0.7*AUD.hat;inst('A_par2','particles',4,D).draw(R,t*2.2);R.gain=1;shell=0.2+0.8*hit;visor='wave';}
  else{D.pal=PALS.ice;D.cmode='rand';R.gain=0.3+0.5*AUD.level;inst('A_con','contours',3,D).draw(R,t*0.4);R.gain=1;shell=0.2;visor='scan';}
  return{shell,visor,flash:vis};
}
function lookB(R,t){
  const D=DB,s=secAt(t)[1];let shell=0.2,visor='sweep';
  if(s==='Bell intro'){D.pal=PALS.ice;D.cmode='rand';beatLadder(R,t,1,0.5);visor='sweep';shell=0.15+0.5*phraseFlash(t).e;}
  else if(s==='Beat enters'||s==='Beat returns'){D.pal=PALS.ice;D.cmode='rand';beatLadder(R,t,0.55,1);
    R.gain=0.15+0.85*AUD.hat;inst('B_hex','hexcells',3,D).draw(R,t);R.gain=1;visor='seq';SEQ=CUES.steps.enter;}
  else if(s==='Full groove'||s==='Full groove II'||s==='Outro groove'){D.pal=PALS.cyanmag;D.cmode='height';
    R.gain=0.5+0.5*AUD.level;inst('B_led','led',2,D).draw(R,t);R.gain=0.2+0.8*AUD.kick;inst('B_stb','strobe',3,D).draw(R,t);R.gain=1;visor='bars';}
  else if(s==='Solo'){D.pal=PALS.rgb;D.cmode='rand';sliceChase(R,t,0.95);visor='seq';SEQ=CUES.steps.solo;shell=0.3;}
  else{D.pal=PALS.ice;R.gain=0.4;beatLadder(R,t,0.5,0.6);R.gain=1;visor='scan';}
  return{shell,visor,flash:0};
}
const DC=mkD('ice','rand','eq');
function lookC(R,t){const D=DC,s=secAt(t)[1];D.pal=HARM;D.cmode='rand';
  const big=recentBig(t,0.6,CTRL.th).reduce((m,b)=>Math.max(m,b[1]*Math.exp(-(t-b[0])*5)),0);
  R.gain=0.14+0.35*big;inst('C_grid','grid',5,D).draw(R,t*0.4);R.gain=1;
  return{shell:0.22+0.55*big,visor:'eq',flash:0};}
const CTRL={visor:'auto',color:'section',pulse:'both',th:0.55};
/* ---- D · Stacked: one visual element per musical layer ---- */
const ELS=[
  {k:'bell',layer:'Bell',name:'Bells',to:'Whole-helmet flash and rings from the visor',c:'#ffd36b'},
  {k:'kick',layer:'Kick',name:'Kick',to:'Pulse rings outside the helmet',c:'#ff5a7a'},
  {k:'hats',layer:'Hats',name:'Hi-hats',to:'Radio visor (treble bands only)',c:'#cfe0ff'},
  {k:'bass',layer:'Bass',name:'Bass',to:'Shell motion: a few wisps sway with the bass',c:'#ffb13b'},
  {k:'lead',layer:'Lead',name:'Lead',to:'Battle: every lead note is one hit. Per 4-bar phrase: left-right for two bars, up-down for one, then a band steps sideways. Each hit takes the chord color',c:'#c77dff'}];
const EL={bell:1,kick:1,hats:1,bass:1,lead:1,harmony:1};
(()=>{const L=new Array(CUES.nbars).fill(0);CUES.bells.forEach(b=>{const i=Math.floor((b-T0+0.05)/(4*B));if(i>=0&&i<L.length)L[i]=1;});CUES.layers.Bell=L;})();
function gate(layer,t){const L=CUES.layers[layer];const bt=(t-T0)/(4*B),b=Math.max(0,Math.floor(bt)),f=bt-b;let v=L[Math.min(L.length-1,b)]||0;
  if(f<0.08&&b>0)v=(L[b-1]||0)+(v-(L[b-1]||0))*(f/0.08);return smooth(0.2,0.55,v);}
function cumOf(str,scale){const c=new Float32Array(str.length+1);for(let i=0;i<str.length;i++)c[i+1]=c[i]+(str.charCodeAt(i)-48)/9/FPS*scale;return c;}
const CUMB=cumOf(CUES.bass,2.2),CUML=cumOf(CUES.lead,3.0);
const ph=(c,t)=>{const x=t*FPS,i=Math.max(0,Math.min(c.length-2,Math.floor(x)));return c[i]+(c[i+1]-c[i])*(x-i);};
function bellE(t){let last=-99;for(const b of CUES.bells)if(b<=t)last=b;return t-last<9?Math.exp(-(t-last)/1.2):0;}
function drives(t){return{bell:bellE(t),kick:AUD.kick,hats:AUD.hat,bass:AUD.bass*gate('Bass',t),harmony:Math.max(gate('Hats',t),gate('Bass',t)),lead:(()=>{const i=lastNote(t);return i<0?0:Math.min(1,Math.sqrt(LN[i][1])*Math.exp(-(t-LN[i][0])/0.15));})()};}

/* bass: a few wisps that sway, so nothing fills the helmet before the lead arrives */
function bassWisps(R,t,k,p){const th=R.th,ph=R.ph,I=R.I,N=16,M=30;
  for(let i=0;i<N;i++){const t0=-PI+TAU*(i+0.5)/N+0.12*Math.sin(i*2.3),ct=Math.cos(t0)*1.6,st=Math.sin(t0)*1.6;
    for(let j=0;j<M;j++){const u=j/(M-1),pp=0.05+u*(PHIMAX*0.92);th[j]=t0+0.55*Math.pow(u,0.8)*noise3(ct+p,st,pp*2.2);ph[j]=pp;I[j]=(1-0.85*smooth(0.65,1,u))*(0.6+0.4*Math.sin(pp*6-p*2+i));}
    R.poly(th,ph,M,I,k,0.005,i%3,0);}}
/* lead battle, one hit per lead note (timing only).
   In each 4-bar lead phrase: bars 1-2 trade left/right on every note, bar 3 trades top/bottom,
   bar 4 steps a band sideways across the helmet. Each hit takes the color of the chord under it. */
const LEAD0=S3,LN=CUES.leadNotes||[];
function domKey(beat){let best=0,bv=-1;HK.forEach((k,j)=>{const v=val(CUES.harmony.w[j],Math.max(0,Math.floor(beat)));if(v>bv){bv=v;best=j;}});return best;}
(()=>{let seg='',k=0;for(const nt of LN){const inP=((((nt[0]-LEAD0)/B)%16)+16)%16,ph=Math.floor((nt[0]-LEAD0)/(16*B)),
  mode=inP<8?'lr':inP<12?'ud':'side',id=ph+mode;if(id!==seg){seg=id;k=0;}nt[2]=mode;nt[3]=k++;nt[4]=domKey((nt[0]-T0)/B);}})();
const BATTLE={side:0,mode:'lr',key:0,prevKey:0};
function lastNote(t){let lo=0,hi=LN.length;while(lo<hi){const m=(lo+hi)>>1;if(LN[m][0]<=t)lo=m+1;else hi=m;}return lo-1;}
function hitRegion(R,t,nt,kk,col){if(kk<0.01)return;const th=R.th,ph=R.ph,I=R.I,mode=nt[2],k=nt[3];
  if(mode==='lr'||mode==='side'){let a0,a1;if(mode==='lr'){const sd=k%2;a0=sd?0.12:-2.35;a1=sd?2.35:-0.12;}
      else{const P=7,q=k%(2*P-2),pos=q<P?q:2*P-2-q,c=-2.0+4.0*pos/(P-1);a0=c-0.42;a1=c+0.42;kk=Math.min(1.4,kk*1.7);}
    const nm=mode==='lr'?34:16;for(let i=0;i<nm;i++){const a=a0+(a1-a0)*(i+0.5)/nm;for(let j=0;j<28;j++){const pp=0.04+(PHIMAX-0.06)*j/27;th[j]=a+0.025*Math.sin(pp*9+t*3+i);ph[j]=pp;I[j]=0.6+0.4*Math.sin(pp*7-t*6+i*0.7);}R.poly(th,ph,28,I,kk,0.006,col,0);}}
  else{const sd=k%2,p0=sd?PHIMAX*0.5:0.04,p1=sd?PHIMAX-0.02:PHIMAX*0.5;for(let i=0;i<20;i++){const pp=p0+(p1-p0)*(i+0.5)/20;for(let j=0;j<60;j++){const a=-2.4+4.8*j/59;th[j]=a;ph[j]=pp+0.012*Math.sin(a*8+t*4+i);I[j]=0.6+0.4*Math.sin(a*5-t*6+i*0.9);}R.poly(th,ph,60,I,kk,0.006,col,0);}}}
function leadBattle(R,t,gain){const i0=lastNote(t);if(i0<0)return;
  for(let b=0;b<3;b++){const i=i0-b;if(i<0)break;const nt=LN[i],age=t-nt[0];if(age>0.55)break;
    PALD.c[3+b]=rgbHex(HP[HK[nt[4]]][b===0?0:1]);hitRegion(R,t,nt,gain*Math.sqrt(nt[1])*Math.exp(-age/0.15)*(b===0?1.25:0.8),3+b);
    if(b===0){BATTLE.mode=nt[2];BATTLE.side=nt[2]==='side'?nt[3]:nt[3]%2;BATTLE.key=nt[4];}}}
function blendHex(a,b,w){const A=hexRGB(a),Bc=hexRGB(b);return'#'+[0,1,2].map(i=>Math.round(A[i]+(Bc[i]-A[i])*w).toString(16).padStart(2,'0')).join('');}
const PALD={name:'Stacked',c:['#ffd36b','#fff4d6','#e0a83a'],s:'#f2efe6',lensHi:'#141210',lensLo:'#020306'};const ELFLASH={k:0};
const DD=mkD('gold','rand','eq');DD.finGlow=false;DD.palN=3;let DRV={};
function lookD(R,t){const D=DD,d=DRV=drives(t);
  const w=EL.harmony?d.harmony:0;PALD.c=[0,1,2].map(i=>blendHex(PALS.gold.c[i],HARM.c[i],w));PALD.lensHi=w>0.5?HARM.lensHi:'#141210';PALD.s=blendHex('#e6e2d8',HARM.c[1],w*0.85);D.pal=PALD;D.cmode='rand';
  if(EL.bass&&d.bass>0.01){bassWisps(R,t,0.15+0.85*d.bass,ph(CUMB,t)+t*0.05);}
  if(EL.lead)leadBattle(R,t,1.0);
  ELFLASH.k=0;
  let shell=0.13;if(EL.bell&&d.bell>0.01){bellRings(R,t,1,0,true);shell+=0.85*d.bell;}
  return{shell,visor:EL.hats?'eq':'dark',flash:0,treble:EL.hats,pulseGain:EL.kick?1:0};}
const REN=new Ren();
function render(c,D,look,t,now){
  const x=c.getContext('2d'),W=c.width,H=c.height;x.globalCompositeOperation='source-over';x.globalAlpha=1;x.fillStyle='#000';x.fillRect(0,0,W,H);
  const R=REN,yaw=0.22*Math.sin(now*0.17+(D===DA?0:1.7)),pitch=0.05+0.03*Math.sin(now*0.23);
  R.begin(x,W,H,yaw,pitch,D);R.gain=1;
  // aura behind the helmet on big beats
  const bigs=(CTRL.pulse==='off'||(D===DD&&!EL.kick))?[]:recentBig(t,1.4,CTRL.th);
  const aura=bigs.reduce((m,b)=>Math.max(m,b[1]*Math.exp(-(t-b[0])*4.5)),0);
  if(aura>0.02){const g=x.createRadialGradient(W/2,H*0.48,R.S*0.6,W/2,H*0.48,R.S*1.9);const c0=(D.pal.c[0]);g.addColorStop(0,'rgba(0,0,0,0)');
    g.addColorStop(0.45,c0+Math.round(aura*60).toString(16).padStart(2,'0'));g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.fillRect(0,0,W,H);}
  const o=look(R,t);if(CTRL.color==='harmony'&&D!==DC){D.pal=HARM;}
  if(CTRL.visor!=='auto'&&D!==DD)o.visor=CTRL.visor;R.layer=0;R.gain=1;
  drawShell(R,o.shell);drawCollar(R,0.7);const lf=D===DD?ELFLASH.k:0;drawSeams(R,0.7+1.6*lf);drawFin(R,0.9+1.2*lf,t,0,true);
  R.flush(D.pal.c,D.width);fillLens(R,D);
  R.layer=1;D.lensMode=o.visor;const k0=AUD.kick;if(o.visor==='flash'&&D===DA)AUD.kick=Math.max(o.flash,secAt(t)[1]==='Bell intro'?0:k0);
  let sv=null;if(o.treble){sv=[EQ32.slice(),PK32.slice()];const g=0.35+0.65*Math.min(1,AUD.hat*1.4);for(let i=0;i<32;i++){const s=CUES.bins32[16+(i>>1)],v=lerpv(s,t)*gate('Hats',t);EQ32[i]=Math.min(1,v*g*1.15);PK32[i]=Math.max(EQ32[i],PK32[i]*gate('Hats',t));}}
  drawLensLights(R,D,t);AUD.kick=k0;if(sv){EQ32.set(sv[0]);PK32.set(sv[1]);}R.flush(o.visor==='eq'||o.visor==='chroma'?RAINBOW:D.pal.c,D.width);
  R.bloom(D.bloom*(1+0.6*Math.max(AUD.kick,o.flash||0)));
  // pulses that leave the helmet
  if(bigs.length){surf(0,PHL,0);R.P(_S[0],_S[1],_S[2]);const vy=R.sy,cx=R.cx,cy=R.cy-0.06*R.S;x.globalCompositeOperation='lighter';x.lineCap='round';
    bigs.forEach((b,bi)=>{const age=t-b[0],life=1.4,a=Math.pow(Math.max(0,1-age/life),2)*(0.35+0.65*b[1]);if(a<0.01)return;
      const col=(CTRL.color==='harmony'||D===DC?HARM.c:D.pal.c)[bi%3];x.strokeStyle=col;
      if(CTRL.pulse==='halo'||CTRL.pulse==='both')for(let e=0;e<3;e++){const r=R.S*(1.12+age*1.25+e*0.075);x.globalAlpha=a*(1-e*0.3);x.lineWidth=(3.2-e)*R.scale;
        x.beginPath();x.ellipse(cx,cy,r*0.96,r*1.06,0,0,TAU);x.stroke();}
      if(CTRL.pulse==='shock'||CTRL.pulse==='both')for(let e=0;e<2;e++){const r=R.S*(1.05+age*1.7+e*0.1);x.globalAlpha=a*0.9*(1-e*0.4);x.lineWidth=(2.6-e)*R.scale;
        x.beginPath();x.ellipse(cx,vy,r*1.15,r*0.2,0,0,TAU);x.stroke();}});
    x.globalAlpha=1;x.globalCompositeOperation='source-over';}
  return o;
}

/* ================= UI ================= */
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=t=>`${Math.floor(t/60)}:${(t%60).toFixed(1).padStart(4,'0')}`;
const DUR=CUES.dur;
let playing=false,clockT=0,clockAt=0,audio=null;
function now(){return performance.now()/1000;}
function curT(){if(audio)return audio.currentTime;return playing?clockT+(now()-clockAt):clockT;}
function seek(t){t=Math.max(0,Math.min(DUR-0.1,t));if(audio)audio.currentTime=t;clockT=t;clockAt=now();}
function setPlay(p){playing=p;if(audio){p?audio.play().catch(()=>{playing=false;sync();}):audio.pause();}else{clockT=curT();clockAt=now();}sync();}
function sync(){$('play').textContent=playing?'❚❚ Pause':'▶ Play';$('play').classList.toggle('on',playing);}
$('play').onclick=()=>setPlay(!playing);
$('restart').onclick=()=>{seek(0);};
$('file').onchange=e=>{const f=e.target.files&&e.target.files[0];if(!f)return;const t=curT();if(audio){audio.pause();URL.revokeObjectURL(audio.src);}
  audio=new Audio(URL.createObjectURL(f));audio.addEventListener('loadedmetadata',()=>{audio.currentTime=t;});audio.addEventListener('ended',()=>{playing=false;sync();});
  $('srcnote').textContent=`Playing ${f.name} locally. Visuals follow the audio clock.`;setPlay(true);e.target.value='';};
window.addEventListener('keydown',e=>{if(e.code==='Space'&&!/INPUT|BUTTON/.test(document.activeElement.tagName)){e.preventDefault();setPlay(!playing);}});
// jump chips
const JUMP=[['Bell intro',0],['Pickup',13.5],['Beat enters',S1-1],['Full groove',S2-1],['Solo',S3-1.5],['Beat returns',SECS[4][0]-1]];
JUMP.forEach(([n,t])=>{const b=document.createElement('button');b.className='btn';b.textContent=n;b.onclick=()=>{seek(t);if(!playing)setPlay(true);};$('jumps').appendChild(b);});
// The form switch auditions the same score and transport.
$('stackedForm').onchange=e=>{
  $('stackedTitle').textContent=e.target.value==='thomas'?'Thomas · Retro':'D · Stacked';
};
for(const riff of COVERAGE?.auditions || []){
  const button=document.createElement('button');
  button.className='btn sm';
  button.textContent=riff.label+' · '+fmt(riff.start);
  button.onclick=()=>{seek(Math.max(0,riff.start-0.8));if(!playing)setPlay(true);};
  $('riffJumps').appendChild(button);
  $('riffJumps').hidden=false;
}
function renderStacked(t,n,form=$('stackedForm').value){
  if(form==='crest'){render($('cD'),DD,lookD,t,n);return;}
  DRV=drives(t);
  const riff=EL.lead?thomasRiffDrive(t):null;
  if(secAt(t)[1]!=='Solo')DRV.lead=riff?.gain || 0;
  drawThomasRetro($('cD'),t,DRV);
}
// view toggle
[['All three','all'],['A','A'],['B','B'],['C','C']].forEach(([l,v],i)=>{const b=document.createElement('button');b.className='btn'+(i===0?' on':'');b.textContent=l;
  b.onclick=()=>{document.querySelectorAll('#view .btn').forEach(x=>x.classList.toggle('on',x===b));for(const k of['A','B','C'])$('look'+k).hidden=!(v==='all'||v===k);$('stage').classList.toggle('one',v!=='all');sizeAll();};$('view').appendChild(b);});
// global controls
$('cVis').onchange=e=>{CTRL.visor=e.target.value;};$('cCol').onchange=e=>{CTRL.color=e.target.value;};$('cPul').onchange=e=>{CTRL.pulse=e.target.value;thCount();};
$('cTh').oninput=e=>{CTRL.th=e.target.value/100;thCount();};
function thCount(){const n=CTRL.pulse==='off'?0:BB.filter(b=>b[1]>=CTRL.th).length;$('thN').textContent=`${(CTRL.th).toFixed(2)} · ${n} beats pass`;}thCount();
// arrangement view
const LROWS=['Bell','Kick','Hats','Bass','Lead'],LCOL={Bell:'#ffd36b',Kick:'#ff5a7a',Bass:'#ffb13b',Hats:'#cfe0ff',Chords:'#7dffc8',Lead:'#c77dff'};
const LTO={Bell:'flash',Kick:'pulse',Hats:'visor',Bass:'motion',Lead:'trails'};
function elUI(){$('elmap').innerHTML=ELS.map(e=>`<div class="el${EL[e.k]?'':' off'}" id="row_${e.k}"><span class="dot" style="background:${e.c}"></span><div class="nm">${esc(e.name)} → ${esc(e.to.split(':')[0])}<span>${esc(e.to)}</span></div><div class="m"><i id="m_${e.k}" style="background:${e.c}"></i></div><button class="btn sm" data-t="${e.k}">${EL[e.k]?'On':'Off'}</button><button class="btn sm" data-s="${e.k}">Solo</button></div>`).join('');
  $('elmap').querySelectorAll('[data-t]').forEach(b=>b.onclick=()=>{EL[b.dataset.t]=EL[b.dataset.t]?0:1;elUI();});
  $('elmap').querySelectorAll('[data-s]').forEach(b=>b.onclick=()=>{for(const k in EL)if(k!=='harmony')EL[k]=k===b.dataset.s?1:0;elUI();});}
function harmUI(){const b=$('harmT');b.textContent=EL.harmony?'Harmony color: on':'Harmony color: off';b.classList.toggle('on',!!EL.harmony);}
elUI();harmUI();$('harmT').onclick=()=>{EL.harmony=EL.harmony?0:1;harmUI();};$('allOn').onclick=()=>{for(const k in EL)EL[k]=1;elUI();harmUI();};
const NOTE_NAMES=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const ARR={L:96};
function drawArr(t){const c=$('arr');const w=c.clientWidth,h=c.clientHeight;if(!w)return;const dpr=Math.min(2,window.devicePixelRatio||1);
  if(c.width!==Math.round(w*dpr)){c.width=Math.round(w*dpr);c.height=Math.round(h*dpr);}const x=c.getContext('2d');x.setTransform(dpr,0,0,dpr,0,0);x.clearRect(0,0,w,h);
  const nb=CUES.nbars,L=ARR.L,gw=w-L,cw=gw/nb,top=0,lh=(h-26-14)*0.34/5,nh=(h-26-14)*0.66/12,ny=5*lh+14;
  x.font='11px Helvetica, Arial, sans-serif';x.textBaseline='middle';x.textAlign='left';
  LROWS.forEach((r,ri)=>{const arr=CUES.layers[r];x.globalAlpha=1;x.fillStyle='#8b9099';x.fillText(`${r} → ${LTO[r]}`,0,ri*lh+lh/2);x.fillStyle=LCOL[r];
    for(let b=0;b<nb;b++){x.globalAlpha=0.06+0.94*Math.pow(arr[b]||0,1.3);x.fillRect(L+b*cw+0.5,ri*lh+1,cw-1,lh-2);}});
  for(let k=0;k<12;k++){const pc=11-k,arr=CUES.notes[pc],y=ny+k*nh;x.globalAlpha=1;x.fillStyle='#8b9099';x.fillText(NOTE_NAMES[pc],18,y+nh/2);x.fillStyle=RAINBOW[pc];
    for(let b=0;b<nb;b++){x.globalAlpha=0.04+0.96*(arr[b]||0);x.fillRect(L+b*cw+0.5,y+0.5,cw-1,nh-1);}}
  x.globalAlpha=1;x.fillStyle='#8b9099';x.fillText('Notes → color (all elements)',0,ny-7);x.fillText('Loop',0,h-13);
  x.textAlign='center';let prev=-1;CUES.loops.forEach((id,b)=>{x.fillStyle=id===prev?'#4a4e56':'#f2f4f8';if(cw>7)x.fillText(id<26?String.fromCharCode(65+id):'·',L+b*cw+cw/2,h-13);prev=id;});
  SECS.forEach(sx=>{const b=Math.round((sx[0]-T0)/(4*B));x.fillStyle='rgba(255,255,255,.35)';x.fillRect(L+b*cw,0,1,h-24);});
  const pb=(t-T0)/(4*B);x.fillStyle='#fff';x.fillRect(L+Math.max(0,pb)*cw,0,2,h);}
$('arr').addEventListener('click',e=>{const r=$('arr').getBoundingClientRect();const b=Math.max(0,(e.clientX-r.left-ARR.L)/(r.width-ARR.L)*CUES.nbars);seek(T0+b*4*B);if(!playing)setPlay(true);});
// timeline
const SEGC={'Bell intro':'#ffd36b','Beat enters':'#c3d4f2','Full groove':'#8fb0ff','Solo':'#ff6fd8','Beat returns':'#c3d4f2','Full groove II':'#8fb0ff','Breakdown':'#7dffc8','Outro groove':'#8fb0ff','End':'#444'};
(()=>{const tl=$('tl');SECS.forEach((s,i)=>{const a=i===0?0:s[0],b=i+1<SECS.length?SECS[i+1][0]:DUR;const d=document.createElement('div');d.className='seg';
  d.style.cssText=`left:${a/DUR*100}%;width:${(b-a)/DUR*100}%;background:${SEGC[s[1]]||'#666'}`;d.textContent=(b-a)>12?s[1]:'';d.title=`${s[1]} · ${fmt(a)}–${fmt(b)}`;tl.insertBefore(d,$('lvl'));});
  CUES.bells.forEach(b=>{const m=document.createElement('div');m.className='bell';m.style.left=`${b/DUR*100}%`;tl.appendChild(m);});
  $('tend').textContent=fmt(DUR);
  const drag=e=>{const r=tl.getBoundingClientRect();seek((e.clientX-r.left)/r.width*DUR);};let dn=false;
  tl.addEventListener('pointerdown',e=>{dn=true;tl.setPointerCapture(e.pointerId);drag(e);});tl.addEventListener('pointermove',e=>{if(dn)drag(e);});tl.addEventListener('pointerup',()=>dn=false);})();
function drawLvl(){const c=$('lvl'),w=c.clientWidth,h=c.clientHeight;if(!w)return;c.width=w;c.height=h;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,w,h);x.fillStyle='#777';
  for(let i=0;i<w;i++){const t=i/w*DUR,v=lerpv(CUES.level,t);x.fillRect(i,h-v*h,1,v*h);}}
// cards
const CARDS=[
 ['Bell intro',0.31,S1,'1–8','intro',
  'Bare bell strikes, one every 2 bars (8 beats, about 3.9 s), at 0:00.3, 0:04.2, 0:08.1 and 0:12.0. Each one rings out with nothing under it; no kick, no hats. In bar 8 (around 0:13.5) a short pickup builds in the highs, leading into the beat at 0:15.9.',
  ['Whole-helmet flash on each strike: visor flashes, the shell outline blazes and fades, and light rings travel outward from the visor for the full 2 bars. The pickup adds rising sparkle.','Gold Leaf','Strobe flash'],
  ['Silent count-in: the visor scanner makes one pass per bar, and an 8-band ladder lights one band per beat, top to bottom, resetting with each strike.','Ice','Scanner'],
  'The bells are the only events, so each one can own the whole helmet. Gold reads as warm metal, like the bell itself.'],
 ['Beat enters',S1,S2,'9–16','enter',
  'Drums arrive: hats on the 8th notes and a syncopated kick-and-clap figure that repeats every bar. The low end is still light, and the bell phrase keeps its 2-bar cycle underneath.',
  ['Keep the phrase flash at half strength and layer in falling strands that pump on each kick. The visor becomes a step sequencer that plays this bar\'s rhythm.','Gold Leaf','Step sequencer'],
  ['The ladder keeps counting the phrase; hex cells flicker on every hi-hat, and the visor runs the same 16-step rhythm.','Ice','Step sequencer'],
  'This is the repeating pulse you noticed. The visor shows it directly as 16 cells, with the heaviest hits lighting brightest.'],
 ['Full groove',S2,S3,'17–32','groove',
  'The bass and full kick drop in at 0:31.5: low-end energy jumps about 4×. The rhythm keeps the same shape but hits harder, with the strongest hits on beats 1 and 2 and the "and" of 4.',
  ['Add a second layer: rings bloom from the visor on each kick while strands keep pumping. The color shifts to Fire & Ice, graded from the crown down, so the change reads instantly.','Fire & Ice','Step sequencer'],
  ['Full energy: an LED-matrix skin plays the live spectrum, strobe bands fire on the kick, and the visor turns into spectrum bars.','Cyan / Magenta','Spectrum EQ'],
  'The bass arriving is the biggest change before the solo, so it is where the second layer comes in and the color changes.'],
 ['Solo',S3,SECS[4][0],'33–48','solo',
  'At 1:02.7 the kick and bass cut out and a fast lead line takes over, with notes on nearly every 16th (about 3.5 attacks per beat, against about 2.5 in the groove). Separating drum sounds from tonal ones shows the kick at about 6% of its groove level and only light percussion left in the highs, about a third of the groove level. Most of the busy high-end activity is the lead itself.',
  ['Flash once on the cut, drop the kick-driven layers, and switch to fast flowing eddies and particles that follow the lead\'s intensity. The visor becomes an oscilloscope.','Cyan / Magenta','Oscilloscope'],
  ['A 16th-note chase: 16 slices around the head light one after another, matching the solo\'s density. The step sequencer fills edge to edge.','Spectrum','Step sequencer'],
  'With no kick left to follow, the visuals should track the speed and brightness of the lead line instead.'],
];
CARDS.forEach(([name,a,b,bars,key,what,A,Bv,why])=>{const el=document.createElement('div');el.className='card';
  const g=CUES.steps[key].map(w=>`<i style="opacity:${(0.12+w*0.88).toFixed(2)}"></i>`).join('');
  el.innerHTML=`<h3>${esc(name)}<span>${fmt(a)}–${fmt(b)} · bars ${bars}</span></h3><p class="what">${esc(what)}</p>
  <div class="grid16">${g}</div><div class="g16l"><span>1</span><span>2</span><span>3</span><span>4</span></div>
  <div class="rec"><span class="k">A</span><span>${esc(A[0])} <br><b>${esc(A[1])}</b> · <b>${esc(A[2])}</b> visor</span>
  <span class="k">B</span><span>${esc(Bv[0])} <br><b>${esc(Bv[1])}</b> · <b>${esc(Bv[2])}</b> visor</span></div>
  <p class="why">${esc(why)}</p>`;
  const j=document.createElement('button');j.className='btn jump';j.textContent=`▶ Play from ${fmt(Math.max(0,a-1))}`;j.onclick=()=>{seek(Math.max(0,a-1));if(!playing)setPlay(true);window.scrollTo({top:0,behavior:'smooth'});};
  el.appendChild(j);$('cards').appendChild(el);});
$('later').innerHTML=`<p>The 16-cell bars show where the energy lands in an average bar of each section (beats 1–4, four cells each); brighter cells mean stronger hits. After the solo the track repeats its earlier sections, and both looks reuse those settings:</p><ul>
<li>${fmt(SECS[4][0])} Beat returns (bars 49–56): like "Beat enters", with more mids.</li>
<li>${fmt(SECS[5][0])} Full groove II (bars 57–72): like the first groove.</li>
<li>${fmt(SECS[6][0])} Breakdown (bars 73–88): no drums, mids only; slow contours and a scanning visor.</li>
<li>${fmt(SECS[7][0])} Outro groove (bars 89–104): bass returns without hats, then it ends at ${fmt(SECS[8][0])}.</li></ul>`;

function sizeAll(){for(const id of['cA','cB','cC','cD']){const c=$(id),css=c.clientWidth||400,w=Math.round(css*Math.min(window.devicePixelRatio||1,1.6));if(c.width!==w){c.width=w;c.height=w;}}drawLvl();}
window.addEventListener('resize',sizeAll);requestAnimationFrame(sizeAll);
function loop(){
  const t=curT(),n=now();setAudio(t);
  if(!$('lookA').hidden){render($('cA'),DA,lookA,t,n);}
  if(!$('lookB').hidden){render($('cB'),DB,lookB,t,n);}
  renderStacked(t,n);
  ELS.forEach(e=>{const m=document.getElementById('m_'+e.k);if(m)m.style.width=(EL[e.k]?Math.min(1,DRV[e.k]||0)*100:0)+'%';});
  if(!$('lookC').hidden){render($('cC'),DC,lookC,t,n);}
  drawArr(t);
  const s=secAt(t);$('clock').textContent=`${fmt(t)} · bar ${Math.max(1,bar(t))} · ${s[1]}`;
  $('nowA').textContent=`${DA.pal.name} · ${s[1]}`;$('nowB').textContent=`${DB.pal.name} · ${s[1]}`;$('nowC').textContent=`Harmony colors · ${s[1]}`;$('nowD').textContent=(ELS.filter(e=>EL[e.k]&&(DRV[e.k]||0)>0.05).map(e=>e.name).join(' + ')||'—')+((DRV.lead||0)>0.05&&EL.lead&&$('stackedForm').value==='crest'?` · lead ${BATTLE.mode==='lr'?(BATTLE.side?'right':'left'):BATTLE.mode==='ud'?(BATTLE.side?'down':'up'):'sideways '+(BATTLE.side%12+1)} · ${HK[BATTLE.key]} color`:'');
  if($('stackedForm').value==='thomas'){
    const riff=EL.lead?thomasRiffDrive(t):null;
    $('nowD').textContent=riff?.label || s[1];
  }
  $('ph').style.left=`${t/DUR*100}%`;
  if(!audio&&playing&&t>=DUR-0.1){playing=false;clockT=0;sync();}
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
window.__seek=seek;window.__render=(id,t,form)=>{setAudio(t);if(id==='cD'){renderStacked(t,t,form);return;}const m={cA:[DA,lookA],cB:[DB,lookB],cC:[DC,lookC],cD:[DD,lookD]}[id];render(document.getElementById(id),m[0],m[1],t,t);};window.__EL=EL;
}
</script>
</body>
</html>
