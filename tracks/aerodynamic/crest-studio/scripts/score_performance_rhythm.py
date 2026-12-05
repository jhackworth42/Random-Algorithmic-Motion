"""Measure kick transients and the repeating mid-bass notes from the included master."""
import json
import subprocess
from pathlib import Path

import numpy as np
from scipy.ndimage import gaussian_filter1d, median_filter
from scipy.signal import find_peaks, stft

dist = Path(__file__).resolve().parents[1] / "dist"
score = json.JSONDecoder().raw_decode((dist/"index.html").read_text().split("const CUES=")[1])[0]
sections = [row[0] for row in score["sections"]]
raw = subprocess.check_output(["ffmpeg","-loglevel","error","-i",str(dist/"aerodynamic.mp3"),
                               "-ar","16000","-ac","1","-f","f32le","-"])
freq, times, spectrum = stft(np.frombuffer(raw,"<f4"),16000,nperseg=1024,noverlap=944)
mag = np.abs(spectrum)
low = mag[(freq>=32)&(freq<=125)]
attack = np.maximum(0,low-median_filter(low,size=(1,25)))
power = np.linalg.norm(attack,axis=0)
# Require a short low-end impact, then rank by both impact and bass body.
indices,_ = find_peaks(power, distance=34, prominence=np.percentile(power,85)*.4)
indices = [i for i in indices if sections[1]<=times[i]<sections[3] or sections[4]<=times[i]<sections[6]]
weight = {i:power[i]*np.linalg.norm(low[:,i]) for i in indices}
scale = max(weight.values())
kicks = []
for i in sorted(indices,key=weight.get,reverse=True):
    if any(abs(times[i]-t)<12*60/score["bpm"] for t,_ in kicks):continue
    start=i
    while start>i-9 and power[start-1]>.18*power[i]:start-=1
    kicks.append((round(float(times[start]),3),round(float(np.sqrt(weight[i]/scale)),3)))
kicks.sort()

# Follow four-bar phrases at the entrance, then the two-bar downbeats of Full Groove.
def kick_onset(i):
    j=i
    while j>max(0,i-10) and power[j-1]>.18*power[i]:j-=1
    return round(float(times[j]),3)

kicks=[hit for hit in kicks if hit[0]>=sections[4]-.06]
beat=60/score["bpm"]
for section in (1,2):
    accents=[]
    phrase_beats = 8 if section == 2 else 16
    for target in np.arange(sections[section],sections[section+1]-.1,phrase_beats*beat):
        window=np.flatnonzero(abs(times-target)<=.10)
        peak=window[np.argmax(power[window])]
        accents.append((max(sections[section],kick_onset(peak)),float(power[peak])))
    reference=np.percentile([s for _,s in accents],65) if section==2 else max(s for _,s in accents)
    kicks.extend((t,round(min(1.,s/reference),3)) for t,s in accents)
kicks.sort()

drums,_=find_peaks(power,distance=44,prominence=.045)
drums=[i for i in drums if sections[7]<=times[i]<sections[8]]
drum_reference=np.percentile(power[drums],90)
outro_drums=[[kick_onset(i),round(min(1,float(power[i]/drum_reference)),3)] for i in drums
            if power[i]>=.50*drum_reference and kick_onset(i)>=sections[7]]

mask=(times>=sections[7])&(times<sections[8])
mid=mag[(freq>=180)&(freq<=700)][:,mask]
flux=gaussian_filter1d(np.maximum(0,np.diff(mid,axis=1,prepend=mid[:,:1])).sum(axis=0),1)
peaks,_=find_peaks(flux,distance=16,prominence=np.percentile(flux,78)*.45)
notes=[]
for peak in peaks:
    start=peak
    while start>max(0,peak-7) and flux[start-1]>.32*flux[peak]:start-=1
    notes.append([round(float(times[mask][start]),3),round(min(1,float(flux[peak]/np.percentile(flux,97))),3)])
(dist/"performance-rhythm.js").write_text("const RHYTHM="+json.dumps(dict(kicks=kicks,outro=notes,outroDrums=outro_drums),separators=(",",":"))+";\n")
print("Stage at .80:", [t for t,s in kicks if s>=.8], "outro attacks:",len(notes))

# Keep the focused listening track aligned with the exact events that light the shell.
from scipy.signal import butter, sosfilt
sr=16000
clip=np.frombuffer(raw,"<f4")[round(sections[7]*sr):round(sections[8]*sr)]
drum_audio=sosfilt(butter(3,[32,145],fs=sr,btype="bandpass",output="sos"),clip)
gate=np.zeros(len(clip))
for at, strength in outro_drums:
    i=round((at-sections[7])*sr)
    span=gate[i:i+round(.32*sr)]
    age=np.arange(len(span))/sr
    span[:]=np.maximum(span,np.minimum(1,age/.006)*np.exp(-age/.11))
guide=drum_audio*gate
subprocess.run(["ffmpeg","-v","error","-y","-f","f32le","-ar",str(sr),"-ac","1","-i","-",
                "-b:a","80k",str(dist/"outro-drum-guide.mp3")],
               input=(guide*.85/max(abs(guide))).astype("<f4").tobytes(),check=True)
