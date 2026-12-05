"""Extract three listening guides and their lighting cues from the bundled master."""
from pathlib import Path
import base64
import json
import subprocess
import numpy as np
from scipy import signal, ndimage

dist=Path(__file__).resolve().parents[1]/'dist'
cues=json.JSONDecoder().raw_decode((dist/'index.html').read_text().split('const CUES=')[1])[0]
sr, hop, size=24000,240,1536
raw=subprocess.check_output(['ffmpeg','-loglevel','error','-i',str(dist/'aerodynamic.mp3'),'-ar',str(sr),'-ac','2','-f','f32le','-'])
pcm=np.frombuffer(raw,'<f4').reshape(-1,2)
beat=60/cues['bpm']
bar=beat*4
origin=cues['t0']
def spec(channel):
    return signal.stft(pcm[:,channel],sr,nperseg=size,noverlap=size-hop)[2]
left=spec(0)
right=spec(1)
mag=(abs(left)+abs(right))*.5
freq=np.fft.rfftfreq(size,1/sr)
# Separation by persistence: sustained pitches persist in time, attacks span frequencies.
harm=ndimage.median_filter(mag,size=(1,19))**2
perc=ndimage.median_filter(mag,size=(17,1))**2
pm=perc/(harm+perc+1e-12)
bass=(1-pm)/(1+(freq[:,None]/230)**6)
low=pm/(1+(freq[:,None]/165)**6)
def inverse(z):
    return signal.istft(z,sr,nperseg=size,noverlap=size-hop)[1][:len(pcm)]
def encode(name,channels):
    a=np.stack(channels,axis=1)
    a*=min(4,.92/max(.01,abs(a).max()))
    subprocess.run(['ffmpeg','-y','-loglevel','error','-f','f32le','-ar',str(sr),'-ac',str(a.shape[1]),'-i','-','-b:a','80k',str(dist/(name+'.mp3'))],input=a.astype('<f4').tobytes(),check=True)
def packed(a):
    return base64.b64encode(np.round(np.clip(a,0,1)*255).astype('uint8').tobytes()).decode()
def normalize(x):
    return np.clip(x/max(1e-9,np.percentile(x,97)),0,1)
bass_energy=np.sqrt(np.sum((mag*bass)**2,axis=0))
# Find measured low-drum attacks. The beat grid only groups triples after detection.
kick_energy=np.sqrt(np.sum((mag*low)**2,axis=0))
peaks,_=signal.find_peaks(kick_energy,distance=12,prominence=.055*np.percentile(kick_energy,97))
attacks=[]
for p in peaks:
    start=max(0,p-10)
    attack=start+np.argmax(np.diff(kick_energy[start:p+1])) if p>start else p
    attacks.append(attack)
triples=[]
for k in range(8,105):
    times=origin+k*bar+np.array([0,.75,1.5])*beat
    ix=[min(range(len(attacks)),key=lambda j:abs(attacks[j]/100-t)) for t in times]
    if all(abs(attacks[j]/100-t)<.085 and kick_energy[peaks[j]]>.15*np.percentile(kick_energy,97) for j,t in zip(ix,times)):
        triples.extend([[round(attacks[j]/100,3),lane,round(float(normalize(kick_energy)[peaks[j]]),3)] for lane,j in enumerate(ix)])
# The rhythm continues under the lead in the second groove. Use arrangement
# boundaries to route it, and use the measured percussion for each band's level.
upper=mag*pm
reference_bars=[range(8,16),range(48,56)]
windows=[[cues['sections'][a][0],cues['sections'][b][0]] for a,b in [(1,3),(4,6)]]
reference_index=np.arange(mag.shape[1])*.01>=windows[1][0]
# Keep only the frequencies/phase positions present in the reference rhythm.
phase=np.arange(mag.shape[1])*.01
templates=[]
for bars in reference_bars:
    inds=np.clip(np.round((origin+np.array(bars)[:,None]*bar+np.arange(195)[None,:]*bar/195)*100).astype(int),0,mag.shape[1]-1)
    templates.append(ndimage.maximum_filter1d(np.median(upper[:,inds],axis=1),5,axis=1,mode='wrap'))
idx=np.floor(((phase-origin)%bar)/bar*195).astype(int)
reference=np.where(reference_index==0,templates[0][:,idx],templates[1][:,idx])
radio=pm*np.minimum(1,reference/(upper+1e-8))*(1/(1+(380/np.maximum(freq[:,None],1))**6))
activity=np.zeros_like(phase)
for a,b in windows:
    activity=np.maximum(activity,np.clip((phase-a)/.025,0,1)*np.clip((b-phase)/.035,0,1))
radio*=activity
encode('radio-guide',[inverse(z*radio) for z in [left,right]])
encode('bass-guide',[inverse((left+right)*bass*.5)])
kick_gate=np.zeros_like(phase)
for t,_,_ in triples:
    kick_gate=np.maximum(kick_gate,np.clip((phase-t+.02)/.02,0,1)*np.exp(-np.maximum(phase-t,0)/.11)*(phase<t+.24))
encode('brim-guide',[inverse((left+right)*low*kick_gate*.5)])
band_edges=np.geomspace(350,11500,17)
def visor(z):
    m=abs(z[:,::2])*radio[:,::2]
    bins=np.stack([np.sqrt((m[(freq>=a)&(freq<b)]**2).sum(axis=0)) for a,b in zip(band_edges,band_edges[1:])],axis=1)
    return bins
stereo=np.column_stack((visor(left),visor(right)))
scale=np.maximum(np.percentile(stereo[stereo.max(axis=1)>0],90,axis=0).reshape(2,16).max(axis=0),.00005)
stereo=(stereo/np.tile(scale,2))**.65
data=dict(windows=windows,triples=triples,bass=packed(normalize(bass_energy)),radio=packed(stereo))
(dist/'part-cues.js').write_text('const PARTS='+json.dumps(data,separators=(',',':'))+';\n')
print('windows',windows,'triples',len(triples)//3,'first',triples[:6])
