/* ================= math / noise ================= */
const PI=Math.PI, TAU=PI*2;
const PHIMAX=0.80*PI;           // chin cut
let EQ32=new Float32Array(32),PK32=new Float32Array(32),CH12=new Float32Array(12),PK12=new Float32Array(12);
let SEQ=[1,.25,.6,.4,.8,.3,.75,.3,.5,.35,.6,.3,.8,.3,.5,.25];
const VT=1.2; // chevron visor half-span (theta)
function vC(th){const a=Math.min(1,Math.abs(th)/VT);return 1.30+0.27*(1-a);}
function vH(th){const a=Math.min(1,Math.abs(th)/VT);return 0.155*(1-0.75*a*a);}
const PHL=vC(0);
const clamp=(x,a,b)=>x<a?a:x>b?b:x;
function smooth(a,b,x){x=(x-a)/(b-a);x=x<0?0:x>1?1:x;return x*x*(3-2*x);}
function fract(x){return x-Math.floor(x);}
function wrap(t){t=(t+PI)%TAU;if(t<0)t+=TAU;return t-PI;}
function lensD(th,ph){const a=Math.abs(th)/VT;if(a>1.25)return 9;const v=(ph-vC(th))/vH(th);return v*v+Math.pow(a,8);}
function RNG(seed){let s=seed>>>0||1;const f=()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
  return{f,range:(a,b)=>a+(b-a)*f(),int:(a,b)=>a+Math.floor(f()*(b-a+1)),chance:p=>f()<p,pick:a=>a[Math.floor(f()*a.length)],
  norm:()=>{let u=f()||1e-9,v=f();return Math.sqrt(-2*Math.log(u))*Math.cos(TAU*v);},
  wpick:(o)=>{let tot=0;for(const k in o)tot+=o[k];let x=f()*tot;for(const k in o){x-=o[k];if(x<=0)return k;}return Object.keys(o)[0];}};}
const PERM=new Uint8Array(512), VAL=new Float32Array(256);
(()=>{const r=RNG(1847);const p=[...Array(256).keys()];for(let i=255;i>0;i--){const j=Math.floor(r.f()*(i+1));[p[i],p[j]]=[p[j],p[i]];}
  for(let i=0;i<512;i++)PERM[i]=p[i&255];for(let i=0;i<256;i++)VAL[i]=r.f()*2-1;})();
function noise3(x,y,z){
  const X=Math.floor(x),Y=Math.floor(y),Z=Math.floor(z);x-=X;y-=Y;z-=Z;
  const u=x*x*(3-2*x),v=y*y*(3-2*y),w=z*z*(3-2*z);
  const A=X&255,B=Y&255,C=Z&255,A1=(A+1)&255,B1=(B+1)&255,C1=(C+1)&255;
  const pa=PERM[A],pa1=PERM[A1];
  const aa=PERM[pa+B],ab=PERM[pa+B1],ba=PERM[pa1+B],bb=PERM[pa1+B1];
  const x00=VAL[PERM[aa+C]]+u*(VAL[PERM[ba+C]]-VAL[PERM[aa+C]]);
  const x10=VAL[PERM[ab+C]]+u*(VAL[PERM[bb+C]]-VAL[PERM[ab+C]]);
  const x01=VAL[PERM[aa+C1]]+u*(VAL[PERM[ba+C1]]-VAL[PERM[aa+C1]]);
  const x11=VAL[PERM[ab+C1]]+u*(VAL[PERM[bb+C1]]-VAL[PERM[ab+C1]]);
  const y0=x00+v*(x10-x00),y1=x01+v*(x11-x01);
  return y0+w*(y1-y0);
}
function hashI(a,b){let h=Math.imul(a|0,374761393)^Math.imul(b|0,668265263);h=Math.imul(h^h>>>13,1274126177);h^=h>>>16;return(h>>>0)/4294967296;}

/* ================= helmet surface ================= */
// Original "Crest" helmet: egg dome, single round lens, crest fin, ring collar.
const _S=new Float64Array(6);
function surf(th,ph,inf){
  const sp=Math.sin(ph),cp=Math.cos(ph),st=Math.sin(th),ct=Math.cos(th);
  const s=1-0.2*smooth(0.5*PI,PHIMAX,ph);
  const sq=1+0.8*smooth(0.42*PI,PHIMAX,ph); // squarer jaw toward the chin
  const ex=Math.sign(st)*Math.pow(Math.abs(st),1/sq), ez=Math.sign(ct)*Math.pow(Math.abs(ct),1/sq);
  const r=1+inf, ax=0.98*s, ay=1.04, az=1.02*s;
  const x=ax*sp*ex*r, y=(cp>0?ay*cp*0.92:ay*cp)*r+0.05, z=az*sp*ez*r;
  let nx=sp*st/ax, ny=cp/ay, nz=sp*ct/az;const l=Math.hypot(nx,ny,nz)||1;
  _S[0]=x;_S[1]=y;_S[2]=z;_S[3]=nx/l;_S[4]=ny/l;_S[5]=nz/l;
}
function dirToParam(x,y,z,out){out[0]=Math.atan2(x,z);out[1]=Math.acos(clamp(y,-1,1));}
function paramDir(th,ph){const s=Math.sin(ph);return[s*Math.sin(th),Math.cos(ph),s*Math.cos(th)];}

/* ================= palettes ================= */
const PALS={
  ice:{name:'Ice',c:['#eef4ff','#c3d4f2','#9cb4e2'],s:'#dbe6fb'},
  mono:{name:'Mono',c:['#ffffff','#dedfe4','#b9bcc6'],s:'#ececf2'},
  cyanmag:{name:'Cyan / Magenta',c:['#4fe6ff','#ff4fd8','#a77bff'],s:'#d4ecff'},
  amber:{name:'Amber',c:['#ffb347','#ffd683','#ff7b2e'],s:'#ffe4bf'},
  laser:{name:'Laser Green',c:['#39ff88','#b8ff5c','#2de0c4'],s:'#cfffe4'},
  red:{name:'Red Alert',c:['#ff3b3b','#ff7d5c','#ff2a6d'],s:'#ffd6d2'},
  uv:{name:'Ultraviolet',c:['#8a5cff','#c77dff','#5c7cff'],s:'#e3d8ff'},
  rgb:{name:'Spectrum',c:['#ff3b6b','#ffb13b','#e8ff3b','#3bff8a','#3bd0ff','#9a6bff'],s:'#f0f0ff'},
  sunset:{name:'Sunset',c:['#ff6b9a','#ffa25c','#ffd36b'],s:'#ffe8dd'},
  teal:{name:'Deep Teal',c:['#3fffd8','#7ab8ff','#e6fbff'],s:'#d8fff7'},
  gold:{name:'Gold Leaf',c:['#ffd36b','#fff4d6','#e0a83a'],s:'#fff1cf'},
  blood:{name:'Blood Orange',c:['#ff2d2d','#ff8a2a','#ffd0a0'],s:'#ffd9cc'},
  mint:{name:'Mint / Rose',c:['#7dffc8','#ff8fc8','#e9fff6'],s:'#e9fff3'},
  fireice:{name:'Fire & Ice',c:['#dfeaff','#9fc0ff','#ff3d3d'],s:'#e4ecff'},
  acid:{name:'Acid',c:['#d4ff2a','#ff2ad4','#2affea'],s:'#f2ffd0'},
};
function hexRGB(h){const n=parseInt(h.slice(1),16);return[n>>16&255,n>>8&255,n&255];}
for(const k in PALS){const p=PALS[k];const [r,g,b]=hexRGB(p.c[0]);
  p.lensHi=`rgb(${10+r*.07|0},${14+g*.07|0},${22+b*.08|0})`; p.lensLo='#020306';}

