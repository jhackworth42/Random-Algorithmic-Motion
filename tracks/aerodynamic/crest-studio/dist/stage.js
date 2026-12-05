// Both renderers composite the stage before the helmet. The feathered aperture
// reserves the whole silhouette, including the transparent visor and jaw.
const stageBuffer=document.createElement('canvas');
function stageLight(dest,w,h,shape,color,energy,beat){
  if(shape==='Blackout'||energy<=0)return;
  const c=stageBuffer;if(c.width!==w||c.height!==h){c.width=w;c.height=h;}
  const x=c.getContext('2d');x.setTransform(w,0,0,h,0,0);x.clearRect(0,0,1,1);
  const e=Math.min(1,energy),phase=(beat/8)%1;
  x.save();x.strokeStyle=color;x.fillStyle=color;x.lineWidth=.002;
  const wash=x.createRadialGradient(.5,.48,.22,.5,.48,.76);
  wash.addColorStop(0,color+'08');wash.addColorStop(.57,color+'cf');wash.addColorStop(1,color+'22');
  x.globalAlpha=.08+.75*e;x.fillStyle=wash;x.fillRect(0,0,1,1);
  x.fillStyle=color;x.globalAlpha=.12+.77*e;x.beginPath();
  if(shape==='Side beams'||shape==='Edge chase'){
    for(const side of [-1,1])for(let i=-6;i<=6;i++){
      x.moveTo(.5+side*.18,.46+i*.009);x.lineTo(.5+side*.61,.46+i*(.088+.013*e));
    }
  }else if(shape==='Wireframe tunnel'||shape==='Portal'){
    for(let i=0;i<5;i++){const q=(i+phase)/5,r=.32+.27*q*q;x.rect(.5-r,.49-r*1.06,2*r,2.12*r);}
  }else if(shape==='Floor grid'||shape==='Ceiling panels'){
    for(const side of (shape==='Ceiling panels'?[-1,1]:[1])){
      for(let i=-8;i<=8;i++){x.moveTo(.5,.5);x.lineTo(.5+i*.19,.5+.55*side);}
      for(let i=0;i<10;i++){const y=.5+side*(.05+.52*((i+phase)/10)**2);x.moveTo(0,y);x.lineTo(1,y);}
    }
  }
  x.shadowColor=color;x.shadowBlur=Math.min(w,h)*.014;x.stroke();x.restore();
  x.save();x.globalCompositeOperation='destination-out';x.translate(.5,.51);x.scale(.43,.46);
  const mask=x.createRadialGradient(0,0,.97,0,0,1.13);
  mask.addColorStop(0,'#000');mask.addColorStop(1,'transparent');
  x.fillStyle=mask;x.fillRect(-3,-3,6,6);x.restore();dest.save();dest.setTransform(1,0,0,1,0,0);
  dest.globalCompositeOperation='screen';dest.drawImage(c,0,0);dest.restore();
}
