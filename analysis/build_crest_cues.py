"""Per-frame light cues (30 fps) for the Crest choreography page.

Writes analysis data only (envelopes, spectra, events, per-bar maps); no audio is stored.
Kick and hi-hat signals use only the percussive part of the sound, so fast tonal notes
(the solo) are not read as drum hits. The lead uses only the tonal part.

  python analysis/build_crest_cues.py --audio "/path/to/02 Aerodynamic.mp3" \
    --authored tracks/aerodynamic/crest-authored.json \
    --stage-look tracks/aerodynamic/stage-look.json \
    --out work/aerodynamic/crest-cues.json
"""
import argparse, hashlib, json
from pathlib import Path
import numpy as np, librosa

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--audio', required=True); ap.add_argument('--authored', required=True)
    ap.add_argument('--stage-look', required=True); ap.add_argument('--out', required=True)
    a = ap.parse_args()
    au = json.load(open(a.authored)); look = json.load(open(a.stage_look))
    with Path(a.audio).open('rb') as source:
        audio_hash = hashlib.file_digest(source, 'sha256').hexdigest()
    if audio_hash != au['source_audio_sha256']:
        ap.error('the recording does not match the authored Crest clock')
    Path(a.out).parent.mkdir(parents=True, exist_ok=True)
    B = 60 / au['bpm']; T0 = au['t0']
    y, sr = librosa.load(a.audio, sr=22050, mono=True)
    hop = 245; Dc = librosa.stft(y, n_fft=2048, hop_length=hop); S = np.abs(Dc)
    Hc, Pc = librosa.decompose.hpss(Dc, margin=3.0); SH, SP = np.abs(Hc), np.abs(Pc)
    f = librosa.fft_frequencies(sr=sr, n_fft=2048); fps = sr / hop; n = S.shape[1]; tt = np.arange(n) / fps
    idx = np.round(np.arange(0, n / fps, 1 / 30) * fps).astype(int); idx = idx[idx < n]
    q = lambda x: ''.join(str(int(round(v * 9))) for v in np.clip(np.asarray(x)[idx], 0, 1))

    def en(lo, hi, M=S):
        m = (f >= lo) & (f < hi)
        if not m.any(): m = np.abs(f - (lo + hi) / 2) == np.abs(f - (lo + hi) / 2).min()
        return M[m].mean(0)
    def flux(lo, hi, M=S):
        X = np.log1p(M[(f >= lo) & (f < hi)] * 10); return np.concatenate([[0], np.maximum(0, np.diff(X, axis=1)).sum(0)])
    def norm(x, p=99): return np.clip(x / np.percentile(x, p), 0, 1)
    def envelope(x, ref, decay, thr):
        x = np.clip(x / ref, 0, 1.5); out = np.zeros_like(x); v = 0
        for i, z in enumerate(x):
            v *= np.exp(-decay / fps)
            if z > thr and z > v * 0.8: v = max(v, min(1, z * 1.1))
            out[i] = v
        return out
    bar_s = lambda b: T0 + b * 4 * B
    g0, g1 = au['groove_reference_bars']; gm = (tt >= bar_s(g0 - 1)) & (tt < bar_s(g1))

    sm = lambda x, k=9: np.convolve(x, np.ones(k) / k, 'same')
    rms = librosa.feature.rms(y=y, frame_length=2048, hop_length=hop)[0][:n]
    level, bass, mid = norm(sm(rms)), norm(sm(en(40, 120))), norm(sm(en(300, 1500)))
    # drums from the percussive part, normalised to the full groove
    kf, hf = flux(40, 120, SP), flux(7000, 11000, SP)
    kick = envelope(kf, np.percentile(kf[gm], 97), 7, 0.35); hat = envelope(hf, np.percentile(hf[gm], 97), 14, 0.35)
    kn = kf / np.percentile(kf[gm], 99.5); bn = en(40, 150, SP) / np.percentile(en(40, 150, SP)[gm], 99)
    pk = librosa.util.peak_pick(kn, pre_max=6, post_max=6, pre_avg=10, post_avg=10, delta=0.08, wait=20)
    bigbeats = [[round(float(p / fps), 3), round(float(min(1, kn[p] * 0.6 + bn[p] * 0.4)), 2)] for p in pk if kn[p] > 0.25]
    # lead from the tonal part
    e = np.log1p(en(900, 4000, SH) * 40)
    lead = np.clip((sm(e, 5) - np.percentile(e, 30)) / (np.percentile(e, 99) - np.percentile(e, 30)), 0, 1)
    lf = flux(900, 4000, SH); lf = lf / np.percentile(lf, 99.5); lead_on = envelope(lf, 1, 10, 0.35)
    # one event per lead note from the solo on: timing and strength only (no pitch)
    Dn = librosa.stft(y, n_fft=2048, hop_length=128); Hn, _ = librosa.decompose.hpss(Dn, margin=3.0); SHn = np.abs(Hn); fpn = sr / 128
    Xn = np.log1p(SHn[(f >= 900) & (f < 4000)] * 10); fln = np.concatenate([[0], np.maximum(0, np.diff(Xn, axis=1)).sum(0)]); fln /= np.percentile(fln, 99.5)
    en_n = np.convolve(np.log1p(SHn[(f >= 900) & (f < 4000)].mean(0) * 40), np.ones(15) / 15, 'same')
    lead_n = np.clip((en_n - np.percentile(en_n, 30)) / (np.percentile(en_n, 99) - np.percentile(en_n, 30)), 0, 1)
    pkn = librosa.util.peak_pick(fln, pre_max=5, post_max=5, pre_avg=20, post_avg=20, delta=0.06, wait=int(0.07 * fpn))
    solo_t = next(s_[0] for s_ in au['sections'] if s_[1] == 'Solo')
    lead_notes = [[round(float(p / fpn), 3), round(float(min(1, fln[p])), 2)] for p in pkn if p / fpn >= solo_t - 0.05 and lead_n[p] > 0.3]
    # spectra
    def logbins(k, top):
        edges = 40 * np.power(top / 40, np.arange(k + 1) / k)
        X = np.log1p(np.stack([en(edges[i], edges[i + 1]) for i in range(k)]) * 30)
        lo, hi = np.percentile(X, 20, axis=1, keepdims=True), np.percentile(X, 99.5, axis=1, keepdims=True)
        return np.clip((X - lo) / (hi - lo), 0, 1)
    bins16, bins32 = logbins(16, 12000), logbins(32, 14000)
    C = librosa.feature.chroma_stft(S=S ** 2, sr=sr, n_fft=2048, hop_length=hop)
    C = C / (C.max(0, keepdims=True) + 1e-9) * np.clip(rms / 0.2, 0, 1)

    # per-bar maps
    nbars = int((n / fps - T0) / (4 * B))
    sl = lambda b: slice(int(bar_s(b) * fps), int(bar_s(b + 1) * fps))
    layers = {}
    for name, arr in {'Kick': en(40, 120, SP), 'Hats': en(7000, 11000, SP)}.items():
        ref = np.percentile([arr[sl(b)].mean() for b in range(g0 - 1, g1)], 90)
        layers[name] = [round(float(min(1, arr[sl(b)].mean() / ref)), 2) for b in range(nbars)]
    for name, arr in {'Bass': en(40, 250), 'Chords': en(300, 2000), 'Lead': en(2000, 5000)}.items():
        v = np.array([arr[sl(b)].mean() for b in range(nbars)]); layers[name] = [round(float(x), 2) for x in np.clip(v / np.percentile(v, 98), 0, 1)]
    X = np.array([np.concatenate([C[:, sl(b)].mean(1), np.log1p(S[:, sl(b)].mean(1)[::64][:16])]) for b in range(nbars)])
    X /= np.linalg.norm(X, axis=1, keepdims=True) + 1e-9; loops, cents = [], []
    for v in X:
        sims = [float(v @ c / np.linalg.norm(c)) for c in cents]
        if sims and max(sims) > 0.985: loops.append(int(np.argmax(sims)))
        else: cents.append(v.copy()); loops.append(len(cents) - 1)
    Ch = librosa.feature.chroma_cqt(y=librosa.effects.harmonic(y, margin=3), sr=sr, hop_length=512); cf = sr / 512
    r5 = librosa.feature.rms(y=y, hop_length=512)[0]; notes = []
    for b in range(nbars):
        s0, e0 = int(bar_s(b) * cf), int(bar_s(b + 1) * cf); c = Ch[:, s0:e0].mean(1); c = c / (c.max() + 1e-9)
        notes.append(np.clip((c - 0.2) / 0.8, 0, 1) ** 1.5 * (0.35 + 0.65 * min(1, r5[s0:e0].mean() / np.percentile(r5, 60))))
    notes = np.array(notes)
    # harmony weights per beat against the stage-look palette keys
    PC = {'C': 0, 'C#': 1, 'D': 2, 'D#': 3, 'E': 4, 'F': 5, 'F#': 6, 'G': 7, 'G#': 8, 'A': 9, 'A#': 10, 'B': 11}
    names = list(look['palettes']); T = np.zeros((len(names), 12))
    for i, nm in enumerate(names):
        qual = 'dim' if nm.endswith('dim') else 'm' if nm.endswith('m') else ''; r = PC[nm[:len(nm) - len(qual)]]
        T[i, [r, (r + (3 if qual else 4)) % 12, (r + (6 if qual == 'dim' else 7)) % 12]] = 1
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    nbeats = int((len(y) / sr - T0) / B); W = []
    for b in range(nbeats):
        c = Ch[:, int((T0 + b * B) * cf):int((T0 + (b + 1) * B) * cf)].mean(1); c /= np.linalg.norm(c) + 1e-9
        s = T @ c; w = np.exp((s - s.max()) * 12); W.append(w / w.sum())
    W = np.array(W); Ws = W.copy(); Ws[1:-1] = 0.25 * W[:-2] + 0.5 * W[1:-1] + 0.25 * W[2:]
    # 16-step rhythm weights per authored section
    steps = {}
    kfl, hfl, cfl = flux(40, 120), flux(7000, 11000), flux(1500, 4000)
    for name, (b0, b1) in au['step_sections'].items():
        acc = np.zeros(16)
        for bar in range(b0 - 1, b1):
            for st in range(16):
                i = int((T0 + (bar * 4 + st / 4) * B) * fps); w = slice(max(0, i - 3), i + 5)
                acc[st] += kfl[w].max() + 0.6 * hfl[w].max() + 0.6 * cfl[w].max()
        steps[name] = [round(float(x), 2) for x in acc / acc.max()]

    out = {'source_audio_sha256': audio_hash, 'fps': 30, 'dur': round(float(n / fps), 2), 'bpm': au['bpm'], 't0': T0, 'bells': au['bells'], 'sections': au['sections'],
           'level': q(level), 'bass': q(bass), 'kick': q(kick), 'hat': q(hat), 'mid': q(mid), 'lead': q(lead), 'leadOn': q(lead_on),
           'bins': [q(r) for r in bins16], 'bins32': [q(r) for r in bins32], 'chroma': [q(r) for r in C],
           'bigbeats': bigbeats, 'leadNotes': lead_notes, 'steps': steps, 'layers': layers, 'loops': loops, 'nbars': nbars,
           'notes': [[round(float(x), 2) for x in notes[:, i]] for i in range(12)],
           'harmony': {'keys': names, 'w': [''.join(str(int(round(x * 9))) for x in Ws[:, i]) for i in range(len(names))], 'palettes': look['palettes']}}
    json.dump(out, open(a.out, 'w'), separators=(',', ':'))
    print(f'{a.out}: {nbars} bars, {len(bigbeats)} big beats, {len(idx)} frames')

if __name__ == '__main__':
    main()
