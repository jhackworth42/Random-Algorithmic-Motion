"""Bake the approved Gravity Well shell lighting against the Thomas front outline."""
import base64
import io
import json
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import binary_closing, binary_fill_holes, distance_transform_edt, gaussian_filter

dist=Path(__file__).resolve().parents[1]/'dist'
atlas=json.JSONDecoder().raw_decode((dist/'index.html').read_text().split('const THOMAS=')[1])[0]
s=320
base=np.asarray(Image.open(io.BytesIO(base64.b64decode(atlas['outline']))).resize((s,s),Image.Resampling.LANCZOS),float)
edge=np.maximum(base.max(2)-6,0)
mask=binary_fill_holes(binary_closing(edge>10,iterations=3))
for row in mask:
    low=np.flatnonzero(row)
    if len(low): row[low[0]:low[-1]+1]=True
depth=distance_transform_edt(mask)
y,x=np.mgrid[:s,:s]
xx=(x-160)/124
def glow(v):return v+.60*gaussian_filter(v,1.7)+.25*gaussian_filter(v,4)
for pitch_index,n in enumerate([0,.5,1]):
 sheet=Image.new('RGB',(s*5,s*5))
 for i in range(25):
  a=i/24
  axis=np.arange(s);dx=abs(x-160)
  top_seam=130+np.argmax(edge[130:164],axis=0)
  bottom_seam=192+np.argmax(edge[192:226],axis=0)
  from scipy.ndimage import median_filter
  top_seam=median_filter(top_seam,7);bottom_seam=median_filter(bottom_seam,7)
  dome=np.clip((top_seam[None,:]-y-4)/6,0,1)*(y<157)*(dx<106)
  jaw=np.clip((y-bottom_seam[None,:]-5)/6,0,1)*(y>203)*(dx<94)
  # Curvature rolls the scan lines up at the temples. A softer second wave reaches the cheeks.
  roll=20*(1-np.sqrt(np.maximum(.015,1-(dx/107)**2)))
  depression=(9+22*a)*np.exp(-((xx-.07*(n-.5))/.49)**2)
  coord=y+roll-depression*np.exp(-((y-118)/103)**2)
  bandshell=np.exp(-(np.sin(coord*np.pi/8.6)/.32)**2)
  cheekcoord=y+.32*abs(x-160)-(.55*depression+7*a)
  cheeks=np.exp(-(np.sin(cheekcoord*np.pi/8.2)/.34)**2)
  # A low continuous fill keeps the upper shell legible between notes.
  region=mask*np.clip(depth/3,0,1)
  cover=np.maximum(dome,jaw)*region
  lit=region*(dome*bandshell+jaw*cheeks)*(.70+.30*np.sqrt(np.maximum(0,1-(dx/119)**2)))
  light=glow(lit)*(51+91*a)*cover
  reserved=((y>=top_seam[None,:])&(y<=bottom_seam[None,:]+3)&(dx<98)&(y>=157)&(y<217))|((y>=197)&(y<=218)&(dx<65))
  from scipy.ndimage import gaussian_filter1d
  ridge=110+np.argmax(edge[110:124,69:251],axis=0)
  ridge=gaussian_filter1d(np.interp(axis,np.arange(69,251),ridge),1.25)[None,:]
  top_seam=gaussian_filter1d(top_seam.astype(float),3)
  d=y-ridge
  # Treat the projecting brow as its own face. Its filaments follow the bevel.
  u=np.clip(d/np.maximum(10,top_seam[None,:]-ridge),0,1)
  # Lines interpolate between the scanned edges. Convex mid-face bows more than its edges.
  v=np.clip(1-(dx/106)**2,0,1)
  arc=np.sin(np.pi*u)*v*(.105+.045*a)
  phase=4.6*(u-arc)-.35
  core=np.exp(-(np.sin(np.pi*phase)/.33)**2)
  halo=np.exp(-(np.sin(np.pi*phase)/.71)**2)
  glaze=(.10+.19*np.cos(np.pi*(u-.4))**2)*(.7+.3*v)
  bevel=(glaze+.80*core+.16*halo)*(59+38*a)
  face=np.clip(d/3,0,1)*np.clip((top_seam[None,:]-y-1)/3,0,1)*region
  face*=np.clip((94+12*u-dx)/2.5,0,1)
  exterior=dx<106
  light=np.where(exterior&(d>0)&(y<top_seam[None,:]),bevel*face,light)
  light*=np.where(exterior,np.clip((abs(d)-1)/2.5,0,1),1)
  protected=reserved|((abs(d)<2)&exterior)
  light[protected]=0
  assert np.all(light[protected]==0)
  tile=np.uint8(np.clip(light[:,:,None]*np.array([.52,.88,.98]),0,255))
  sheet.paste(Image.fromarray(tile),(s*(i%5),s*(i//5)))
 sheet.save(dist/f'gravity-well-{pitch_index}.webp',lossless=True,method=4)
