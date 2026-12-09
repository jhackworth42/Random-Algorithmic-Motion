"""Compile every timed musical event for Aerodynamic into one event map.

The Crest X Aerodynamic player keeps its timing evidence in a dozen separate
cue files (bells, kick attacks, the three-hit brim groove, stereo hats, bass
and lead notes, outro drums, tonal components, harmony). This script reads
them all, puts every event on the shared Crest clock (bar, beat, sixteenth and
its offset from the grid) and writes a single JSON file that the Event Map
page and any renderer can route to fixtures.

    python analysis/build_event_map.py
    python analysis/build_event_map.py --out tracks/aerodynamic/event-map.json

No audio is needed: everything comes from data already in the repo.
"""
import argparse
import base64
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TRACK = ROOT / 'tracks/aerodynamic'
DIST = TRACK / 'crest-studio/dist'
NOTE_NAMES = 'C C# D D# E F F# G G# A A# B'.split()


def js_const(path, name):
    """Read `const NAME=<json>` from a cue script or the built player."""
    text = path.read_text()
    i = text.index(name + '=') + len(name) + 1
    value, _ = json.JSONDecoder().raw_decode(text[i:])
    return value


def unpack(b64):
    return base64.b64decode(b64)


class Clock:
    def __init__(self, bpm, t0):
        self.beat = 60 / bpm
        self.t0 = t0

    def place(self, t):
        """Bar (1-based), beat (1-4), sixteenth (1-4) and offset from that grid slot in ms."""
        n = round((t - self.t0) / (self.beat / 4))
        dev = (t - (self.t0 + n * self.beat / 4)) * 1000
        n = max(n, 0)
        return n // 16 + 1, (n // 4) % 4 + 1, n % 4 + 1, round(dev)


def peaks(env, fps, threshold, spacing_s, lo=None, hi=None):
    """Onsets in an envelope: local maxima above threshold, at least spacing_s apart."""
    out, last = [], -1e9
    gap = int(spacing_s * fps)
    for i in range(1, len(env) - 1):
        t = i / fps
        if lo is not None and not any(a <= t < b for a, b in zip(lo, hi)):
            continue
        v = env[i]
        if v >= threshold and v >= env[i - 1] and v > env[i + 1] and i - last >= gap:
            # back up to the rising edge so the light lands on the attack, not the crest
            j = i
            while j > 0 and env[j - 1] < env[j] and env[j - 1] > 0.35 * v:
                j -= 1
            out.append((j / fps, v))
            last = i
    return out