/* ================= renderer ================= */
const NB=8;
class Ren{
  constructor(){
    this.th=new Float64Array(1200);this.ph=new Float64Array(1200);this.I=new Float64Array(1200);this.infA=new Float64Array(1200);
    this.b1=document.createElement('canvas');this.b2=document.createElement('canvas');
    this.x1=this.b1.getContext('2d');this.x2=this.b2.getContext('2d');
  }
  begin(ctx,W,H,yaw,pitch,D){
    this.ctx=ctx;this.W=W;this.H=H;this.D=D;
    this.cyw=Math.cos(yaw);this.syw=Math.sin(yaw);this.cpt=Math.cos(pitch);this.spt=Math.sin(pitch);
    this.S=H*0.31*(D.zoom||1);this.cx=W/2;this.cy=H*0.5+(D.zoom>1?(D.focusY||0)*this.S:0);this.gain=1;this.Dz=5.2;
    this.back=D.back;this.lensOver=D.lensOver;this.scale=H/520;
    this.L=[this.mkLayer(),this.mkLayer()];this.layer=0;
  }
  mkLayer(){return{p:new Array(14*NB).fill(null),d:new Array(14*NB).fill(null),ex:new Float64Array(14*NB).fill(NaN),ey:new Float64Array(14*NB).fill(NaN)};}
  P(x,y,z,nx,ny,nz){
    const x1=x*this.cyw+z*this.syw, z1=-x*this.syw+z*this.cyw;
    const y2=y*this.cpt-z1*this.spt, z2=y*this.spt+z1*this.cpt;
    const k=this.Dz/(this.Dz-z2)*this.S;
    this.sx=this.cx+x1*k;this.sy=this.cy-y2*k;this.z=z2;
    if(nx!==undefined){
      const n1=nx*this.cyw+nz*this.syw, nz1=-nx*this.syw+nz*this.cyw;
      const ny2=ny*this.cpt-nz1*this.spt, nz2=ny*this.spt+nz1*this.cpt;
      let vx=-x1,vy=-y2,vz=this.Dz-z2;const l=Math.hypot(vx,vy,vz);
      this.f=(n1*vx+ny2*vy+nz2*vz)/l;
    }
  }
  fa(f){return f>0?Math.min(1,0.22+f*1.6):(f>-0.5?this.back*(1+f*2):0);}
  _path(col,b,dots){const L=this.L[this.layer],i=col*NB+b,arr=dots?L.d:L.p;return arr[i]||(arr[i]=new Path2D());}
  _seg(col,a,x0,y0,x1,y1){
    if(a<0.012)return;const b=Math.min(NB-1,(a*NB)|0),L=this.L[this.layer],i=col*NB+b;
    const p=L.p[i]||(L.p[i]=new Path2D());
    if(L.ex[i]!==x0||L.ey[i]!==y0)p.moveTo(x0,y0);
    p.lineTo(x1,y1);L.ex[i]=x1;L.ey[i]=y1;
  }
  // mode 0: clip at lens, 1: no lens clip, 2: fresnel rim shell
  poly(th,ph,n,I,k,inf,col,mode,infA){
    let pa=0,psx=0,psy=0;
    for(let i=0;i<n;i++){
      const t=wrap(th[i]),p=ph[i];
      const pc=p<0.002?0.002:p>PHIMAX?PHIMAX:p;
      surf(t,pc,infA?infA[i]:inf);
      this.P(_S[0],_S[1],_S[2],_S[3],_S[4],_S[5]);
      let a;
      if(mode===2){const f=this.f;a=f>-0.12?Math.pow(1-Math.abs(f),3):0;}
      else a=this.fa(this.f);
      if(p>PHIMAX+0.002||p<0)a=0;
      if(mode===0){const d=lensD(t,pc);if(d<1.14)a*=this.lensOver+(1-this.lensOver)*smooth(1.0,1.14,d);}
      a*=k*(I?I[i]:1)*this.gain;
      const sx=this.sx,sy=this.sy;
      if(i>0)this._seg(col,(a+pa)*0.5,psx,psy,sx,sy);
      pa=a;psx=sx;psy=sy;
    }
  }
  dot(th,ph,k,inf,col,mode,r){
    if(ph<0||ph>PHIMAX)return;const t=wrap(th);
    surf(t,ph,inf);this.P(_S[0],_S[1],_S[2],_S[3],_S[4],_S[5]);
    let a=this.fa(this.f)*k*this.gain;
    if(mode===0){const d=lensD(t,ph);if(d<1.14)a*=this.lensOver+(1-this.lensOver)*smooth(1.0,1.14,d);}
    if(a<0.02)return;const b=Math.min(NB-1,(a*NB)|0);
    const rr=r*this.scale;this._path(col,b,true).rect(this.sx-rr,this.sy-rr,rr*2,rr*2);
  }
  line3(x0,y0,z0,x1,y1,z1,k0,k1,col,steps){
    steps=steps||1;let px=0,py=0,pk=0;
    for(let i=0;i<=steps;i++){const u=i/steps;
      this.P(x0+(x1-x0)*u,y0+(y1-y0)*u,z0+(z1-z0)*u);
      const kk=(k0+(k1-k0)*u)*this.gain;
      if(i>0)this._seg(col,(kk+pk)*0.5,px,py,this.sx,this.sy);
      px=this.sx;py=this.sy;pk=kk;}
  }
  flush(cols,w){
    const ctx=this.ctx,L=this.L[this.layer];ctx.globalCompositeOperation='lighter';ctx.lineCap='round';ctx.lineJoin='round';
    for(let c=0;c<14;c++){
      const color=c===STR?this.D.pal.s:cols[c%cols.length];
      ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=(c===STR?0.85:w)*this.scale;
      for(let b=0;b<NB;b++){const i=c*NB+b;
        if(L.p[i]){ctx.globalAlpha=(b+0.6)/NB;ctx.stroke(L.p[i]);}
        if(L.d[i]){ctx.globalAlpha=(b+0.6)/NB;ctx.fill(L.d[i]);}
      }
    }
    ctx.globalAlpha=1;
  }
  bloom(str){
    const W=this.W,H=this.H,w1=Math.max(8,W>>2),h1=Math.max(8,H>>2),w2=Math.max(4,W>>3),h2=Math.max(4,H>>3);
    if(this.b1.width!==w1){this.b1.width=w1;this.b1.height=h1;}
    if(this.b2.width!==w2){this.b2.width=w2;this.b2.height=h2;}
    const x1=this.x1,x2=this.x2,ctx=this.ctx;
    x1.globalCompositeOperation='copy';x1.drawImage(ctx.canvas,0,0,w1,h1);
    x2.globalCompositeOperation='copy';x2.drawImage(this.b1,0,0,w2,h2);
    ctx.globalCompositeOperation='lighter';ctx.imageSmoothingEnabled=true;
    ctx.globalAlpha=0.32*str;ctx.drawImage(this.b1,0,0,W,H);
    ctx.globalAlpha=0.42*str;ctx.drawImage(this.b2,0,0,W,H);
    ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
  }
}

