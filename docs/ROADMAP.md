# RAM roadmap

## Creative direction

The 16-second wispy [stage look configuration](../tracks/aerodynamic/stage-look.json) is the starting point for the Aerodynamic piece. Build a light show in air. Let occasional contours suggest Thomas, with an open center, black negative space, a still frontal camera, and only a few lights in motion at once. Preserve the original stage clip as a comparison. Keep the solid shell as a geometry reference. Visor bands, wire contours, face patterns, fine filaments, silk curtains, and sparse particles are treatments that can share the same geometry and score. Guy and Manuel stay in the form backlog until the Thomas path works on more than one passage.

| First Thomas studies | Follow-on combinations |
| --- | --- |
| Wispy stage baseline, visor band, open wire cage, broken brim contour, fine filaments, silk curtain | Crown strands, jaw sparks, sparse particle drift, directional wisps, intermittent face traces, contour layers, visor + filaments, brim + silk curtain, outline dissolving into particles |

The list is a 15-study backlog. Render a small comparison first and expand from the looks that earn another pass. Archive the prior 24-design review as an experiment. Its solid treatments and lighting options remain references for specific components.

## Order of work

1. **Lay out the song.** Reuse the full-track Music Measure Lab export. Check the [listening map](../tracks/aerodynamic/README.md) against the actual audio and refine the named cuts. Measure the recording once and share that clock across every clip.
2. **Recover the stage render.** Start from `aerodynamic-helmet-show.zip` and its original README, code, cues, and analysis inputs. Locate the original mesh, matching surface atlas and outline cache, then run the cue compiler and reproduce the 469-frame stage excerpt. Use the archived stage MP4 as the visual reference. The original inputs are needed to reproduce it.
3. **Compile one score per clip.** Use measured onset times for accents and measured band energy or texture for slow changes. Use phrase or recurrence evidence to propose movement groups, with explicit authored choices for left/right, top/bottom, color and restraint. Pitch and chord labels remain estimates. Stereo balance describes channel energy. The previous Across sweep and its X–Y–Z–Y positions were authored choreography. Keep the score reusable across all looks.
4. **Render matched comparisons.** Use the same recording hash, clip bounds, frame clock, framing, palette and seed. Compare the wispy baseline against visor band, wire contour and sparse filaments on the recurring lead, then carry one look to the opening transition and late texture shift. Save the score, look settings, render command, source hashes and a short decision with each comparison.
5. **Extend from proven components.** Add more Thomas treatments, then add Guy and Manuel forms through the same composition inputs. Consider *Veridis Quo* and *Voyager* once the workflow works across Aerodynamic sections. Analyze a new recording once and start its own listening map.

## What to preserve

| Artifact | Use |
| --- | --- |
| Music Measure Lab and `aerodynamic-measurements.zip` | Full-track analyzer, feature arrays, catalog, diagnostic render inputs and verification. Analyzer code is in this repo. |
| `aerodynamic-helmet-stage.mp4` and `aerodynamic-helmet-show.zip` | Wispy visual baseline plus source, lighting controls, and earlier cue score. |
| `aerodynamic-across-sync.json` and `helmet-media-verification.json` | Timing precedent. The earlier Across comparison used 62.7744–78.399648 seconds and 469 frames at 30 fps. Its separate helmet MP4 reported zero sample lag at five checked positions. |
| `aerodynamic-lighting-score.png` and `aerodynamic-phrase-lighting-source.zip` | Phrase analysis and prior mappings to fixture positions, color, and attack emphasis. |
| `aerodynamic-outline-source.zip` and `thomas-helmet-review.html` | Prior render code and audition ideas for open silhouettes and material studies. The HTML includes embedded audio. |

Keep analyzer code in `analysis/` and recording-specific metadata and clips under `tracks/<track>/`. When the recovered renderer lands, keep shared geometry and rendering code in `render/` and save each independently reproducible combination as a composition preset. Store source media, large caches and renders outside Git. Preserve decisions in this file as comparisons resolve them.