def build():
    authored = json.loads((TRACK / 'crest-authored.json').read_text())
    player = DIST / 'index.html'
    cues = js_const(player, 'const CUES')
    thomas = js_const(player, 'const THOMAS')['score']
    parts = js_const(DIST / 'part-cues.js', 'PARTS')
    attacks = js_const(DIST / 'attack-cues.js', 'ATTACKS')
    rhythm = js_const(DIST / 'performance-rhythm.js', 'RHYTHM')
    pitches = js_const(DIST / 'pitches.js', 'PITCHES')
    ears = js_const(DIST / 'ear-cues.js', 'EAR_NOTES')
    synth = js_const(DIST / 'synth-cues.js', 'SYNTH')
    for name, sha in [('cues', cues['source_audio_sha256']), ('pitches', pitches['sha256'])]:
        if sha != authored['source_audio_sha256']:
            raise SystemExit(f'{name} were measured on a different recording')

    clock = Clock(authored['bpm'], authored['t0'])
    sections = authored['sections']
    duration = cues['dur']
    lanes = []

    def lane(key, name, group, source, events, note, fields=()):
        rows = []
        for e in sorted(events, key=lambda e: e[0]):
            t, s = round(e[0], 3), round(float(e[1]), 2)
            bar, beat, six, dev = clock.place(t)
            rows.append([t, s, bar, beat, six, dev, *e[2:]])
        devs = [abs(r[5]) for r in rows]
        signed = sorted(r[5] for r in rows)
        lanes.append(dict(key=key, name=name, group=group, source=source, note=note,
                          columns=['t', 'strength', 'bar', 'beat', 'sixteenth', 'grid_ms', *fields],
                          count=len(rows),
                          grid_ms_median=sorted(devs)[len(devs) // 2] if devs else None,
                          grid_ms_signed_median=signed[len(signed) // 2] if signed else None,
                          events=rows))

    # Bells: four intro strikes plus the final strike that ends the track.
    final = sections[-1][0]
    lane('bell', 'Bell strikes', 'Percussion', 'crest-authored.json bells + final section',
         [[t, 1.0] for t in authored['bells']] + [[final, 1.0]],
         'Authored from the measured strikes. Each strike rings for about 1.8 s; the final one for 5 s.')

    lane('kick', 'Kick attacks', 'Percussion', 'CUES.bigbeats (percussive kick band)',
         cues['bigbeats'],
         'Every percussive low-band attack with its strength. The player only fires accents above its big-beat threshold (0.55 by default).')

    lane('brim', 'Three-hit groove', 'Percussion', 'PARTS.triples',
         [[t, s, slot] for t, slot, s in parts['triples']],
         'The off-beat kick figure that opens each two-bar phrase: three attacks, slot 0, 1, 2 in order.',
         fields=['slot'])

    lane('phrase', 'Phrase kicks', 'Percussion', 'RHYTHM.kicks',
         rhythm['kicks'], 'The opening kick of each two-bar phrase in the grooves.')

    # Stereo hats: the radio visor data is 50 frames/s x (2 sides x 16 bands).
    radio = unpack(parts['radio'])
    frames = len(radio) // 32
    side_env = [[sum(radio[f * 32 + side * 16:f * 32 + side * 16 + 16]) / (16 * 255)
                 for f in range(frames)] for side in (0, 1)]
    lo = [w[0] for w in parts['windows']]
    hi = [w[1] for w in parts['windows']]
    both = [(a + b) / 2 for a, b in zip(*side_env)]
    rows = []
    for t, v in peaks(both, 50, 0.18, 0.2, lo, hi):  # 0.2 s spacing keeps the 8th-note hat pattern
        f = min(frames - 1, round(t * 50))
        l, r = side_env[0][f], side_env[1][f]
        bal = (r - l) / max(r + l, 1e-6)  # -1 left .. +1 right
        where = 'L' if bal < -0.08 else 'R' if bal > 0.08 else 'C'
        rows.append([t, min(1, v / 0.6), round(bal, 2), where])
    lane('hats', 'Hats (stereo)', 'Percussion', 'PARTS.radio (stereo treble attacks, 50 fps)', rows,
         'Short treble attacks inside the two stereo passages. balance runs -1 (left) to +1 (right); side is L, C or R.',
         fields=['balance', 'side'])

    # Bass: one event when the 16th-note pitch track changes or re-enters, gated by the bass layer.
    bass_env = unpack(parts['bass'])
    step = pitches['step']
    rows, prev = [], None
    bars_bass = cues['layers']['Bass']
    for i, midi in enumerate(pitches['bass']):
        t = clock.t0 + i * step
        bar = int((t - clock.t0) / (4 * clock.beat))
        gate = bars_bass[min(bar, len(bars_bass) - 1)] if bar >= 0 else 0
        if midi is not None and midi != prev and gate >= 0.3:
            level = bass_env[min(len(bass_env) - 1, int(t * 100))] / 255
            rows.append([t, max(0.15, level), midi, NOTE_NAMES[midi % 12]])
        prev = midi
    lane('bass', 'Bass notes', 'Tonal', 'PITCHES.bass (16th-note pitch track) + PARTS.bass level',
         rows, 'A new event when the estimated bass pitch changes. Pitch is an estimate (MIDI number).',
         fields=['midi', 'note'])

    # Lead: same note list the player uses (attack-refined before the breakdown).
    lead = []
    for i, (t, s) in enumerate(cues['leadNotes']):
        if t < sections[6][0]:
            t = attacks['lead'][i]
        midi = pitches['lead'][i]
        lead.append([t, s, midi, NOTE_NAMES[midi % 12] if midi is not None else None])
    lane('lead', 'Lead notes', 'Tonal', 'CUES.leadNotes + ATTACKS.lead + PITCHES.lead', lead,
         'One event per guitar-like lead note from the solo on. Pitch is an estimate.',
         fields=['midi', 'note'])

    # Harmony: an event on each beat where the dominant chord key changes.
    keys = cues['harmony']['keys']
    w = cues['harmony']['w']
    rows, prev = [], None
    for b in range(len(w[0])):
        vals = [int(w[j][b]) for j in range(len(keys))]
        if max(vals) == 0:
            prev = None
            continue
        k = vals.index(max(vals))
        if k != prev:
            rows.append([clock.t0 + b * clock.beat, max(vals) / 9, keys[k]])
        prev = k
    lane('chord', 'Chord changes', 'Tonal', 'CUES.harmony (per-beat palette weights)', rows,
         'Beats where the dominant chord template changes. Template estimates on chroma.', fields=['key'])

    lane('outroDrum', 'Outro drum accents', 'Percussion', 'RHYTHM.outro', rhythm['outro'],
         'Low drum accents in the outro groove.')

    lane('outroBass', 'Outro bass notes', 'Tonal', 'EAR_NOTES',
         [[t, s, m, NOTE_NAMES[m % 12] if m is not None else None] for t, m, s in ears],
         'Bass attacks in the outro with an estimated pitch (None when uncertain).', fields=['midi', 'note'])

    syn = [v / 255 for v in synth['level']]
    swells = [(synth['start'] + t, v) for t, v in peaks(syn, synth['fps'], 0.45, 1.2)]
    lane('synth', 'Outro synth swells', 'Tonal', 'SYNTH.level (25 fps)', swells,
         'Peaks of the sustained outro synth. Use for slow moves, not hits.')

    for i, layer in enumerate(thomas['layers']):
        lane(f'tonal{i + 1}', f'Tonal {i + 1} · {layer["center_hz"]} Hz', 'Tonal components',
             'Thomas score NMF component', [[t, s, n] for t, s, n in layer['events']],
             'Peaks of a recurring spectral component of the full mix. A candidate instrument, not a confirmed one.',
             fields=['note'])

    loops = cues['loops']
    loop_changes = [[clock.t0 + b * 4 * clock.beat, 1.0, loops[b]] for b in range(1, len(loops)) if loops[b] != loops[b - 1]]
    lane('loop', 'Loop changes', 'Structure', 'CUES.loops (bars grouped by repeated harmony and timbre)',
         loop_changes, 'Downbeats where the bar starts a different repeating loop.', fields=['loop_id'])

    lane('motif', 'Motif returns', 'Structure', 'Thomas score phrases (two-bar motif IDs)',
         [[a, 1.0, fam] for a, b, fam in thomas['phrases']],
         'Start of each two-bar window with its motif family. Same ID = the detector heard a return.',
         fields=['motif'])

    envelopes = {
        'synth': dict(start=synth['start'], fps=synth['fps'],
                      level=''.join(str(min(9, round(v * 9))) for v in syn)),
    }
    return dict(
        schema_version=1,
        kind='event-map',
        source_audio_sha256=authored['source_audio_sha256'],
        duration=duration,
        clock=dict(bpm=authored['bpm'], beat_s=round(clock.beat, 6), t0=clock.t0,
                   note='bar b starts at t0 + (b-1)*4*beat_s; grid_ms is the offset from the nearest 16th'),
        sections=sections,
        harmony=dict(keys=keys, palettes=cues['harmony']['palettes']),
        layers_per_bar=cues['layers'],
        stereo_windows=parts['windows'],
        lanes=lanes,
        envelopes=envelopes,
    )


def main():
    p = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    p.add_argument('--out', type=Path, default=TRACK / 'event-map.json')
    a = p.parse_args()
    data = build()
    a.out.write_text(json.dumps(data, separators=(',', ':')))
    total = sum(l['count'] for l in data['lanes'])
    print(f'{total} events in {len(data["lanes"])} lanes -> {a.out}')
    for l in data['lanes']:
        print(f'  {l["key"]:<10} {l["count"]:>5}  |offset| {l["grid_ms_median"]:>3} ms  signed {l["grid_ms_signed_median"]:>4} ms')


if __name__ == '__main__':
    main()
