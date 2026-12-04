"""Find recurring tonal components in the full mix and align them with Crest's clock."""
import numpy as np
from scipy.ndimage import median_filter
from scipy.signal import find_peaks
from sklearn.decomposition import NMF


def tonal_score(lab, cues):
    hz = lab['spectrum_hz']
    times = lab['spectrum_time']
    db = lab['spectrum_db']
    # Median across time attenuates brief broadband hits. Keep attacks from the Lab
    # as independent evidence for the timing of each component.
    power = 10 ** ((db - db.max()) / 20)
    harmonic = median_filter(power, size=(7, 1))
    keep = (hz >= 100) & (hz <= 5000)
    matrix = np.sqrt(harmonic[:, keep].clip(0))
    model = NMF(n_components=6, init='nndsvda', random_state=1847, max_iter=500)
    weights = model.fit_transform(matrix)
    bases = model.components_
    centers = np.average(np.broadcast_to(hz[keep], bases.shape), axis=1, weights=bases)
    attacks = lab['onsets_time']
    chroma = lab['chroma']
    valid = lab['valid_audio']
    names = 'C C# D D# E F F# G G# A A# B'.split()
    layers = []
    for rank, k in enumerate(np.argsort(centers)):
        strength = np.clip(weights[:, k] / max(np.percentile(weights[:, k], 98), 1e-8), 0, 1)
        active = median_filter(strength, size=25) >= 0.26
        edges = np.diff(np.r_[False, active, False].astype(int))
        spans = [[round(float(times[a]), 2), round(float(times[b-1]+.04), 2)]
                 for a,b in zip(np.flatnonzero(edges==1), np.flatnonzero(edges==-1)) if b-a>=8]
        peaks, _ = find_peaks(strength, prominence=.10, distance=3)
        events = []
        for i in peaks:
            t = times[i]
            if strength[i]<.26 or not active[i]: continue
            j = np.searchsorted(attacks, t)
            near = attacks[max(0,j-1):j+1]
            if len(near):
                attack = near[np.argmin(abs(near-t))]
                if abs(attack-t)<.065: t = attack
            frame = min(len(chroma)-1, np.searchsorted(lab['time'],t+.04))
            row = chroma[frame]
            order = np.argsort(row)
            note = names[order[-1]] if valid[frame] and row[order[-1]]-row[order[-2]]>.035 else None
            events.append([round(float(t),3), round(float(strength[i]),2), note])
        layers.append(dict(id=rank+1,center_hz=round(float(centers[k])),windows=spans,events=events,
                           gain=''.join(str(round(float(x)*9)) for x in strength)))
    # Compare two-bar rhythmic profiles with their chroma sequences for motif returns.
    beat=60/cues['bpm']
    starts=np.arange(cues['t0'],times[-1],8*beat)
    templates=[]; phrases=[]
    for start in starts:
        stop=min(start+8*beat,times[-1])
        if stop-start<beat: continue
        grid=np.linspace(start,stop,33)
        profile=[]
        for lo,hi in zip(grid,grid[1:]):
            rows=(lab['time']>=lo)&(lab['time']<hi)
            v=chroma[rows].mean(axis=0)
            v=v-v.mean()
            profile.extend(v / max(np.linalg.norm(v),.1))
            profile.append(float(np.count_nonzero((attacks>=lo)&(attacks<hi)))*.32)
        vec=np.array(profile);vec/=max(np.linalg.norm(vec),1e-8)
        sims=np.array([vec@template for template in templates])
        if len(sims) and sims.max()>=.82: family=int(sims.argmax())
        else: family=len(templates);templates.append(vec)
        phrases.append([round(float(start),3),round(float(stop),3),family+1])
    return dict(layers=layers,phrases=phrases,step=float(np.median(np.diff(times))),
                sections=cues['sections'], duration=cues['dur'], bigbeats=cues['bigbeats'],
                bells=cues['bells'],kick=cues['kick'],hats=cues['hat'],bass=cues['bass'],
                lead=cues['leadNotes'], fps=cues['fps'])