/* ================= structure: shell, crest fin, lens, collar, vents ================= */
const STR=13; // structure colour slot
function drawShell(R,k){
  const th=R.th,ph=R.ph;if(k<=0)return;
  for(let i=0;i<36;i++){const t0=-PI+TAU*i/36;for(let j=0;j<26;j++){th[j]=t0;ph[j]=0.02+(PHIMAX-0.02)*j/25;}R.poly(th,ph,26,null,k,0,STR,2);}
  for(let i=1;i<12;i++){const p0=PHIMAX*i/12;for(let j=0;j<60;j++){th[j]=-PI+TAU*j/59;ph[j]=p0;}R.poly(th,ph,60,null,k*0.8,0,STR,2);}
}
function finPoint(s,hk){ // low centre ridge: s in [-1,1], -1 forehead ... +1 back
  const front=s<0, ph=front?(-s)*0.30*PI+0.003:s*0.62*PI+0.003, th=front?0:PI;
  surf(th,ph,0);
  const h=0.085*Math.pow(Math.sin(PI*(s+1)/2),0.6)*hk;
  return[_S[0]+_S[3]*h,_S[1]+_S[4]*h,_S[2]+_S[5]*h,_S[3],_S[4],_S[5]];
}
function drawFin(R,k,t,col,glow){
  const N=34,base=[],top=[];
  for(let i=0;i<N;i++){const s=-1+2*i/(N-1);base.push(finPoint(s,0));top.push(finPoint(s,1));}
  const vis=p=>{R.P(p[0],p[1],p[2],p[3],p[4],p[5]);return R.f>-0.25?1:0.1;};
  for(const arr of[top,base])for(let i=1;i<N;i++){const a=arr[i-1],b=arr[i],v=Math.min(vis(a),vis(b));
    const g=glow?0.4+0.6*Math.pow(0.5+0.5*Math.sin(i*0.5-t*4),3):1;
    R.line3(a[0],a[1],a[2],b[0],b[1],b[2],k*v*g,k*v*g,arr===top&&glow?col:STR,1);}
  for(let i=2;i<N-1;i+=3){const a=base[i],b=top[i],v=vis(a);R.line3(a[0],a[1],a[2],b[0],b[1],b[2],k*0.5*v,k*0.5*v,STR,1);}
}
function drawCollar(R,k){
  const rings=[[-0.84,0.46,0.49],[-0.92,0.5,0.53],[-0.99,0.53,0.56]];
  rings.forEach(([y,rx,rz],ri)=>{let px=0,py=0,pa=0;
    for(let j=0;j<=72;j++){const a=TAU*j/72,c=Math.cos(a),s=Math.sin(a);R.P(rx*s,y,rz*c,s,0.3,c);const al=R.fa(R.f)*k*(ri===2?1:0.7);
      if(j>0)R._seg(STR,(al+pa)/2,px,py,R.sx,R.sy);px=R.sx;py=R.sy;pa=al;}});
  for(let j=0;j<36;j++){const a=TAU*j/36,c=Math.cos(a),s=Math.sin(a);R.P(0.46*s,-0.84,0.49*c,s,0.3,c);const al=R.fa(R.f)*k*0.4;
    R.line3(0.46*s,-0.84,0.49*c,0.53*s,-0.99,0.56*c,al,al,STR,1);}
}
function drawSeams(R,k){
  const th=R.th,ph=R.ph;
  // jaw ribs under the visor
  for(let i=0;i<9;i++){const a=-0.8+1.6*i/8;const p0=vC(a)+vH(a)+0.07;for(let j=0;j<10;j++){th[j]=a*(1+0.08*j/9);ph[j]=p0+(PHIMAX-0.04-p0)*j/9;}R.poly(th,ph,10,null,k*0.55,0.004,STR,1);}
  for(const sd of[-1,1]){
    // cheek seam from visor tip down to the jaw
    for(let j=0;j<12;j++){const u=j/11;th[j]=sd*(VT+0.06-0.3*u);ph[j]=vC(VT)+u*(PHIMAX-0.03-vC(VT));}R.poly(th,ph,12,null,k,0.004,STR,1);
    // brow line sweeping back from the visor tip
    for(let j=0;j<14;j++){const u=j/13;th[j]=sd*(VT+0.04+u*1.1);ph[j]=vC(VT)-vH(VT)-0.03-0.18*Math.sin(u*PI*0.5);}R.poly(th,ph,14,null,k*0.8,0.004,STR,1);
  }
}
function visorPt(u,v){const th=u*VT;return[th,vC(th)+v*vH(th)];}
function fillLens(R,D){
  surf(0,PHL,0);R.P(_S[0],_S[1],_S[2],_S[3],_S[4],_S[5]);if(R.f<-0.1)return;
  const ctx=R.ctx;ctx.globalCompositeOperation='source-over';
  const path=new Path2D();let miny=1e9,maxy=-1e9,minx=1e9;let first=true;
  const add=(u,v)=>{const[a,b]=visorPt(u,v);surf(a,b,0.006);R.P(_S[0],_S[1],_S[2],_S[3],_S[4],_S[5]);
    first?path.moveTo(R.sx,R.sy):path.lineTo(R.sx,R.sy);first=false;miny=Math.min(miny,R.sy);maxy=Math.max(maxy,R.sy);minx=Math.min(minx,R.sx);};
  for(let j=0;j<=48;j++)add(-1+2*j/48,-1);for(let j=48;j>=0;j--)add(-1+2*j/48,1);path.closePath();
  const g=ctx.createLinearGradient(minx,miny,minx+(maxy-miny)*0.6,maxy);
  g.addColorStop(0,D.pal.lensHi);g.addColorStop(0.5,'#05080e');g.addColorStop(1,D.pal.lensLo);
  ctx.globalAlpha=0.92;ctx.fillStyle=g;ctx.fill(path);ctx.globalAlpha=1;
}
function drawLensLights(R,D,t){
  const th=R.th,ph=R.ph,I=R.I,mode=D.lensMode,nc=D.pal.c.length;
  const line=(n,f,k,col)=>{for(let j=0;j<n;j++){const q=f(j/(n-1));th[j]=q[0];ph[j]=q[1];I[j]=q.length>2?q[2]:1;}R.poly(th,ph,n,I,k,0.009,col,1);};
  line(60,u=>visorPt(u*2-1,-1),0.85,STR);line(60,u=>visorPt(u*2-1,1),0.85,STR);
  line(4,u=>visorPt(-1,u*2-1),0.85,STR);line(4,u=>visorPt(1,u*2-1),0.85,STR);
  line(60,u=>{const a=(u*2-1)*VT*1.04;return[a,vC(a)-vH(a)*1.3-0.015];},0.35,STR);
  line(60,u=>{const a=(u*2-1)*VT*1.04;return[a,vC(a)+vH(a)*1.3+0.015];},0.35,STR);
  line(14,u=>{const q=visorPt(-0.9+0.62*u,-0.66);q.push(Math.sin(PI*u));return q;},0.55,STR);
  line(8,u=>{const q=visorPt(0.22+0.22*u,-0.7);q.push(Math.sin(PI*u));return q;},0.3,STR);
  const beat=AUD.beat;
  if(mode==='scan'){const pos=Math.sin(AUD.beat*PI/2)*0.9;for(let k=0;k<7;k++){const v=-0.75+1.5*k/6;line(40,u=>visorPt(u*1.9-0.95,v),0.15+0.85*Math.exp(-Math.pow((v-pos)*3,2)),k%nc);}}
  else if(mode==='bars'){for(let k=0;k<21;k++){const u0=-0.9+1.8*k/20,h=0.06+0.9*AUD.bins[Math.floor(k/21*40)];line(6,u=>visorPt(u0,0.82-1.64*h*u),0.85,k%nc);}}
  else if(mode==='sweep'){const x=Math.sin(AUD.beat*PI/2)*0.85,dir=Math.cos(AUD.beat*PI/2)>0?1:-1;for(let i=0;i<7;i++){const xx=x-dir*i*0.045;if(Math.abs(xx)>0.95)continue;line(6,u=>visorPt(xx,-0.8+1.6*u),Math.pow(0.7,i),i===0?0:1%nc);}}
  else if(mode==='dots'){for(let i=0;i<54;i++){const u=hashI(i,3)*1.8-0.9+0.05*Math.sin(t*0.6+i),v=hashI(i,7)*1.5-0.75;const q=visorPt(u,v);R.dot(q[0],q[1],(0.25+0.75*Math.pow(0.5+0.5*Math.sin(t*3+i),2))*(0.35+0.9*AUD.hat),0.009,i%nc,1,1.2);}}
  else if(mode==='pulse'){const env=AUD.kick;for(let k=0;k<5;k++){const v=-0.7+1.4*k/4;line(40,u=>visorPt(u*1.9-0.95,v),0.1+0.8*env*(k===2?1:0.6),k%nc);}}
  else if(mode==='eq'||mode==='chroma'){const N=mode==='eq'?32:12,V=mode==='eq'?EQ32:CH12,PK=mode==='eq'?PK32:PK12,SEG=9,hw=mode==='eq'?0.021:0.055;
    for(let i=0;i<N;i++){const u0=-0.93+1.86*(i+0.5)/N,lit=Math.round(V[i]*SEG),pk=Math.min(SEG-1,Math.floor(PK[i]*SEG)),col=mode==='eq'?Math.floor(i*12/N):i;
      for(let j=0;j<SEG;j++){const v=0.8-1.6*(j+0.5)/SEG,on=j<lit,cap=j===pk&&PK[i]>0.06;const k=cap?0.95:on?0.92:0.06,c=cap?STR:col;
        for(const dv of[-0.045,0,0.045])line(2,u=>visorPt(u0-hw+2*hw*u,v+dv),k,c);}}}
  else if(mode==='seq'){const st=Math.floor(AUD.beat*4)%16;for(let i=0;i<16;i++){const u0=-0.9+1.8*(i+0.5)/16,age=(st-i+16)%16,w=SEQ[i];
    const k=0.07+(age===0?0.9:0.75*w*Math.exp(-age*0.55));line(5,u=>visorPt(u0-0.025,-0.55+1.1*u),k,i%nc);line(5,u=>visorPt(u0+0.025,-0.55+1.1*u),k*0.8,i%nc);}}
  else if(mode==='vu'){const L=Math.min(1,AUD.level*1.1+AUD.kick*0.15);for(let sd=-1;sd<=1;sd+=2)for(let k=0;k<10;k++){const u0=sd*(0.06+0.088*k),on=k/10<L;line(5,u=>visorPt(u0,-0.62+1.24*u),on?0.95:0.08,Math.min(nc-1,Math.floor(k/10*nc)));}}
  else if(mode==='flash'){const e=AUD.kick;for(let k=0;k<9;k++){const v=-0.84+1.68*k/8;line(40,u=>visorPt(u*1.96-0.98,v),0.05+0.95*e,k%nc);}}
  else if(mode==='chevron'){for(let k=0;k<5;k++){const q=fract(k/5+AUD.beat/2),v=-0.85+1.7*q;line(40,u=>visorPt(u*1.9-0.95,v),Math.sin(q*PI)*(0.4+0.6*AUD.level),k%nc);}}
  else if(mode==='wave'){for(let c=0;c<2;c++)line(96,u=>{const x=u*1.9-0.95,w=AUD.wave[Math.floor(u*127)]*0.85*(1-Math.pow(Math.abs(x),6));return visorPt(x,Math.max(-0.9,Math.min(0.9,w))+c*0.06);},c?0.35:0.95,c%nc);}
}
/* ================= pattern families ================= */
function colPick(D,c,th,ph,t){const n=D.palN||D.pal.c.length;
  switch(D.cmode){case'mono':return 0;case'sweep':return Math.floor(fract(th/TAU+0.5+t*0.06)*n)%n;case'height':return Math.min(n-1,Math.floor(ph/PHIMAX*n));default:return Math.floor(c*n)%n;}}

function makeField(r){
  const V=[],nv=r.int(2,6);
  for(let i=0;i<nv;i++)V.push({th:r.range(-1.5,1.5),ph:r.range(0.18*PI,0.72*PI),s:r.range(1.4,3.2)*(r.chance(.5)?1:-1),rad:r.range(0.18,0.42)});
  const down=r.range(0.25,0.9),nz=r.range(0.1,0.9),nf=r.range(0.8,2.0);
  return(th,ph,out)=>{
    const sp=Math.max(Math.sin(ph),0.2);
    let vt=nz*noise3(Math.cos(th)*nf+11,Math.sin(th)*nf,ph*nf*1.5),vp=down+nz*0.5*noise3(Math.cos(th)*nf-5,Math.sin(th)*nf+3,ph*nf*1.5);
    for(const v of V){const dt=wrap(th-v.th)*sp,dp=ph-v.ph,g=v.s*Math.exp(-(dt*dt+dp*dp)/(v.rad*v.rad));vt+=-dp*g/v.rad;vp+=dt*g/v.rad;}
    out[0]=vt;out[1]=vp;
  };
}
function streamlines(r,field,n,steps,h){
  const lines=[],o=[0,0];
  for(let s=0;s<n;s++){
    const t0=r.range(-2.0,2.0),p0=r.range(0.04,PHIMAX-0.04);
    const fw=[],bw=[];
    for(const dir of[1,-1]){let t=t0,p=p0;const arr=dir>0?fw:bw;
      for(let k=0;k<steps;k++){field(t,p,o);const sp=Math.max(Math.sin(p),0.2),m=Math.hypot(o[0],o[1])||1;
        t+=dir*o[0]/m*h/sp;p+=dir*o[1]/m*h;if(p<0.02||p>PHIMAX)break;arr.push(t,p);}}
    const pts=[];for(let i=bw.length-2;i>=0;i-=2)pts.push(bw[i],bw[i+1]);pts.push(t0,p0);for(let i=0;i<fw.length;i+=2)pts.push(fw[i],fw[i+1]);
    if(pts.length>=16)lines.push({p:Float32Array.from(pts),ph:r.range(0,TAU),c:r.f(),sp:r.range(0.6,1.4)});
  }
  return lines;
}

