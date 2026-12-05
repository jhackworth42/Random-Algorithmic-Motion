// Render the approved edge-on dust band in plate coordinates, with stable dust positions.
const galaxyFrames = new Map();
function galaxyFrame(bend) {
  if (galaxyFrames.has(bend)) return galaxyFrames.get(bend);
  const canvas = document.createElement('canvas');
  canvas.width=560; canvas.height=108;
  const g=canvas.getContext('2d'), W=canvas.width, H=canvas.height;
  const spine = u => H*(.50-.27*u*u+.046*u+.088*Math.sin(2.9*u+bend/4));
  let seed=31;
  function random(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return (seed+.5)/4294967296;}
  for(let x=0;x<W;x++){
    const u=2*x/W-1, y=spine(u), edge=Math.min(1,(1-Math.abs(u))*10);
    const alpha=edge*Math.exp(-1.15*u*u);
    const haze=g.createLinearGradient(0,y-24,0,y+24);
    haze.addColorStop(0,'transparent');haze.addColorStop(.48,'rgba(148,85,235,'+(.45*alpha)+')');haze.addColorStop(1,'transparent');
    g.fillStyle=haze;g.fillRect(x,y-24,1,48);
    g.fillStyle='rgba(151,193,255,'+(.77*alpha)+')';g.fillRect(x,y,1,1.7);
  }
  for(let i=0;i<2400;i++){
    const u=(random()*2-1)*.97;
    const offset=Math.sqrt(-2*Math.log(random()))*Math.cos(2*Math.PI*random())*8.8;
    g.fillStyle='rgba(193,157,255,'+(random()**2*.8*Math.min(1,(1-Math.abs(u))*12))+')';
    g.fillRect((u+1)*W/2,spine(u)+offset,1.2,1.2);
  }
  galaxyFrames.set(bend,canvas);return canvas;
}
function paintGalaxyVisor(ctx,w,h,t) {
  if(t<SYNTH.start || t>=SYNTH.end)return;
  const pos=(t-SYNTH.start)*SYNTH.fps,i=Math.floor(pos),f=pos-i;
  const sample=a=>(a[i]*(1-f)+(a[i+1]??a[i])*f)/255;
  const swell=sample(SYNTH.level);
  const light=Math.pow(swell,.70)*Math.min(1,(t-SYNTH.start)/.18,(SYNTH.end-t)/.28);
  if(light<=0)return;
  const bend=sample(SYNTH.bend)*15,lower=Math.floor(bend);
  const width=.618+.020*swell, height=.130+.083*swell;
  ctx.save();ctx.setTransform(w,0,0,h,0,0);ctx.globalCompositeOperation='lighter';
  // Inner glass boundary, sampled against the front plate at the center and temples.
  ctx.beginPath();ctx.moveTo(.184,.461);
  ctx.bezierCurveTo(.30,.510,.70,.510,.816,.461);
  ctx.lineTo(.807,.604);ctx.bezierCurveTo(.727,.704,.273,.704,.193,.604);
  ctx.closePath();ctx.clip();
  for(const b of [lower,lower+1]){
    const gain=light*(1-Math.abs(bend-b));if(gain<=0)continue;
    ctx.globalAlpha=gain;ctx.drawImage(galaxyFrame(b),(.5-width/2),.593-height/2,width,height);
  }
  ctx.restore();
}
