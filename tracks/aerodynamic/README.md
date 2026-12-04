# Aerodynamic

The verified Music Measure Lab export covers 0–212.5467 seconds, with 69 scalar traces at 50 samples per second and 1,390 onset candidates. It also contains stereo curves, chroma, spectrum, tempo-candidate matrices, and a full-track self-similarity matrix. Clip outputs retain the source clock, scalar validity masks as JSON `null`, source-time attack candidates, and any overlapping legacy pitch estimates. The legacy pitch cache only covers the original passage. The full track has chroma and tonal estimates, with no lead-note transcription outside that cache.

## Listening map

The candidate breaks come from peaks in change across the Lab’s chroma and log-spectrum self-similarity matrix. The labels are working descriptions for listening review. Boundaries are on the quarter-second analysis grid and can be moved to audible entries, attacks, or bar lines in the editable clip registry.

| Section | Source time | Working description |
| --- | --- | --- |
| 01 | 0:00–0:16 | Quiet opening, few detected attacks |
| 02 | 0:16–1:03 | Rhythmic entrance and bright sustained passage |
| 03 | 1:03–1:22.50 | Recurring lead, home of the stage reference |
| 04 | 1:22.50–1:34 | Continued rhythmic motion, increased harmonic change |
| 05 | 1:34–1:49.75 | Louder, brighter post-lead passage |
| 06 | 1:49.75–2:28.75 | Sustained higher-level passage. The entry here is a weaker candidate |
| 07 | 2:28.75–2:50.50 | Marked drop in spectral brightness and faster harmonic change |
| 08 | 2:50.50–3:23.50 | Level recovers while spectral brightness stays relatively low |
| 09 | 3:23.50–3:32.55 | Quiet ending, few detected attacks |

First three auditions use [named clips](clips.json).

1. **First rhythmic entrance, 0:12–0:26.** Trace one dim filament before the transition. Give a measured attack near the entrance a single clear reply across the visor.
2. **Recurring lead, 1:02.7744–1:18.399648.** Match the wispy stage render first. Reuse the same lighting identity across the A/B/A/B phrase groups and let measured attacks vary the emphasis. The rough detected 1:03 split does not override these exact reference bounds.
3. **Late tonal and texture shift, 2:28.75–2:44.75.** Try a silk curtain or two sparse contours with slower palette changes tied to the change in texture and harmony. Preserve distinct onsets under the longer movement.

The rest of the track stays selectable by section or custom range. Add or move a cut in `clips.json` as listening decisions develop. Render frame `i` at source time `clip_start + i / fps`. Keep attack events on their recorded timestamps. Use valid trace data at the frame time and avoid giving multiple correlated measures independent control over the same light.
