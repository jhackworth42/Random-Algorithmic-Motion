"""Estimate the sustained upper harmonic layer of the outro and export its listening guide."""
import json
import subprocess
from pathlib import Path

import numpy as np
from scipy.ndimage import gaussian_filter1d, median_filter
from scipy.signal import istft, stft

dist = Path(__file__).resolve().parents[1] / "dist"
score = json.JSONDecoder().raw_decode((dist/"index.html").read_text().split("const CUES=")[1])[0]
start, end = [score["sections"][i][0] for i in (7, 8)]
sr, hop = 16000, 160
raw = subprocess.check_output(["ffmpeg","-v","error","-ss",str(start),"-i",str(dist/"aerodynamic.mp3"),
                              "-t",str(end-start),"-ar",str(sr),"-ac","1","-f","f32le","-"])
freq, time, spectrum = stft(np.frombuffer(raw,"<f4"),sr,nperseg=2048,noverlap=2048-hop)
mag = np.abs(spectrum)
held = median_filter(mag,size=(1,39))
transient = median_filter(mag,size=(19,1))
mask = held**2 / (held**2 + (2*transient)**2 + 1e-12)
# Suppress short pitched notes as well as drum attacks.
mask *= np.minimum(1,held/(mag+1e-9))
band = np.clip((freq-480)/220,0,1)*np.clip((3600-freq)/900,0,1)
harmonic = spectrum * mask * band[:,None]
power = abs(harmonic)**2
level = gaussian_filter1d(np.sqrt(power.sum(axis=0)),9)
centroid = gaussian_filter1d((freq@power)/(power.sum(axis=0)+1e-10),23)
def pack(x,low,high):
    return np.round(255*np.clip((x-low)/(high-low),0,1))[::4].astype(int).tolist()
values = dict(start=start,end=end,fps=25,level=pack(level,0,np.percentile(level,98)),
              bend=pack(centroid,*np.percentile(centroid,[5,95])))
(dist/"synth-cues.js").write_text("const SYNTH="+json.dumps(values,separators=(",",":"))+";\n")
_, guide = istft(harmonic,sr,nperseg=2048,noverlap=2048-hop)
guide = (.88*guide/max(abs(guide))).astype("<f4")
subprocess.run(["ffmpeg","-v","error","-y","-f","f32le","-ar",str(sr),"-ac","1","-i","-",
                "-b:a","96k",str(dist/"outro-synth-guide.mp3")],input=guide.tobytes(),check=True)
