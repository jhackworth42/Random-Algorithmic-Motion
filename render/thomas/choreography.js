// Recolor the exact front-view outline once per swatch, preserving line luminance.
const outlineTints = new Map();
function outlineFor(color) {
  if (!outlinePlate.naturalWidth) return null;
  if (outlineTints.has(color)) return outlineTints.get(color);
  const plate = document.createElement('canvas');
  plate.width = plate.height = 720;
  const g = plate.getContext('2d');
  g.drawImage(outlinePlate,0,0,720,720);
  g.globalCompositeOperation='multiply';
  g.fillStyle=color;g.fillRect(0,0,720,720);
  outlineTints.set(color,plate);
  return plate;
}
const warm = {name:'Red / Yellow',c:[PALS.red.c[0],RAINBOW[3],PALS.gold.c[0]],s:'#fff1cf'};
const fixedPalettes = {red:PALS.red,gold:PALS.gold,yellow:{...warm,name:'Signal yellow',c:[RAINBOW[3],PALS.gold.c[0],PALS.gold.c[1]]},warm};
const tonalZones = [
  ['Jaw',.34,.776,.66,.776,.045], ['Left earpiece',.164,.54,.183,.63,.005],
  ['Right earpiece',.837,.54,.817,.63,.005], ['Lower visor',.26,.664,.74,.664,.025],
  ['Brow',.26,.39,.74,.39,-.032], ['Crown',.38,.215,.62,.215,-.13]
];
function drawThomasPlate(x,w,h,D,o,t){
  x.save();x.globalCompositeOperation='screen';
  const fixed=fixedPalettes[CTRL.color];
  const plate=outlineFor(fixed?fixed.c[0]:'#e6ebf2');
  x.globalAlpha=Math.min(1,.44+.55*o.shell);
  if(plate)x.drawImage(plate,0,0,w,h);
  if(D===DD){
    x.scale(w,h);
    THOMAS.score.layers.forEach((layer,i)=>{
      const key='tonal'+i, level=Number(layer.gain[Math.floor(t/THOMAS.score.step)]||0)/9;
      DRV[key]=level>=.26&&layer.windows.some(([a,b])=>a<=t&&t<b)?level:0;
      if(!EL[key]||!DRV[key])return;
      const [,a,b,c,d,bend]=tonalZones[i],last=layer.events.findLast(e=>e[0]<=t);
      const attack=last?last[1]*Math.exp(-11*(t-last[0])):0;
      x.strokeStyle=D.pal.c[i%3];x.globalAlpha=level*(.32+.68*attack);x.lineWidth=.003;
      x.beginPath();x.moveTo(a,b);x.quadraticCurveTo((a+c)/2,(b+d)/2+bend,c,d);x.stroke();
    });
  }
  x.restore();
}

const stereoCue = THOMAS.stereo;
const stereoFrames = Uint8Array.from(atob(stereoCue.data), c=>c.charCodeAt(0));
function stereoIndex(t){return Math.max(0,Math.round(t*stereoCue.fps))*2*stereoCue.bands;}
function visorLevel(t){
  const start=stereoIndex(t);
  return gate('Hats',t)*Math.max(0,...stereoFrames.subarray(start,start+2*stereoCue.bands))/255;
}
function visorStroke(R,left,right,height,level,color){
  for(let i=0;i<16;i++){
    const q=visorPt(left+(right-left)*i/15,height);
    R.th[i]=q[0];R.ph[i]=q[1];
  }
  R.poly(R.th,R.ph,16,null,level,.008,color,1);
}
function drawSyncedVisor(R,t){
  if(!EL.hats)return;
  const gateValue=gate('Hats',t),start=stereoIndex(t);
  for(let side=0;side<2;side++)for(let band=0;band<stereoCue.bands;band++){
    const amp=gateValue*(stereoFrames[start+side*stereoCue.bands+band]||0)/255;
    if(amp<.08)continue;
    const u=(side===0?-1:1)*(.065+band*.11);
    const q0=visorPt(u,.66),q1=visorPt(u,.66-1.28*amp);
    R.th[0]=q0[0];R.ph[0]=q0[1];R.th[1]=q1[0];R.ph[1]=q1[1];
    R.poly(R.th,R.ph,2,null,.35+.8*amp,.009,side,1);
  }
}
// Match three measured low attacks at the opening of a groove bar.
const beatLane=new Map();
for (const sec of SECS.filter(s=>['Beat enters','Full groove','Beat returns','Full groove II','Outro groove'].includes(s[1]))){
  for(let bar=sec[2];bar<=sec[3];bar++){
    const start=T0+(bar-1)*4*B;
    const hits=[0,.75,1.5].map(offset=>BB.find(([t])=>Math.abs(t-start-offset*B)<.065));
    if(hits.every(Boolean))hits.forEach((hit,i)=>beatLane.set(hit,i));
  }
}
function drawBrim(R,t){
  if(!EL.kick||CTRL.pulse!=='brim')return;
  for(const hit of recentBig(t,.20,0)){
    const lane=beatLane.get(hit);
    if(lane===undefined&&hit[1]<CTRL.th)continue;
    const u=lane===undefined?0:(lane-1)*.56;
    const k=hit[1]*Math.exp(-(t-hit[0])/.064);
    visorStroke(R,u-.15,u+.15,.97,k*1.55,lane===undefined?0:lane);
  }
}
