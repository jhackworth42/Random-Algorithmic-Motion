"""Measure short treble attacks independently on each side of the stereo mix."""
import base64
import subprocess

import numpy as np


def visor_score(recording):
    rate, fps, size = 32000, 100, 640
    pcm = subprocess.run(
        ['ffmpeg', '-loglevel', 'error', '-i', 'pipe:0', '-ac', '2', '-ar', str(rate),
         '-f', 'f32le', 'pipe:1'], input=recording, capture_output=True, check=True).stdout
    samples = np.frombuffer(pcm, '<f4').reshape(-1, 2)
    padded = np.pad(samples, ((size//2, size//2), (0, 0)))
    frames = np.lib.stride_tricks.sliding_window_view(padded, size, axis=0)[::rate//fps]
    freq = np.fft.rfftfreq(size, 1/rate)
    edges = np.geomspace(4500, 14000, 9)
    bands = [(freq >= a) & (freq < b) for a,b in zip(edges, edges[1:])]
    energy = np.empty((len(frames), 2, len(bands)), np.float32)
    for i in range(0, len(frames), 256):
        chunk = frames[i:i+256]
        mag = abs(np.fft.rfft(chunk*np.hanning(size)))
        energy[i:i+len(chunk)] = np.stack([mag[:,:,mask].mean(axis=2) for mask in bands], axis=2)
    novelty = np.maximum(0, energy - np.pad(energy[:-2], ((2,0),(0,0),(0,0))))
    # Shared gain for both ears preserves the balance across the stereo image.
    ref = np.maximum(np.percentile(novelty, 99.5, axis=(0,1)), .03)
    attacks = np.clip((novelty/ref-.15)/.85, 0, 1)
    for i in range(1,len(attacks)):
        attacks[i] = np.maximum(attacks[i], attacks[i-1]*np.exp(-1/(fps*.042)))
    raw = np.rint(attacks*255).astype('uint8')
    return dict(fps=fps, bands=len(bands), data=base64.b64encode(raw.tobytes()).decode())
