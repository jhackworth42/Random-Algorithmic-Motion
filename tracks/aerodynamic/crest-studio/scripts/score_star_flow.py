"""Measure the returning phrase and the energy driving late-section particle travel."""
from pathlib import Path
import base64
import json
import subprocess

import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.signal import stft

dist = Path(__file__).resolve().parents[1] / "dist"
samples = subprocess.check_output(["ffmpeg","-loglevel","error","-i",str(dist/"aerodynamic.mp3"),"-ac","1","-ar","16000","-f","f32le","-"])
f,t,z = stft(np.frombuffer(samples,"<f4"),16000,nperseg=1024,noverlap=704)
mag = abs(z)
def envelope(low, high):
    return np.linalg.norm(mag[(f>=low)&(f<high)],axis=0)
phrase = gaussian_filter1d(envelope(220,2600),3)
noise = phrase[(t>=144)&(t<=147)]
threshold = max(np.median(noise)*1.40,np.percentile(noise,98)*1.15)
rise = next(i for i in np.flatnonzero((t>=147)&(phrase>threshold)) if np.min(phrase[i:i+12])>threshold)
start = round(float(t[rise]),2)
outro = 171.9
speed = np.zeros(len(t))
for lo,hi,band in [(start,outro,phrase),(outro,203.5,gaussian_filter1d(envelope(32,190),3))]:
    region=(t>=lo)&(t<hi)
    floor,peak=np.percentile(band[region],[12,94])
    speed[region]=np.clip((band[region]-floor)/(peak-floor),0,1)
first=round(start*50);last=round(203.5*50)
score={"start":start,"fps":50,"level":base64.b64encode(np.rint(speed[first:last]*255).astype('uint8')).decode()}
(dist/"star-flow.js").write_text("const STAR_FLOW="+json.dumps(score,separators=(',',':'))+";\n")
print('phrase returns',start)
