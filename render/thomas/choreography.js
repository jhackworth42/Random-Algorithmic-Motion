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