const FAM={
strands(r,D){
  const N=r.int(110,230),M=34,amp=r.range(0.12,0.55),fr=r.range(0.8,2.6),sp=r.range(0.15,0.5);
  const clump=r.chance(0.35)?r.int(9,22):0,fly=r.chance(0.3)?r.range(0.15,0.45):0,flow=r.chance(0.55),part=r.chance(0.25);
  const S=[];for(let i=0;i<N;i++){let t0;
    if(clump){const b=r.int(0,clump-1);t0=-PI+(b+0.5)/clump*TAU+r.norm()*0.055;}
    else if(part){t0=r.chance(.5)?r.range(0.15,PI):r.range(-PI,-0.15);} else t0=r.range(-PI,PI);
    S.push({t0,p0:r.range(0,0.1),p1:PHIMAX*r.range(0.75,1.0),b:r.range(0.5,1),c:r.f(),fly:fly&&r.chance(0.35),sd:r.range(0,50)});}
  return{draw(R,t){const th=R.th,ph=R.ph,I=R.I,inf=R.infA;
    for(const s of S){const ct=Math.cos(s.t0)*fr,st=Math.sin(s.t0)*fr;
      for(let j=0;j<M;j++){const u=j/(M-1),p=s.p0+(s.p1-s.p0)*u;
        th[j]=s.t0+amp*(1+AUD.bass*0.7)*Math.pow(u,0.7)*2*noise3(ct+t*sp,st,p*fr*1.4)+0.025*Math.sin(p*9+s.sd+t);ph[j]=p;
        I[j]=s.b*(1-0.85*smooth(0.7,1,u))*(flow?0.5+0.5*Math.sin(p*7-t*2.2+s.sd):1);
        inf[j]=0.004+(s.fly?Math.pow(smooth(0.55,1,u),2)*fly:0);}
      R.poly(th,ph,M,I,1,0,colPick(D,s.c,s.t0,0,t),0,inf);}}};
},
contours(r,D){
  const K=r.int(48,92),M=96,amp=r.range(0.03,0.15),fr=r.range(0.8,2.2),sp=r.range(0.1,0.4);
  const gap=r.chance(0.6)?r.range(-0.15,0.2):-9,tilt=r.chance(0.35)?r.range(-0.22,0.22):0;
  const vort=r.chance(0.45)?{th:r.range(-1.1,1.1),ph:r.range(0.2*PI,0.62*PI),s:r.range(0.05,0.14),r:r.range(0.25,0.5),f:r.range(8,16)}:null;
  return{draw(R,t){const th=R.th,ph=R.ph,I=R.I;
    for(let k=0;k<K;k++){const base=0.04+(PHIMAX-0.06)*k/(K-1);
      for(let j=0;j<M;j++){const a=-PI+TAU*j/(M-1),ca=Math.cos(a),sa=Math.sin(a);
        let p=base+amp*(1+AUD.bass)*noise3(ca*fr+t*sp,sa*fr,base*fr*1.5)+tilt*Math.sin(a+t*0.2)*Math.sin(base);
        if(vort){const dt=wrap(a-vort.th)*Math.sin(base),dp=base-vort.ph,d=Math.hypot(dt,dp);p+=vort.s*Math.exp(-d*d/(vort.r*vort.r))*Math.sin(d*vort.f-t*1.6);}
        th[j]=a;ph[j]=p;
        I[j]=(gap>-9?smooth(gap-0.05,gap+0.05,noise3(ca*2.5+7,sa*2.5-t*0.15,base*6)):1)*(0.7+0.3*Math.sin(base*22-t*1.5));}
      R.poly(th,ph,M,I,0.95,0.004,colPick(D,k/K,0,base,t),0);}}};
},
weave(r,D){
  const N=r.int(36,78),M=44,twist=r.range(1.2,4.2),sp=r.range(0.05,0.25),wob=r.range(0,0.07),fams=r.chance(0.3)?3:2;
  return{draw(R,t){const th=R.th,ph=R.ph,I=R.I;
    for(let f=0;f<fams;f++){const dir=f===0?1:f===1?-1:0;
      for(let i=0;i<N;i++){const t0=-PI+TAU*i/N;
        for(let j=0;j<M;j++){const u=j/(M-1),p=0.02+u*(PHIMAX-0.02);
          th[j]=t0+(dir?dir*(twist*u+t*sp):t*sp*0.5)+wob*Math.sin(p*8+t0*5+t);ph[j]=p;
          I[j]=0.6+0.4*Math.sin(u*10-t*2*(dir||1)+i);}
        R.poly(th,ph,M,I,0.8,0.004,colPick(D,f/fams,t0,0,t),0);}}}};
},
eddies(r,D){
  const L=streamlines(r,makeField(r),r.int(150,250),60,0.02),sp=r.range(0.6,1.6),pw=r.range(1,3),rot=r.chance(.3)?r.range(-0.15,0.15):0;
  return{draw(R,t){const th=R.th,ph=R.ph,I=R.I;
    for(const l of L){const n=Math.min(l.p.length/2,1100);
      for(let j=0;j<n;j++){th[j]=l.p[2*j]+rot*t;ph[j]=l.p[2*j+1];I[j]=0.35+0.65*Math.pow(0.5+0.5*Math.sin(j*0.3-t*sp*4*l.sp+l.ph),pw);}
      R.poly(th,ph,n,I,0.9,0.004,colPick(D,l.c,l.p[0],l.p[1],t),0);}}};
},
particles(r,D){
  let L;
  if(r.chance(0.55))L=streamlines(r,makeField(r),r.int(160,260),55,0.02);
  else{L=[];const N=r.int(150,240),amp=r.range(0.15,0.5),fr=r.range(1,2.4);
    for(let i=0;i<N;i++){const t0=r.range(-PI,PI),pts=[];for(let j=0;j<40;j++){const u=j/39,p=0.02+u*(PHIMAX-0.03);
      pts.push(t0+amp*Math.pow(u,0.7)*2*noise3(Math.cos(t0)*fr,Math.sin(t0)*fr,p*fr*1.4),p);}
      L.push({p:Float32Array.from(pts),ph:r.range(0,TAU),c:r.f(),sp:r.range(0.6,1.4)});}}
  const dens=r.range(0.35,0.8),sp=r.range(0.03,0.09),rad=r.range(0.7,1.2),trail=r.chance(.4);
  return{draw(R,t){
    for(const l of L){const n=l.p.length/2,Dn=Math.max(3,Math.floor(n*dens)),c=colPick(D,l.c,l.p[0],l.p[1],t);
      for(let i=0;i<Dn;i++){const u=fract(i/Dn+t*sp*l.sp+l.ph),fi=u*(n-1),k=fi|0,f=fi-k;
        const a=l.p[2*k]+(l.p[2*k+2]-l.p[2*k])*f||l.p[2*k],b=l.p[2*k+1]+((l.p[2*k+3]??l.p[2*k+1])-l.p[2*k+1])*f;
        R.dot(a,b,(trail?0.3+0.7*fract(i*0.37):0.55+0.45*Math.sin(i*1.7+t*3))*Math.sin(PI*Math.min(1,u*1.05)),0.005,c,0,rad);}}}};
},
grid(r,D){
  const nLat=r.int(10,26),nLon=r.int(16,40),dist=r.chance(.55)?r.range(0.02,0.1):0,sweep=r.pick(['down','around','radial','diag']);
  const w=r.range(0.08,0.22),sp=r.range(0.3,1),base=r.range(0.25,0.45),rot=r.chance(.3)?r.range(-0.2,0.2):0,lc=paramDir(0,PHL);
  const sw=(a,p,t)=>{let d;
    if(sweep==='down')d=p/PHIMAX-(fract(AUD.beat/4)*1.5-0.25);
    else if(sweep==='around')d=wrap(a-t*sp)/PI*1.2;
    else if(sweep==='diag')d=(p/PHIMAX+wrap(a)/PI*0.5)-(fract(AUD.beat/8)*2-0.5);
    else{const q=paramDir(a,p);d=Math.acos(clamp(q[0]*lc[0]+q[1]*lc[1]+q[2]*lc[2],-1,1))/PI-fract(AUD.beat/4)*1.2;}
    return Math.exp(-d*d/(w*w));};
  return{draw(R,t){const th=R.th,ph=R.ph,I=R.I;
    for(let k=0;k<nLat;k++){const p0=PHIMAX*(k+0.5)/nLat;
      for(let j=0;j<64;j++){const a=-PI+TAU*j/63;const p=p0+dist*noise3(Math.cos(a)*1.5+t*0.2,Math.sin(a)*1.5,p0*3);th[j]=a;ph[j]=p;I[j]=base+(1-base)*sw(a,p,t);}
      R.poly(th,ph,64,I,0.95,0.004,colPick(D,k/nLat,0,p0,t),0);}
    for(let i=0;i<nLon;i++){const a0=-PI+TAU*i/nLon+rot*t;
      for(let j=0;j<34;j++){const p=0.01+(PHIMAX-0.01)*j/33;const a=a0+dist*1.5*noise3(Math.cos(a0)*1.5-t*0.2,Math.sin(a0)*1.5,p*3);th[j]=a;ph[j]=p;I[j]=base+(1-base)*sw(a,p,t);}
      R.poly(th,ph,34,I,0.95,0.004,colPick(D,i/nLon,a0,0,t),0);}}};
},
rings(r,D){
  const cand=[[0,PHL],[0,0.0001],[1.6,0.5*PI],[-1.6,0.5*PI],[r.range(-1.2,1.2),r.range(0.2*PI,0.65*PI)]];
  const no=r.int(1,3),O=[];for(let i=0;i<no;i++){const c=i===0?r.pick([cand[0],cand[1],cand[4]]):r.pick(cand);
    const o=paramDir(c[0],c[1]);let u=Math.abs(o[1])<0.9?[0,1,0]:[1,0,0];
    let e1=[o[1]*u[2]-o[2]*u[1],o[2]*u[0]-o[0]*u[2],o[0]*u[1]-o[1]*u[0]];const l=Math.hypot(...e1);e1=e1.map(x=>x/l);
    const e2=[o[1]*e1[2]-o[2]*e1[1],o[2]*e1[0]-o[0]*e1[2],o[0]*e1[1]-o[1]*e1[0]];O.push({o,e1,e2,dir:r.chance(.8)?1:-1});}
  const K=r.int(10,26),M=90,lobes=r.chance(.4)?r.int(3,9):0,la=r.range(0.02,0.08),sp=r.range(0.05,0.18),maxR=r.range(0.75,1.0)*PI,out=[0,0];
  return{draw(R,t){const th=R.th,ph=R.ph;
    for(const g of O)for(let k=0;k<K;k++){const rr=fract(k/K+t*sp*g.dir),rho0=rr*maxR,fade=Math.sin(rr*PI);
      for(let j=0;j<M;j++){const a=TAU*j/(M-1),rho=rho0+(lobes?la*Math.sin(a*lobes+t*0.7):0),cr=Math.cos(rho),sr=Math.sin(rho),ca=Math.cos(a),sa=Math.sin(a);
        dirToParam(g.o[0]*cr+(g.e1[0]*ca+g.e2[0]*sa)*sr,g.o[1]*cr+(g.e1[1]*ca+g.e2[1]*sa)*sr,g.o[2]*cr+(g.e1[2]*ca+g.e2[2]*sa)*sr,out);th[j]=out[0];ph[j]=out[1];}
      R.poly(th,ph,M,null,fade*(0.4+0.5*AUD.level+0.7*AUD.kick),0.004,colPick(D,k/K,0,rho0/PI*PHIMAX,t),0);}}};
},
strobe(r,D){
  const orient=r.pick(['lat','lon','helix']),B=r.int(5,12),Lb=r.int(3,7),pat=r.pick(['chase','bounce','random','split','all']),decay=r.range(2.5,6),base=r.range(0.14,0.28),sub=r.pick([1,2,2,4]);
  return{draw(R,t){const th=R.th,ph=R.ph,I=R.I,beat=AUD.beat*sub,step=Math.floor(beat),env=Math.exp(-(beat-step)*decay),NL=B*Lb;
    const lit=b=>{switch(pat){case'chase':return b===step%B;case'bounce':{const q=step%(2*B-2);return b===(q<B?q:2*B-2-q);}
      case'random':return b===Math.floor(hashI(step,D.id)*B)||b===Math.floor(hashI(step,D.id+9)*B);case'split':return b%2===step%2;default:return true;}};
    for(let b=0;b<B;b++){const on=lit(b),k=Math.min(1,base+(on?env*(pat==='all'?0.85:1.2):0)),c=colPick(D,b/B,0,b/B*PHIMAX,t);
      for(let l=0;l<Lb;l++){const q=(b*Lb+l+0.5)/NL;let n;
        if(orient==='lat'){n=72;for(let j=0;j<n;j++){th[j]=-PI+TAU*j/(n-1);ph[j]=PHIMAX*q;}}
        else{n=36;for(let j=0;j<n;j++){const u=j/(n-1);th[j]=-PI+TAU*q+(orient==='helix'?2.2*u:0);ph[j]=0.02+(PHIMAX-0.02)*u;}}
        for(let j=0;j<n;j++)I[j]=0.8+0.2*Math.sin(j*0.4+t*3);
        R.poly(th,ph,n,I,k,0.004,c,0);}}}};
},
led(r,D){
  const C=r.int(30,52),Rw=r.int(22,38),mode=r.pick(['plasma','eq','rain','ripple','checker','scroll']),rad=r.range(1.1,1.9),lc=paramDir(0,PHL);
  const sp=[],of=[];for(let c=0;c<C;c++){sp.push(r.range(0.3,0.9));of.push(r.f());}
  const dist=[];for(let c=0;c<C;c++)for(let w=0;w<Rw;w++){const q=paramDir(-2.4+4.8*(c+0.5)/C,0.04+(PHIMAX-0.08)*(w+0.5)/Rw);dist.push(Math.acos(clamp(q[0]*lc[0]+q[1]*lc[1]+q[2]*lc[2],-1,1)));}
  const n=D.pal.c.length;
  return{draw(R,t){const beat=AUD.beat,step=Math.floor(beat),env=Math.exp(-(beat-step)*4);
    for(let c=0;c<C;c++){const a=-2.4+4.8*(c+0.5)/C,lvl=AUD.bins[Math.min(47,Math.floor(c/C*44))];
      for(let w=0;w<Rw;w++){const p=0.04+(PHIMAX-0.08)*(w+0.5)/Rw,y=w/Rw;let I=0;
        switch(mode){
          case'plasma':{const v=(Math.sin(a*3+t)+Math.sin(p*5-t*1.3)+Math.sin((a+p)*2+t*0.7)+3)/6;I=Math.round(v*4)/4;break;}
          case'eq':{const rb=1-y;I=rb<lvl?(rb>lvl-0.06?1:0.55):0;break;}
          case'rain':{const d=fract(t*sp[c]*0.5+of[c])*1.4-0.2-y;I=d>0&&d<0.35?1-d/0.35:0;break;}
          case'ripple':I=Math.pow(0.5+0.5*Math.sin(dist[c*Rw+w]*14-t*4),3);break;
          case'checker':I=((c>>1)+(w>>1)+step)%2?env:0;break;
          default:I=fract((c*0.7+w*0.4)/6-t*0.8)<0.3?1:0;}
        I=Math.max(I,0.07);
        R.dot(a,p,I,0.005,D.cmode==='mono'?0:Math.min(n-1,Math.floor(I*n*0.999)),0,rad);}}}};
},
lasers(r,D){
  const origin=r.pick(['lens','crest','both']),N=r.int(6,18),spread=r.range(0.4,1.1),sp=r.range(0.2,0.8),len=r.range(2.2,3.6),strobe=r.chance(.5),nl=r.int(8,16),sw=r.range(0.08,0.2);
  const basis=(o,n)=>{let u=Math.abs(n[1])<0.9?[0,1,0]:[1,0,0];let e1=[n[1]*u[2]-n[2]*u[1],n[2]*u[0]-n[0]*u[2],n[0]*u[1]-n[1]*u[0]];const l=Math.hypot(...e1);e1=e1.map(x=>x/l);
    return{o,n,e1,e2:[n[1]*e1[2]-n[2]*e1[1],n[2]*e1[0]-n[0]*e1[2],n[0]*e1[1]-n[1]*e1[0]]};};
  const O=[];if(origin!=='crest'){surf(0,PHL,0.01);O.push(basis([_S[0],_S[1],_S[2]],[_S[3],_S[4],_S[5]]));}
  if(origin!=='lens'){const f=finPoint(0.1,1);O.push(basis([f[0],f[1],f[2]],[0,1,0.15]));}
  return{draw(R,t){const th=R.th,ph=R.ph,I=R.I,beat=AUD.beat,env=strobe?0.25+0.75*Math.exp(-fract(beat*2)*5):0.3+0.7*AUD.level;
    for(let k=0;k<nl;k++){const p0=PHIMAX*(k+0.5)/nl;for(let j=0;j<60;j++){th[j]=-PI+TAU*j/59;ph[j]=p0;const d=p0/PHIMAX-fract(AUD.beat/4);I[j]=0.25+0.75*Math.exp(-d*d/(sw*sw));}
      R.poly(th,ph,60,I,0.9,0.004,colPick(D,k/nl,0,p0,t),0);}
    R.layer=1;
    O.forEach((b,oi)=>{const psi=t*sp+oi*1.3;const cp=Math.cos(psi),sp2=Math.sin(psi);
      for(let i=0;i<N;i++){const al=spread*(N>1?(i/(N-1)-0.5)*2:0)+0.08*Math.sin(t*1.7+i);const ca=Math.cos(al),sa=Math.sin(al);
        const d=[0,1,2].map(q=>b.n[q]*ca+(b.e1[q]*cp+b.e2[q]*sp2)*sa);
        R.line3(b.o[0],b.o[1],b.o[2],b.o[0]+d[0]*len,b.o[1]+d[1]*len,b.o[2]+d[2]*len,env,0,colPick(D,i/N,al,0,t),10);}});
    R.layer=0;}};
},
topo(r,D){
  const GT=80,GP=44,Lv=r.int(6,14),fr=r.range(0.8,2.2),sp=r.range(0.08,0.3),T0=-2.3,T1=2.3,F=new Float32Array((GT+1)*(GP+1)),hl=r.chance(.6);
  return{draw(R,t){const th=R.th,ph=R.ph;
    for(let i=0;i<=GT;i++){const a=T0+(T1-T0)*i/GT,ca=Math.cos(a)*fr,sa=Math.sin(a)*fr;
      for(let j=0;j<=GP;j++){const p=0.02+(PHIMAX-0.02)*j/GP;F[i*(GP+1)+j]=noise3(ca+t*sp,sa,p*fr*1.3)+0.5*noise3(ca*2.1-t*sp,sa*2.1+4,p*fr*2.6);}}
    const da=(T1-T0)/GT,dp=(PHIMAX-0.02)/GP;
    for(let l=0;l<Lv;l++){const lv=-0.7+1.4*(l+0.5)/Lv,hlI=hl?0.3+0.7*Math.exp(-Math.pow((l/Lv-fract(t*0.15))*4,2)):0.8,c=colPick(D,l/Lv,0,l/Lv*PHIMAX,t);
      for(let i=0;i<GT;i++)for(let j=0;j<GP;j++){
        const v0=F[i*(GP+1)+j],v1=F[(i+1)*(GP+1)+j],v2=F[(i+1)*(GP+1)+j+1],v3=F[i*(GP+1)+j+1];
        const cs=(v0>lv?1:0)|(v1>lv?2:0)|(v2>lv?4:0)|(v3>lv?8:0);if(cs===0||cs===15)continue;
        const a0=T0+i*da,p0=0.02+j*dp,E=[];
        const e=(va,vb,xa,ya,xb,yb)=>{const f=(lv-va)/(vb-va);E.push(xa+(xb-xa)*f,ya+(yb-ya)*f);};
        if((cs&1)!==((cs>>1)&1))e(v0,v1,a0,p0,a0+da,p0);
        if(((cs>>1)&1)!==((cs>>2)&1))e(v1,v2,a0+da,p0,a0+da,p0+dp);
        if(((cs>>2)&1)!==((cs>>3)&1))e(v2,v3,a0+da,p0+dp,a0,p0+dp);
        if(((cs>>3)&1)!==(cs&1))e(v3,v0,a0,p0+dp,a0,p0);
        for(let q=0;q+3<E.length;q+=4){th[0]=E[q];ph[0]=E[q+1];th[1]=E[q+2];ph[1]=E[q+3];R.poly(th,ph,2,null,hlI,0.004,c,0);}
      }}}};
},
lightning(r,D){
  const K=r.int(3,8),div=r.pick([1,2,4]),seed=r.int(1,1e6),nl=r.int(10,20),bk=r.range(0.2,0.35);
  const bolts=(ep)=>{const g=RNG(seed*31+ep*977),out=[];
    const walk=(t,p,dt,dp,steps,b)=>{const pts=[t,p];for(let s=0;s<steps;s++){dt+=g.norm()*0.35;dp+=g.norm()*0.35;const m=Math.hypot(dt,dp)||1;dt/=m;dp/=m;
      t+=dt*0.055/Math.max(Math.sin(p),0.25);p+=Math.abs(dp)*0.045+0.012;if(p>PHIMAX)break;pts.push(t,p);
      if(b<2&&g.chance(0.09))walk(t,p,dt+g.norm(),dp,Math.floor(steps*0.5),b+1);}
      out.push({p:pts,b});};
    for(let k=0;k<K;k++){const fromFin=g.chance(.5);walk(fromFin?(g.chance(.5)?0:PI)+g.norm()*0.2:g.range(-1.8,1.8),fromFin?g.range(0.02,0.3):g.range(0.05,0.4),g.norm()*0.5,1,g.int(18,32),0);}
    return out;};
  let cacheE=-1,cur=null,prev=null;
  return{draw(R,t){const th=R.th,ph=R.ph,I=R.I,x=AUD.beat/div,ep=Math.floor(x),fr=x-ep;
    if(ep!==cacheE){prev=bolts(ep-1);cur=bolts(ep);cacheE=ep;}
    const env=Math.exp(-fr*5)*(0.75+0.25*(hashI(Math.floor(t*30),ep)>0.3?1:0));
    for(let k=0;k<nl;k++){const p0=PHIMAX*(k+0.5)/nl;for(let j=0;j<60;j++){th[j]=-PI+TAU*j/59;ph[j]=p0;}R.poly(th,ph,60,null,bk,0.004,colPick(D,k/nl,0,p0,t),0);}
    for(const[set,k]of[[prev,0.12],[cur,env]])for(const b of set){const n=b.p.length/2;
      for(let j=0;j<n;j++){th[j]=b.p[2*j];ph[j]=b.p[2*j+1];I[j]=(1-0.6*j/n)*(b.b?0.6:1);}
      R.poly(th,ph,n,I,k,0.006,b.b%D.pal.c.length,0);}}};
},
spiral(r,D){
  const N=r.int(40,120),M=44,tw=r.range(2,7)*(r.chance(.5)?1:-1),pw=r.range(0.7,1.6),sp=r.range(0.1,0.5),dual=r.chance(.4),pf=r.range(4,12);
  return{draw(R,t){const th=R.th,ph=R.ph,I=R.I;
    for(let s=0;s<(dual?2:1);s++){const tws=s?-tw*0.7:tw,sps=s?-sp:sp,kk=s?0.55:0.9;
      for(let i=0;i<N;i++){const t0=TAU*i/N;
        for(let j=0;j<M;j++){const u=j/(M-1);th[j]=t0+tws*Math.pow(u,pw)+t*sps;ph[j]=0.01+u*(PHIMAX-0.01);I[j]=0.3+0.7*Math.pow(0.5+0.5*Math.sin(u*pf-t*3+i*0.21),2);}
        R.poly(th,ph,M,I,kk,0.004,colPick(D,s?0.99:i/N,t0,0,t),0);}}}};
},
ribbons(r,D){
  const Rn=r.int(3,7),vert=r.chance(.35),Rb=[];
  for(let i=0;i<Rn;i++){const span=r.range(2,6),c0=r.range(-1.5,1.5);
    Rb.push({a:c0-span/2,b:c0+span/2,p0:r.range(0.15*PI,0.7*PI),t0:r.range(-1.6,1.6),A:r.range(0.06,0.3),k:r.range(1,3),ph:r.range(0,TAU),W:r.range(0.06,0.22),m:r.int(8,20),c:r.f(),gs:r.range(0.15,0.35),fib:Array.from({length:20},()=>r.range(0.4,1))});}
  return{draw(R,t){const th=R.th,ph=R.ph,I=R.I,M=60;
    for(const b of Rb){for(let s=0;s<b.m;s++){const o=(s/(b.m-1)-0.5),off=o*b.W,ef=1-Math.pow(Math.abs(o)*2,3);
      for(let j=0;j<M;j++){const u=j/(M-1);
        if(vert){const p=0.03+u*(PHIMAX-0.03);ph[j]=p;th[j]=b.t0+b.A*2*Math.sin(p*b.k*2+b.ph+t*0.4)+off*2*(1+0.3*Math.sin(u*5+t));}
        else{const a=b.a+(b.b-b.a)*u;th[j]=a;ph[j]=b.p0+b.A*Math.sin(a*b.k+b.ph+t*0.4)+off*(1+0.3*Math.sin(u*5+t));}
        I[j]=ef*b.fib[s%20]*Math.sin(PI*u)*(0.45+0.55*Math.exp(-Math.pow((u-fract(t*b.gs+b.ph))*6,2)));}
      R.poly(th,ph,M,I,0.95,0.005,colPick(D,b.c,b.t0,b.p0,t),0);}}}};
},
hexcells(r,D){
  const s=r.range(0.11,0.19),mode=r.pick(['wave','flicker','radial','noise']),sp=r.range(0.5,1.4),gap=r.range(0.78,0.92),H=[],rs=Math.sqrt(3)*s;
  for(let c=-Math.ceil(2.4/(1.5*s));c*1.5*s<=2.4;c++){const x=c*1.5*s;
    for(let rw=0;;rw++){const y=0.06+rw*rs+((c&1)?rs/2:0);if(y>PHIMAX-0.05)break;H.push({x,y,c:r.f()});}}
  return{draw(R,t){const th=R.th,ph=R.ph,beat=AUD.beat,st=Math.floor(beat*2),env=Math.exp(-fract(beat*2)*3);
    for(let i=0;i<H.length;i++){const h=H[i];let I;
      switch(mode){case'wave':I=Math.pow(0.5+0.5*Math.sin(h.x*3-t*sp*2+h.y*2),3);break;
        case'flicker':I=hashI(i,st+D.id*7)>0.72?env:0;break;
        case'radial':I=Math.pow(0.5+0.5*Math.sin(Math.hypot(h.x,h.y-PHL)*10-t*sp*3),3);break;
        default:I=smooth(0.0,0.4,noise3(h.x*1.6,h.y*1.6,t*sp*0.4));}
      I=0.12+0.88*I;
      for(let k=0;k<=6;k++){const a=k*PI/3,y=h.y+Math.sin(a)*s*gap,x=h.x+Math.cos(a)*s*gap;ph[k]=y;th[k]=x/Math.max(Math.sin(y),0.35);}
      R.poly(th,ph,7,null,I,0.004,colPick(D,h.c,h.x,h.y,t),0);}}};
},
barcode(r,D){
  const B=[];let a=-PI;while(a<PI){const n=r.pick([1,1,1,2,2,3,4]);B.push({a,n,g:r.int(0,5),c:r.f()});a+=n*0.014+r.range(0.02,0.07);}
  const sp=r.range(0.08,0.3)*(r.chance(.5)?1:-1),mode=r.pick(['groups','scan','beat']),M=28;
  return{draw(R,t){const th=R.th,ph=R.ph,beat=AUD.beat,env=Math.exp(-fract(beat)*4);
    for(const b of B){const a0=b.a+t*sp;let k;
      if(mode==='groups')k=0.25+0.75*Math.pow(0.5+0.5*Math.sin(t*2+b.g*1.3),2);
      else if(mode==='scan'){const d=wrap(a0-t*1.2);k=0.2+0.8*Math.exp(-d*d*4);}
      else k=0.2+0.8*(b.g===Math.floor(beat)%6?env:0.15);
      for(let l=0;l<b.n;l++){for(let j=0;j<M;j++){th[j]=a0+l*0.014;ph[j]=0.03+(PHIMAX-0.04)*j/(M-1);}
        R.poly(th,ph,M,null,k,0.004,colPick(D,b.c,a0,0,t),0);}}}};
},
waveform(r,D){
  const K=r.int(10,26),Hn=r.int(3,5),F=[],W=[],Ph=[];for(let i=0;i<Hn;i++){F.push(r.range(2,14));W.push(r.range(1,5)*(r.chance(.5)?1:-1));Ph.push(r.range(0,TAU));}
  const A=r.range(0.04,0.12),focus=r.chance(.6),M=120,beatAmp=r.chance(.5);
  return{draw(R,t){const th=R.th,ph=R.ph,I=R.I,beat=AUD.beat,env=beatAmp?0.4+0.6*Math.exp(-fract(beat)*3):1;
    for(let k=0;k<K;k++){const p0=0.1+(PHIMAX-0.16)*k/(K-1),am=A*(0.3+0.7*(0.5+0.5*noise3(k*0.3,t*0.8,1.7)))*env*(0.4+1.3*AUD.level);
      for(let j=0;j<M;j++){const a=-2.4+4.8*j/(M-1),e=focus?Math.exp(-a*a/1.6):1;let v=0;for(let i=0;i<Hn;i++)v+=Math.sin(a*F[i]+t*W[i]+k*0.4+Ph[i]);v/=Hn;v=v*0.45+AUD.wave[(j+k*7)%128]*1.1;
        th[j]=a;ph[j]=p0+am*e*v;I[j]=(0.3+0.7*Math.min(1,Math.abs(v)*1.5+0.2))*(focus?0.4+0.6*e:1);}
      R.poly(th,ph,M,I,0.95,0.004,colPick(D,k/K,0,p0,t),0);}}};
},
chevrons(r,D){
  const K=r.int(8,20),sl=r.range(0.12,0.4)*(r.chance(.6)?1:-1),sp=r.range(0.04,0.15)*(r.chance(.7)?1:-1),pair=r.chance(.45),span=2.4,M=50;
  return{draw(R,t){const th=R.th,ph=R.ph;
    for(let k=0;k<K;k++){const q=fract(k/K+t*sp),p0=-0.5+q*(PHIMAX+1.0),fade=Math.sin(q*PI);
      for(let d=0;d<(pair?2:1);d++){for(let j=0;j<M;j++){const a=-span+2*span*j/(M-1);th[j]=a;ph[j]=p0+sl*Math.abs(a)+d*0.035;}
        R.poly(th,ph,M,null,fade*(d?0.6:1),0.004,colPick(D,k/K,0,Math.max(0,p0),t),0);}}}};
},
constellation(r,D){
  const N=r.int(50,120),P=[];for(let i=0;i<N;i++)P.push({a:r.range(-2.2,2.2),p:r.range(0.08,PHIMAX-0.05),ph:r.range(0,TAU),c:r.f()});
  const thr=r.range(0.22,0.34),E=[],deg=new Array(N).fill(0);
  for(let i=0;i<N;i++)for(let j=i+1;j<N;j++){const s=Math.sin((P[i].p+P[j].p)/2),dx=(P[i].a-P[j].a)*s,dy=P[i].p-P[j].p;if(dx*dx+dy*dy<thr*thr&&deg[i]<4&&deg[j]<4){E.push([i,j,r.range(0,TAU)]);deg[i]++;deg[j]++;}}
  const dr=r.range(0.01,0.05),rad=r.range(1.2,2.2);
  return{draw(R,t){const th=R.th,ph=R.ph,X=[],Y=[];
    for(const q of P){X.push(q.a+dr*Math.sin(t*0.5+q.ph));Y.push(q.p+dr*Math.cos(t*0.4+q.ph));}
    for(const[i,j,e]of E){for(let k=0;k<6;k++){const u=k/5;th[k]=X[i]+(X[j]-X[i])*u;ph[k]=Y[i]+(Y[j]-Y[i])*u;}
      R.poly(th,ph,6,null,0.2+0.8*Math.pow(0.5+0.5*Math.sin(t*2+e),4),0.004,colPick(D,P[i].c,X[i],Y[i],t),0);}
    P.forEach((q,i)=>R.dot(X[i],Y[i],0.5+0.5*Math.sin(t*3+q.ph),0.005,colPick(D,q.c,X[i],Y[i],t),0,rad));}};
},
moire(r,D){
  const K=r.int(26,48),c0=[r.range(-0.6,0.6),r.range(0.25*PI,0.55*PI)],sep=r.range(0.08,0.25),sp=r.range(0.1,0.4),M=80,out=[0,0];
  const mk=(a,b)=>{const o=paramDir(a,b);const u=Math.abs(o[1])<0.9?[0,1,0]:[1,0,0];let e1=[o[1]*u[2]-o[2]*u[1],o[2]*u[0]-o[0]*u[2],o[0]*u[1]-o[1]*u[0]];const l=Math.hypot(...e1);e1=e1.map(x=>x/l);
    return{o,e1,e2:[o[1]*e1[2]-o[2]*e1[1],o[2]*e1[0]-o[0]*e1[2],o[0]*e1[1]-o[1]*e1[0]]};};
  return{draw(R,t){const th=R.th,ph=R.ph,a=t*sp;
    const G=[mk(c0[0]+sep*Math.cos(a),c0[1]+sep*Math.sin(a)*0.6),mk(c0[0]-sep*Math.cos(a),c0[1]-sep*Math.sin(a)*0.6)];
    G.forEach((g,gi)=>{for(let k=1;k<=K;k++){const rho=k/K*PI*0.95,cr=Math.cos(rho),sr=Math.sin(rho);
      for(let j=0;j<M;j++){const b=TAU*j/(M-1),ca=Math.cos(b),sa=Math.sin(b);dirToParam(g.o[0]*cr+(g.e1[0]*ca+g.e2[0]*sa)*sr,g.o[1]*cr+(g.e1[1]*ca+g.e2[1]*sa)*sr,g.o[2]*cr+(g.e1[2]*ca+g.e2[2]*sa)*sr,out);th[j]=out[0];ph[j]=out[1];}
      R.poly(th,ph,M,null,0.55,0.004,gi%D.pal.c.length,0);}});}};
},
glitch(r,D){
  const L=r.int(50,90),B=r.int(6,14),amp=r.range(0.1,0.5),gapT=r.range(0.25,0.55),M=96,rate=r.pick([2,4,8]);
  return{draw(R,t){const th=R.th,ph=R.ph,I=R.I,st=Math.floor(AUD.beat*rate/2);
    for(let l=0;l<L;l++){const p0=0.04+(PHIMAX-0.06)*l/(L-1),b=Math.floor(l/L*B),h=hashI(st*13+b,D.id),on=h>0.55,sh=on?(hashI(st,b+D.id*3)-0.5)*amp*2:0,jit=h>0.8?0.015:0;
      for(let j=0;j<M;j++){const a=-PI+TAU*j/(M-1);th[j]=a+sh;ph[j]=p0+jit*Math.sin(a*30+st);
        I[j]=hashI(Math.floor((a+PI)*5+sh*7),b*31+(on?st:0))>gapT?(h>0.85?1:0.75):0.06;}
      R.poly(th,ph,M,I,0.9,0.004,colPick(D,b/B,0,p0,t),0);}}};
},
lissajous(r,D){
  const C=r.int(2,5),Q=[];for(let i=0;i<C;i++)Q.push({a:r.int(1,5),b:r.int(1,6),p1:r.range(0,TAU),p2:r.range(0,TAU),w1:r.range(0.1,0.4),w2:r.range(0.1,0.4)*(r.chance(.5)?1:-1),A:r.range(1.2,2.2),c:r.f(),n:r.int(1,6)});
  const M=360,mid=PHIMAX*0.5,Bm=PHIMAX*0.5-0.05;
  return{draw(R,t){const th=R.th,ph=R.ph,I=R.I;
    for(const q of Q)for(let cp=0;cp<q.n;cp++){for(let j=0;j<M;j++){const s=TAU*j/(M-1);th[j]=q.A*Math.sin(q.a*s+q.p1+t*q.w1+cp*0.035);ph[j]=mid+Bm*Math.sin(q.b*s+q.p2+t*q.w2);I[j]=0.3+0.7*Math.pow(0.5+0.5*Math.sin(s*3-t*4+cp*0.2),3);}
      R.poly(th,ph,M,I,cp?0.6:0.95,0.006,colPick(D,q.c,0,0,t),0);}}};
},
trigrid(r,D){
  const s=r.range(0.12,0.22),mode=r.pick(['rise','sweep','noise']),sp=r.range(0.3,0.9),X0=-2.4,X1=2.4,Y0=0.05,Y1=PHIMAX-0.02,lines=[];
  for(const al of[0,PI/3,2*PI/3]){const dx=Math.cos(al),dy=Math.sin(al),nx=-dy,ny=dx,step=s*Math.sqrt(3)/2;
    for(let c=-50;c<=50;c++){const off=c*step,pts=[];for(let k=-70;k<=70;k++){const u=k*0.045,x=nx*off+dx*u,y=PHIMAX/2+ny*off+dy*u;if(x>=X0&&x<=X1&&y>=Y0&&y<=Y1)pts.push(x,y);}if(pts.length>=4)lines.push({p:pts,c:r.f()});}}
  return{draw(R,t){const th=R.th,ph=R.ph,I=R.I;
    for(const L of lines){const n=L.p.length/2;
      for(let j=0;j<n;j++){const x=L.p[2*j],y=L.p[2*j+1];th[j]=x/Math.max(Math.sin(y),0.35);ph[j]=y;let v;
        if(mode==='rise')v=Math.pow(0.5+0.5*Math.sin((Math.abs(x)*0.7+(Y1-y))*8-t*sp*4),4);
        else if(mode==='sweep'){const d=x-(fract(t*sp*0.3)*6-3);v=Math.exp(-d*d*3);}
        else v=smooth(0,0.4,noise3(x*1.5,y*1.5,t*sp*0.5));
        I[j]=0.15+0.85*v;}
      R.poly(th,ph,n,I,0.9,0.004,colPick(D,L.c,0,0,t),0);}}};
},
orbits(r,D){
  const N=r.int(3,9),O=[];for(let i=0;i<N;i++){let n=[r.norm(),r.norm(),r.norm()];const l=Math.hypot(...n);n=n.map(x=>x/l);let ax=[r.norm(),r.norm()+1,r.norm()];const la=Math.hypot(...ax);ax=ax.map(x=>x/la);
    O.push({n,ax,w:r.range(0.1,0.4)*(r.chance(.5)?1:-1),hs:r.range(0.6,1.6),inf:r.range(0.03,0.16),c:r.f(),tr:r.int(1,4)});}
  const M=120,out=[0,0];
  const rot=(v,k,a)=>{const c=Math.cos(a),s=Math.sin(a),d=v[0]*k[0]+v[1]*k[1]+v[2]*k[2],cx=[k[1]*v[2]-k[2]*v[1],k[2]*v[0]-k[0]*v[2],k[0]*v[1]-k[1]*v[0]];return[0,1,2].map(i=>v[i]*c+cx[i]*s+k[i]*d*(1-c));};
  return{draw(R,t){const th=R.th,ph=R.ph,I=R.I;
    for(const o of O){const n=rot(o.n,o.ax,t*o.w),u=Math.abs(n[1])<0.9?[0,1,0]:[1,0,0];let e1=[n[1]*u[2]-n[2]*u[1],n[2]*u[0]-n[0]*u[2],n[0]*u[1]-n[1]*u[0]];const l=Math.hypot(...e1);e1=e1.map(x=>x/l);
      const e2=[n[1]*e1[2]-n[2]*e1[1],n[2]*e1[0]-n[0]*e1[2],n[0]*e1[1]-n[1]*e1[0]];
      for(let tr=0;tr<o.tr;tr++){const head=t*o.hs+tr*TAU/o.tr;
        for(let j=0;j<M;j++){const a=TAU*j/(M-1),ca=Math.cos(a),sa=Math.sin(a);dirToParam(e1[0]*ca+e2[0]*sa,e1[1]*ca+e2[1]*sa,e1[2]*ca+e2[2]*sa,out);th[j]=out[0];ph[j]=out[1];I[j]=(tr?0:0.12)+0.88*Math.exp(-fract((head-a)/TAU)*7);}
        R.poly(th,ph,M,I,0.95,o.inf,colPick(D,o.c,0,0,t),1);}}}};
}

};
const FAMINFO={
  strands:{label:'Strands',nouns:['Silk','Fall','Veil','Cascade','Drift','Mane','Fringe','Rain'],desc:['Fine falling strands with soft, loose tips','Bundled strands parting over the crown','Hair-fine lines pouring toward the collar','Light travelling down drifting strands','Strands lifting away from the silhouette']},
  contours:{label:'Contours',nouns:['Contours','Strata','Tide','Isobars','Swell','Horizon'],desc:['Wavy horizontal lines with open gaps','Stacked bands bending around a ripple','Slow tidal lines breathing across the shell','Broken latitude lines in motion']},
  weave:{label:'Weave',nouns:['Weave','Lattice','Mesh','Loom','Knit','Lace'],desc:['Crossing fibers with a delicate woven texture','Counter-rotating helices forming moiré','Three-way lattice sliding over the dome','Fine mesh twisting in opposite directions']},
  eddies:{label:'Eddies',nouns:['Eddies','Currents','Whorl','Vortex','Undertow'],desc:['Asymmetric curls through fine strands','Flow lines circling hidden vortices','Light pulses riding curved currents','Streamlines folding into whirlpools']},
  particles:{label:'Particles',nouns:['Threads','Dust','Motes','Stream','Swarm','Spores'],desc:['Dotted currents gathered into fine threads','Particles drifting along unseen flow','A swarm of points tracing the surface','Glittering motes streaming downward']},
  grid:{label:'Scan Grid',nouns:['Grid','Survey','Frame','Meridian','Scan'],desc:['Warped wireframe crossed by a scanning band','Lat-long frame lit by a travelling sweep','Distorted grid under a moving light','Wireframe with a radial scan from the lens']},
  rings:{label:'Pulse Rings',nouns:['Ripple','Halo','Echo','Sonar','Bloom'],desc:['Rings expanding across the shell','Interfering ripples from several sources','Lobed halos pulsing outward','Sonar waves wrapping the dome']},
  strobe:{label:'Strobe',nouns:['Strobe','Chase','Flash','Beat','Pulse'],desc:['Banded light chasing to the beat','Strobing slices flashing in sequence','Tempo-locked bands firing and decaying','Spiral bands flickering on the beat']},
  led:{label:'LED Matrix',nouns:['Matrix','Pixels','Display','Signal','Array'],desc:['A dot-matrix skin running light patterns','Equalizer columns rising over the shell','Digital rain falling across the dome','Pixel ripples pulsing from the lens']},
  lasers:{label:'Lasers',nouns:['Lasers','Beams','Fan','Rays','Spectra'],desc:['Laser fans sweeping from the lens','Beams firing from the crest','Strobing rays over a scanned shell','Rotating fans of light']},
  topo:{label:'Topography',nouns:['Terrain','Relief','Isolines','Topography','Survey'],desc:['Shifting elevation lines across the surface','Topographic rings drifting slowly','Contour map with a travelling highlight','Iso-lines of a living field']},
  lightning:{label:'Lightning',nouns:['Arcs','Static','Discharge','Storm','Filament'],desc:['Branching arcs crackling on the beat','Electric discharge from the crest','Forked filaments flashing over the shell','Static bolts with fading afterimages']},
  spiral:{label:'Spiral',nouns:['Spiral','Helix','Gyre','Coil','Twist'],desc:['Spiral lines turning from the crown','Counter-rotating coils with travelling light','Helical strands winding to the collar','A slow gyre around the dome']},
  ribbons:{label:'Ribbons',nouns:['Ribbons','Bands','Sashes','Streamers','Banners'],desc:['Separated ribbons with dark channels','Wide bands wrapping the shell','Glinting streamers flowing around the head','Vertical sashes swaying over the dome']},
  hexcells:{label:'Hex Cells',nouns:['Hive','Cells','Comb','Facets','Tiles'],desc:['Honeycomb cells lighting in waves','Hex tiles flickering on the beat','Cells rippling out from the visor','A hive skin breathing with light']},
  barcode:{label:'Barcode',nouns:['Code','Stripes','Index','Ledger','Bars'],desc:['Vertical code bars scrolling around the head','Striped groups pulsing in sequence','Barcode skin with a sweeping scanner','Bars firing group by group on the beat']},
  waveform:{label:'Waveform',nouns:['Waveform','Oscillator','Carrier','Frequency','Signal'],desc:['Stacked oscilloscope traces','Audio waves rippling across the face','Layered frequencies pulsing to the kick','Sine harmonics stacked from crown to jaw']},
  chevrons:{label:'Chevrons',nouns:['Chevrons','Arrows','Descent','Vectors','Wings'],desc:['Nested chevrons marching over the shell','Arrow lines rising and falling','Paired V-lines in procession','Chevron waves sliding toward the collar']},
  constellation:{label:'Constellation',nouns:['Constellation','Network','Stars','Nodes','Atlas'],desc:['Twinkling nodes joined by fine links','A star map drifting over the surface','Network lines pulsing between points','Constellations breathing in the dark']},
  moire:{label:'Moiré',nouns:['Moiré','Interference','Fringes','Overlap','Beats'],desc:['Two ring fields sliding into moiré','Interference fringes orbiting the face','Overlapping circles beating against each other','Shifting moiré from twin sources']},
  glitch:{label:'Glitch',nouns:['Glitch','Dropout','Tear','Buffer','Fault'],desc:['Scanlines tearing and jumping on the beat','Corrupted bands slipping sideways','Signal dropouts across the shell','Data blocks flickering in and out']},
  lissajous:{label:'Lissajous',nouns:['Figures','Loops','Knots','Traces','Curves'],desc:['Lissajous loops tracing the head','Knotted curves with travelling light','Looping figures slowly reshaping','Harmonic curves woven across the face']},
  trigrid:{label:'Triangles',nouns:['Prism','Delta','Facet','Apex','Tri'],desc:['Triangular lattice with a rising wavefront','Tri-grid lit by a sweeping band','Faceted mesh shimmering with noise','Delta grid pulsing upward from the jaw']},
  orbits:{label:'Orbits',nouns:['Orbits','Satellites','Transit','Comets','Halo'],desc:['Comet tracers circling just off the shell','Tilted orbits precessing around the head','Satellites streaking on floating rings','Light rings orbiting in slow precession']},
};
const ADJ=['Loose','Quiet','Silver','Velvet','Hollow','Electric','Liquid','Frozen','Midnight','Ultraviolet','Glass','Broken','Soft','Neon','Distant','Restless','Infinite','Low','High','Analog','Digital','Phantom','Solar','Lunar','Prism','Pale','Deep','Fading','Rising','Molten','Crystal','Night','Golden','Iron','Paper','Vapor','Chrome','Hyper','Slow','Sudden','Endless','Warm','Cold','Living','Layered','Shedding','Fine','Burning','Silent','Wired','Polar','Static','Open','Inner','Outer','Bright','Dim','Sharp','Wild','Still','Lucid','Feral','Sonic','Tidal','Royal','Faint','Lost','Final','First','Kinetic','Velour','Ember','Ghost','Mirror','Radiant'];

