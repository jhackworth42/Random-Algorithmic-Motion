# Crest light system

An original helmet form (egg dome, chevron visor, ribbed jaw, center ridge, ring collar) driven by one shared score for this recording (`source_audio_sha256` c977dc63…). The score is look-independent: every look reads the same clock and events, so looks can be swapped or layered without re-measuring.

## Files

| File | What it is |
| --- | --- |
| `crest-authored.json` | The shared clock (123.047 BPM, `t0` 0.312 s), bell strike times and bar-aligned sections. Edit here when a cut moves. |
| `crest-score.json` | Per-bar and per-beat score: layers, loops, notes, big beats, harmony weights, look presets. |
| `../../analysis/build_crest_score.py` | Rebuilds `crest-score.json` from the recording. |
| `../../analysis/build_crest_cues.py` | Writes the 30 fps cue file the choreography page plays (`work/`, not committed). |
| `../../render/crest/` | Choreography page source (`choreography.head.html`, `engine.js`, `choreography.app.js`), `build_page.py`, and the self-contained pattern × color × visor system page (`light-system.html`). |

```sh
python analysis/build_crest_cues.py --audio "/path/to/02 Aerodynamic.mp3" \
  --authored tracks/aerodynamic/crest-authored.json --stage-look tracks/aerodynamic/stage-look.json \
  --out work/aerodynamic/crest-cues.json
python render/crest/build_page.py --cues work/aerodynamic/crest-cues.json \
  --out work/aerodynamic/crest-choreography.html
python analysis/build_crest_score.py --audio "/path/to/02 Aerodynamic.mp3" \
  --authored tracks/aerodynamic/crest-authored.json --stage-look tracks/aerodynamic/stage-look.json \
  --out tracks/aerodynamic/crest-score.json
```

The page holds timing data only. Load the recording in the page to hear it in sync; it stays on the device.

## Score fields

| Field | What it holds | How the looks use it |
| --- | --- | --- |
| `grid` | Shared clock from `crest-authored.json` | Beat-locked motion: chases, step sequencer, lead battle timing |
| `layers_per_bar` | Kick, bass, hats, lead presence per bar (0–1); kick and hats use only the percussive part of the sound | Switch elements on and off as the arrangement stacks |
| `loop_id_per_bar` | Bars grouped by repeated harmony and timbre | One look per loop; repeats reuse the same look |
| `notes_per_bar` | Presence of each of the 12 notes across each bar (0–1) | Harmony is not a layer: it sets the color of every element |
| `big_beats` | Percussive kick-band attacks with a strength value | Pulse rings outside the helmet above a chosen threshold |
| `harmony_per_beat` | Weights against the `stage-look.json` palette keys | Colors blend between the stage-look palettes as the harmony moves; the lead battle takes the dominant key's color |
| `looks` | Presets for D (stacked), A (bell flash), B (beat grid), C (radio) | Starting settings; thresholds and visor choices are authored |

## Look D: one element per layer

| Layer | Element |
| --- | --- |
| Bells | Whole-helmet flash and rings from the visor |
| Kick | Pulse rings outside the helmet |
| Hi-hats | Radio visor, treble bands only |
| Bass | A few wisps that sway with the bass; nothing fills the helmet before the lead |
| Lead | Battle, one hit per lead note from the solo on (note timing only, not pitch). In each 4-bar phrase: bars 1–2 trade left/right on every note, bar 3 trades top/bottom, bar 4 steps a band sideways across the helmet. Each hit takes the color of the chord under it, and the last two hits fade behind it. No trails outside the helmet |
| Harmony | Not an element: it colors all of them |

What the analysis found in the solo (1:02.7–1:33.9): with percussive and tonal parts separated, the kick sits at about 6% of its groove level and only light percussion remains in the highs, about a third of the groove level. Most of the busy high end there is the lead itself.

Chord and note weights are template estimates on chroma, in line with the roadmap's note on pitch and chord labels.

Open questions are tracked in [docs/CREST-TODO.md](../../docs/CREST-TODO.md).

## Thomas · Retro and riff review

The stacked stage defaults to a hand-drawn Thomas silhouette with a dark face, segmented visor, silver filaments and 24 Hz strand motion. Use the form selector to compare it with the original Crest stage on the same clock. The Thomas preview uses the existing battle during the authored solo. The separate riff auditions light individual visor cells at measured attack candidates. When the mixed recording has a clear dominant pitch class immediately after an attack, it positions the cell. Otherwise the accent is centered. Existing harmony weights continue to set color and describe estimated chord palettes.

Add `librosa` to the dependencies for the Crest cue builder. To add the riff auditions to the page, run the following after building the cues. Use the original Music Measure Lab feature archive, or regenerate the section index from your own matching feature archive first.

```sh
python analysis/build_crest_coverage.py \
  --features work/aerodynamic/features.npz \
  --index tracks/aerodynamic/sections.json \
  --score tracks/aerodynamic/crest-score.json \
  --cues work/aerodynamic/crest-cues.json \
  --out work/aerodynamic/crest-coverage.json

python render/crest/build_page.py \
  --cues work/aerodynamic/crest-cues.json \
  --coverage work/aerodynamic/crest-coverage.json \
  --out work/aerodynamic/crest-thomas-retro.html
```

The report includes every authored Crest section and every independent Lab boundary, with nearby flags grouped together. It records attack counts and changes in level, spectral centroid and harmonic change. The three audition windows use local attack strength so quieter material can register. The attacks and pitch classes are estimates from the mix and need a listening pass before they become final cues. The HTML is standalone. Load the matching audio on your device for synced playback.
