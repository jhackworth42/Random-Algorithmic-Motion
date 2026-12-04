# Thomas edition of the Crest Light System

Builds the Crest pattern, palette and visor gallery using the Thomas surface atlas and approved front-view outline. The player carries a full-track component score for Aerodynamic. Pattern controls work independently of the song. Use the section selector to start anywhere, then open **Component score and active sections** to audition a component entrance or toggle its assigned light. The toggles affect the visuals only.

Install FFmpeg on PATH and run from the repo root with the matching local recording, baked atlas and front-view outline.

```sh
python -m pip install -r render/thomas/requirements.txt
OPENBLAS_NUM_THREADS=1 python render/thomas/build.py \
  --audio "02 Aerodynamic.mp3" --atlas atlas.npz --outline thomas-crest-outline.png \
  --work work/thomas --out work/thomas/gallery.html --embed-audio
```

The optional --features and --cues arguments reuse the Lab NPZ (with feature-catalog.json alongside) and Crest JSON respectively. The complete run computes Lab features and Crest cues once, writes component-score.json, and embeds it in the gallery. The recording and geometry are local inputs. The atlas uses pos, normal, part and zs arrays, with part 1 identifying the visor.

## Musical evidence

The authored sections give a navigable clock. The original Crest cues drive bell flashes, outer kick rings, hat cells, bass jaw curves and alternating solo accents. Six repeatable spectral components add independently gated lights. IDs are sorted by spectral center. Window boundaries and peaks are estimates from the mastered mix. A note label is the dominant pitch class of the whole mix near a component peak when distinguishable, with no octave or instrument attribution. Two-bar motif IDs compare rhythm and chroma with earlier windows, and are candidates for listening review.

## Review sequence

1. Compare the bell intro with 140.75–144.65 s. The two-bar detector assigns the latter the opening motif ID again.
2. Audition 146.80 s (lower visor), 148.96 s (right earpiece), 149.24 s (brow) and 150.08 s (crown). Toggle each visual layer during playback to judge whether its attack merits a distinct fixture.
3. Compare the approved breakdown cues with the outro groove at 171.90 s. Listen for each return, overlapping entry and release. Record the accepted riff name, first audible attack, exit, and all the occurrences it shares. Split or merge candidate IDs based on that review before treating them as distinct instruments.
