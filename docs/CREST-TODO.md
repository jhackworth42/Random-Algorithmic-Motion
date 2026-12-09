# Crest to-do

Open questions for the Crest light system on Aerodynamic. Not in progress yet.

## Next up

- [ ] **Transitions when the stack changes.** Decide what the helmet does when the layer stack changes and the track moves to its next part. The boundaries in `crest-authored.json`: bar 9 (drums and hats in), bar 17 (full kick and bass), bar 33 (kick and bass cut, solo), bar 49 (beat returns), bar 57 (full groove II), bar 73 (breakdown), bar 89 (outro groove). Options to compare: hard cut on the downbeat, crossfade over the last bar, a one-off accent on the boundary, or a pre-roll that starts the incoming element a beat early.
- [ ] **What changes on the other part of the beat.** When the groove moves to a new loop (see `loop_id_per_bar`), decide whether elements change position, color, or both, and whether repeated loops always get the same treatment.

## Lead

- [ ] Review the per-note battle against the audio: left/right for two bars, top/bottom for one, sideways for one. Should the split follow the phrase grid, or the lead's own phrase accents?
- [ ] The lead notes come from the full mix (about 3.9 per beat in the solo). Compare with the Music Measure Lab onset candidates and keep whichever list matches the audible notes better.
- [ ] Decide how the battle colors work: the current chord's color against the previous one, or two fixed sides that trade places.
- [ ] Confirm the lead stays dark until 1:02.7. There is a tonal riff around 0:16 that could get its own small element.

## Before the solo

- [ ] Keep the helmet unfilled until the lead arrives. Check that the bass wisps stay sparse enough in the full groove.

## Color and visor

- [ ] Check the harmony color changes by ear against the four `stage-look.json` palettes.
- [ ] Radio visor: treble only (hi-hats) or full spectrum, and whether it changes per section.

## Measurement

- [ ] Use the Event Map's timing check (`dist/event-map.html`) to set per-route offsets. Outro drums and outro bass sit about 38 ms ahead of the shared 16th grid. Kick, brim, lead and the tonal lanes sit within ±10 ms. Confirm by ear with **Hear the map** over the recording before nudging the clock.

- [ ] Pick the big-beat threshold for the outside pulses (0.55 now; 127 beats pass).
- [ ] Optional: separate stems locally (e.g. Demucs) for cleaner per-layer signals. Keep the audio outside Git.
- [ ] Reconcile the Crest clock (`t0` 0.312 s, 123.047 BPM) with the stage-reference clip bounds (62.7744 s), about 50 ms apart at bar 33.
- [ ] Design the sections after bar 49 instead of reusing the earlier settings.
