"""Refine existing note cues and find isolated quarter-beat kick accents on the master."""
import json
import subprocess
from pathlib import Path

import numpy as np
from scipy import signal

dist = Path(__file__).resolve().parents[1] / "dist"
score = json.JSONDecoder().raw_decode((dist / "index.html").read_text().split("const CUES=")[1])[0]
sr = 16000
pcm = subprocess.check_output(["ffmpeg", "-loglevel", "error", "-i", str(dist / "aerodynamic.mp3"),
                               "-ar", str(sr), "-ac", "1", "-f", "f32le", "-"])
audio = np.frombuffer(pcm, "<f4")
freq, times, spectrum = signal.stft(audio, sr, nperseg=512, noverlap=448)
magnitude = np.abs(spectrum)
def attacks(low, high):
    band = magnitude[(freq >= low) & (freq <= high)]
    return np.maximum(0, np.diff(band, axis=1, prepend=band[:, :1])).sum(axis=0)

def pick(target, radius, flux):
    indices = np.flatnonzero(abs(times-target) <= radius)
    peaks = indices[(flux[indices] >= flux[indices-1]) & (flux[indices] > flux[indices+1])]
    if not len(peaks):
        return target, 0.
    i = peaks[np.argmax(flux[peaks] * (1-.28*abs(times[peaks]-target)/radius))]
    return round(float(times[i]), 3), float(flux[i])

lead = attacks(650, 5000)
bell = attacks(400, 6000)
kick = attacks(30, 160)
notes = [pick(t,.032,lead)[0] for t,_ in score["leadNotes"]]
bells = [pick(t,.045,bell)[0] for t in score["bells"]]
assert all(b>a for a,b in zip(notes,notes[1:]))
beat = 60/score["bpm"]
accents = []
for i in range(32,288):
    if 128 <= i < 192:
        continue
    t, strength = pick(score["t0"]+i*beat,.050,kick)
    if strength:
        accents.append((t,strength))
reference = np.percentile([strength for _,strength in accents], 90)
# Allow one envelope to finish before accepting another attack.
pulses = []
for t,strength in accents:
    level = round(min(1.,strength/reference),3)
    if level >= .15 and (not pulses or t-pulses[-1][0] >= beat):
        pulses.append([t,level])
data = dict(lead=notes,bells=bells,pulses=pulses)
(dist/"attack-cues.js").write_text("const ATTACKS="+json.dumps(data,separators=(",",":"))+";\n")
print(len(notes), "solo attacks,",len(bells),"bells,",len(pulses),"eligible aura cues")
