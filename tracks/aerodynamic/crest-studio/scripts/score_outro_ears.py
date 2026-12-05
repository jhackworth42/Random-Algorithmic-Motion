"""Score the earpieces from attacks in the outro's extracted bass guide."""
import json
import subprocess
from pathlib import Path

import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.signal import find_peaks, stft

dist = Path(__file__).resolve().parents[1] / 'dist'
score = json.JSONDecoder().raw_decode((dist/'index.html').read_text().split('const CUES=')[1])[0]
start, end = (score['sections'][i][0] for i in (7, 8))
pcm = subprocess.check_output(['ffmpeg','-loglevel','error','-i',str(dist/'bass-guide.mp3'),
                               '-ar','12000','-ac','1','-f','f32le','-'])
audio = np.frombuffer(pcm, '<f4')
clip = audio[round(start*12000):round(end*12000)]
freq, times, spectrum = stft(clip, 12000, nperseg=768, noverlap=708)
mag = abs(spectrum[(freq>=30)&(freq<=230)])
flux = gaussian_filter1d(np.maximum(0,np.diff(mag,prepend=mag[:,:1],axis=1)).sum(axis=0),1)
peaks,_ = find_peaks(flux, prominence=np.percentile(flux,85)*.38, distance=22)
pitches = json.loads((dist/'pitches.js').read_text().split('=',1)[1].rstrip(';\n'))
events=[]
for peak in peaks:
    onset=peak
    while onset>max(0,peak-8) and flux[onset-1]>.35*flux[peak]:
        onset-=1
    t=start+times[onset]
    pitch=pitches['bass'][int((t+.065)/pitches['step'])]
    strength=min(1,flux[peak]/np.percentile(flux,97))
    events.append([round(t,3),pitch,round(float(strength),3)])
assert events and all(start<=t<end for t,_,_ in events)
(dist/'ear-cues.js').write_text('const EAR_NOTES='+json.dumps(events,separators=(',',':'))+';\n')
print(len(events),'bass attacks;',sum(n is not None for _,n,_ in events),'with estimated pitch')
