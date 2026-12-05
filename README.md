# Random Algorithmic Motion

Generative light studies built around the structure of a recording. The first piece uses Daft Punk’s *Aerodynamic*: a black stage, a fixed frontal view, and wisps that briefly trace the Thomas silhouette as the music moves.

## Where to start

- [Finished Crest X Aerodynamic studio](tracks/aerodynamic/crest-studio/) includes the full player, light library, and cue scoring scripts.

- [Roadmap and design decisions](docs/ROADMAP.md) records the existing work, the common pipeline, and what to build next.
- [Aerodynamic track guide](tracks/aerodynamic/README.md) lists the nine candidate sections and the first clips to audition.
- [Crest light system](tracks/aerodynamic/CREST.md): an original helmet form driven by one shared score, with one visual element per layer of the track and harmony as color. Open questions are in [docs/CREST-TODO.md](docs/CREST-TODO.md).
- [Track section data](tracks/aerodynamic/sections.json) and [editable clip labels](tracks/aerodynamic/clips.json) use absolute seconds in the source recording.

## Measure once, work on one clip at a time

The Music Measure Lab analyzer covers the full 3:32.55 recording. Its original feature extractor, loudness pass, diagnostic renderer and verifier are in [analysis](analysis/). The section index and clip exporter consume the analyzer’s measured output. Themes, lighting directions, palettes, and visual phrase assignments belong in the composition.

Use Python 3.11+ and FFmpeg (including `ffprobe`). Install `requirements.txt`. If you have the existing `aerodynamic-measurements.zip` export, unpack it under `work/aerodynamic/` and use its `features.npz` and `feature-catalog.json` directly. To regenerate from the matching recording:

```sh
mkdir -p work/aerodynamic
python analysis/extract_loudness.py --audio "/path/to/02 Aerodynamic.mp3" \
  --out work/aerodynamic/loudness.json
python analysis/extract_features.py --audio "/path/to/02 Aerodynamic.mp3" \
  --out work/aerodynamic
```

Add `--pitch-cache /path/to/excerpt-pitch-cache.json` to carry forward the original excerpt's pitch estimates. The cache is included in the measurement ZIP.

Export a named clip for a lighting pass:

```sh
python analysis/track_sections.py \
  --features work/aerodynamic/features.npz \
  --catalog work/aerodynamic/feature-catalog.json \
  --clips tracks/aerodynamic/clips.json --clip first-transition \
  --out work/aerodynamic/first-transition.json
```

Use `--section section-05` for a detected section, `--range 94 106` for an arbitrary source window, or omit the selection to regenerate the full index. The diagnostic renderer accepts the same start and end seconds for a synced measurement preview. Source recordings and audio-bearing renders are supplied locally.
