"""Build a reusable light score for one recording (bar grid, layers, loops, big beats, harmony colors).

The score is look-independent: every helmet look reads the same clock and events.
Usage:
  python analysis/build_crest_score.py --audio "/path/to/02 Aerodynamic.mp3" \
    --authored tracks/aerodynamic/crest-authored.json --stage-look tracks/aerodynamic/stage-look.json \
    --out tracks/aerodynamic/crest-score.json [--page-cues work/aerodynamic/crest-cues.json]
"""
import argparse, hashlib, json
import numpy as np, librosa

def sha256(p):
    h = hashlib.sha256()
    with open(p, 'rb') as f:
        for b in iter(lambda: f.read(1 << 20), b''): h.update(b)
    return h.hexdigest()

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--audio', required=True); ap.add_argument('--stage-look', required=True)
    ap.add_argument('--out', required=True); ap.add_argument('--page-cues')
    ap.add_argument('--authored', help='crest-authored.json: use its bpm and t0 as the shared clock')
    ap.add_argument('--bpm', type=float, default=None, help='override the detected tempo')
    a = ap.parse_args()
    y, sr = librosa.load(a.audio, sr=22050, mono=True); dur = len(y) / sr
    hop = 245; Dc = librosa.stft(y, n_fft=2048, hop_length=hop); S = np.abs(Dc); f = librosa.fft_frequencies(sr=sr, n_fft=2048)
    # percussive part only for drum layers, so fast tonal notes (e.g. the lead) are not read as kicks or hats
    _, Pc = librosa.decompose.hpss(Dc, margin=3.0); SP = np.abs(Pc)
    fps = sr / hop; n = S.shape[1]
    def en(lo, hi):
        m = (f >= lo) & (f < hi)
        if not m.any(): m = np.abs(f - (lo + hi) / 2) == np.abs(f - (lo + hi) / 2).min()
        return S[m].mean(0)
    def flux(lo, hi, M=None):
        M = S if M is None else M
        X = np.log1p(M[(f >= lo) & (f < hi)] * 10); return np.concatenate([[0], np.maximum(0, np.diff(X, axis=1)).sum(0)])
    def enp(lo, hi): return SP[(f >= lo) & (f < hi)].mean(0)

    # 1. bar grid: tempo from the beat tracker, phase from the first strong onset, refined on kick onsets
    oenv = librosa.onset.onset_strength(y=y, sr=sr, hop_length=256)
    tempo, _ = librosa.beat.beat_track(onset_envelope=oenv, sr=sr, hop_length=256, start_bpm=120)
    bpm = a.bpm or float(np.atleast_1d(tempo)[0]); B = 60 / bpm
    on = librosa.onset.onset_detect(onset_envelope=oenv, sr=sr, hop_length=256, units='time')
    t0 = float(on[0])
    kon = librosa.onset.onset_detect(onset_envelope=librosa.onset.onset_strength(y=y, sr=sr, hop_length=128, fmax=200), sr=sr, hop_length=128, units='time', delta=0.3)
    k = np.round((kon - t0) / B); m = np.abs(kon - (t0 + k * B)) < 0.08
    if m.sum() > 20:
        sol, *_ = np.linalg.lstsq(np.vstack([np.ones(m.sum()), k[m]]).T, kon[m], rcond=None); t0, B = float(sol[0]), float(sol[1])
    if a.authored:
        au = json.load(open(a.authored)); B = 60 / au['bpm']; t0 = au['t0']
    nbars = int((dur - t0) / (4 * B))

    # 2. per-bar layer presence and loop letters (chroma + coarse spectrum similarity)
    C = librosa.feature.chroma_stft(S=S ** 2, sr=sr, n_fft=2048, hop_length=hop)
    rows = {'kick': enp(40, 120), 'bass': en(40, 250), 'hats': enp(7000, 11000), 'lead': en(2000, 5000)}
    layers = {r: [] for r in rows}; feats = []
    for b in range(nbars):
        s, e = int((t0 + b * 4 * B) * fps), int((t0 + (b + 1) * 4 * B) * fps)
        for r, v in rows.items(): layers[r].append(float(v[s:e].mean()))
        feats.append(np.concatenate([C[:, s:e].mean(1), np.log1p(S[:, s:e].mean(1)[::64][:16])]))
    for r in layers:
        v = np.array(layers[r]); layers[r] = [round(float(x), 3) for x in np.clip(v / np.percentile(v, 98), 0, 1)]
    X = np.array(feats); X /= np.linalg.norm(X, axis=1, keepdims=True) + 1e-9
    loops, cents = [], []
    for v in X:
        sims = [float(v @ c / np.linalg.norm(c)) for c in cents]
        if sims and max(sims) > 0.985: loops.append(int(np.argmax(sims)))
        else: cents.append(v.copy()); loops.append(len(cents) - 1)

    # 3. big beats: kick-band onset peaks, strength mixes attack and bass level (threshold is chosen per look)
    kf = flux(40, 120, SP); kn = kf / np.percentile(kf, 99.5); bass = en(40, 150); bn = bass / np.percentile(bass, 99)
    pk = librosa.util.peak_pick(kn, pre_max=6, post_max=6, pre_avg=10, post_avg=10, delta=0.08, wait=20)
    big = [[round(float(p / fps), 3), round(float(min(1, kn[p] * 0.6 + bn[p] * 0.4)), 3)] for p in pk if kn[p] > 0.25]

    # 4. harmony color weights per beat against the stage-look palette keys
    look = json.load(open(a.stage_look)); names = list(look['palettes'])
    PC = {'C': 0, 'C#': 1, 'D': 2, 'D#': 3, 'E': 4, 'F': 5, 'F#': 6, 'G': 7, 'G#': 8, 'A': 9, 'A#': 10, 'B': 11}
    def triad(name):
        q = 'dim' if name.endswith('dim') else 'm' if name.endswith('m') else ''
        r = PC[name[:len(name) - len(q)]]; return [r, (r + (3 if q else 4)) % 12, (r + (6 if q == 'dim' else 7)) % 12]
    T = np.zeros((len(names), 12))
    for i, nm in enumerate(names): T[i, triad(nm)] = 1
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    Ch = librosa.feature.chroma_cqt(y=librosa.effects.harmonic(y, margin=3), sr=sr, hop_length=512); cf = sr / 512
    nbeats = int((dur - t0) / B); W = []
    for b in range(nbeats):
        c = Ch[:, int((t0 + b * B) * cf):int((t0 + (b + 1) * B) * cf)].mean(1); c /= np.linalg.norm(c) + 1e-9
        s = T @ c; w = np.exp((s - s.max()) * 12); W.append(w / w.sum())
    W = np.array(W); Ws = W.copy(); Ws[1:-1] = 0.25 * W[:-2] + 0.5 * W[1:-1] + 0.25 * W[2:]
    # 5. note presence per bar: how strongly each pitch class sounds across the bar (chords and melody together)
    rms5 = librosa.feature.rms(y=y, hop_length=512)[0]; notes = []
    for b in range(nbars):
        s0, e0 = int((t0 + b * 4 * B) * cf), int((t0 + (b + 1) * 4 * B) * cf)
        c = Ch[:, s0:e0].mean(1); c = c / (c.max() + 1e-9); loud = min(1, rms5[s0:e0].mean() / np.percentile(rms5, 60))
        notes.append(np.clip((c - 0.2) / 0.8, 0, 1) ** 1.5 * (0.35 + 0.65 * loud))
    notes = np.array(notes)

    score = {
        'schema_version': 1, 'kind': 'crest-light-score', 'source_audio_sha256': sha256(a.audio), 'duration': round(dur, 4),
        'grid': {'bpm': round(60 / B, 4), 'beat_s': round(B, 6), 't0': round(t0, 4), 'bars': nbars,
                 'note': 'bar b (1-based) starts at t0 + (b-1)*4*beat_s'},
        'layers_per_bar': layers, 'loop_id_per_bar': loops,
        'notes_per_bar': {'pitch_classes': ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'], 'presence': [[round(float(x), 3) for x in r] for r in notes]},
        'big_beats': {'columns': ['time_s', 'strength'], 'events': big},
        'harmony_per_beat': {'palette_keys': names, 'weights': [[round(float(x), 3) for x in r] for r in Ws],
                              'note': 'chord-template estimates used only to blend stage-look palettes'},
        'looks': {
            'A_bell_flash': {'pulse': 'halo+shockwave', 'threshold': 0.55, 'visor_by_layer': {'intro': 'strobe-flash', 'hats': 'step-sequencer', 'lead': 'oscilloscope'}},
            'B_beat_grid': {'pulse': 'halo+shockwave', 'threshold': 0.55, 'visor_by_layer': {'intro': 'scanner', 'hats': 'step-sequencer', 'bass': 'spectrum-eq', 'lead': 'step-sequencer'}},
            'C_radio': {'pulse': 'halo+shockwave', 'threshold': 0.55, 'visor': 'stereo-eq-32', 'colors': 'harmony'},
        },
    }
    json.dump(score, open(a.out, 'w'), indent=1)
    print(f'{a.out}: {60 / B:.3f} BPM, t0 {t0:.3f}s, {nbars} bars, {len(big)} big beats, {nbeats} harmony beats')

if __name__ == '__main__':
    main()
