# Crest X Aerodynamic

[Play the finished show](https://ram-light-studio.jacklgorman9.chatgpt.site) · [Review Full Groove](https://ram-light-studio.jacklgorman9.chatgpt.site/#review=full-groove-stage)

This snapshot includes the static player, component mixer, original helmet and stage assets, section and note cues, and the scripts used to score the recording. During Full Groove the red stage follows the opening kick of each two-bar phrase. During Outro Groove the stars drift steadily, the amber shell follows drum accents, and the violet visor follows the estimated sustained synth.

## Event map

`dist/event-map.html` lays out every measured event on the shared clock and routes each one to a helmet fixture, then exports the result as a cue sheet. See [render/event-map](../../../render/event-map/README.md).

## Local playback

Place the matching recording at `dist/aerodynamic.mp3`, then run `python -m http.server 8000 --directory dist` from this directory and open http://localhost:8000. The full-track player also accepts a recording through **Load your track**. The clock and authored cues are specific to the 3:32.6 recording. The private hosted show includes the focused listening guides and excerpts.
