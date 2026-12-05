"""Estimate pitches in the shipped mix. Null denotes an ambiguous observation."""
import hashlib
import json
from pathlib import Path
import subprocess

import numpy as np

dist = Path(__file__).resolve().parents[1] / "dist"
audio = dist / "aerodynamic.mp3"
cues, _ = json.JSONDecoder().raw_decode((dist / "index.html").read_text().split("const CUES=")[1])
rate = 22050
def samples(path):
    pcm = subprocess.check_output(["ffmpeg", "-loglevel", "error", "-i", str(path),
                                   "-ac", "1", "-ar", str(rate), "-f", "f32le", "-"])
    return np.frombuffer(pcm, dtype="<f4")


def pitch(signal, start, duration, low, high):
    frame = signal[int(start*rate):int((start+duration)*rate)]
    if len(frame) < 400 or np.std(frame) < .004:
        return None
    spectrum = abs(np.fft.rfft(frame * np.hanning(len(frame)), 8192))
    bins = np.arange(len(spectrum))
    midi = np.arange(low, high+1)
    freq = 440 * 2**((midi-69)/12) * 8192/rate
    scores = np.zeros_like(freq)
    for harmonic, weight in enumerate([1, .65, .42, .26], 1):
        center = freq * harmonic
        peak = np.interp(center, bins, spectrum)
        floor = .5*(np.interp(center*.945, bins, spectrum)+np.interp(center*1.059, bins, spectrum))
        scores += weight*np.maximum(0, peak-floor)
    best, runner = np.argsort(scores)[-2:][::-1]
    if scores[best] < .1 or scores[runner] > .86*scores[best]:
        return None
    return int(midi[best])


lead = cues["leadNotes"]
mix = samples(audio)
notes = [pitch(mix, t+.008, min(.11, max(.035, (lead[i+1][0]-t-.012) if i+1<len(lead) else .1)), 53, 90)
         for i,(t,_) in enumerate(lead)]
step = 60/cues["bpm"]/4
bass_signal = samples(dist / "bass-guide.mp3")
bass = [pitch(bass_signal, i*step+.01, .16, 28, 55) for i in range(int(cues["dur"]/step)+1)]
score = dict(sha256=hashlib.sha256(audio.read_bytes()).hexdigest(), step=step, bass=bass, lead=notes)
(dist/"pitches.js").write_text("const PITCHES="+json.dumps(score,separators=(",",":"))+";\n")
print("confident observations, lead/bass:", sum(x is not None for x in notes), sum(x is not None for x in bass))
