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

- [ ] Pick the big-beat threshold for the outside pulses (0.55 now; 127 beats pass).
- [ ] Optional: separate stems locally (e.g. Demucs) for cleaner per-layer signals. Keep the audio outside Git.
- [ ] Reconcile the Crest clock (`t0` 0.312 s, 123.047 BPM) with the stage-reference clip bounds (62.7744 s), about 50 ms apart at bar 33.
- [ ] Design the sections after bar 49 instead of reusing the earlier settings.

## Thomas · Retro listening pass

The coverage report compares Crest lead hits against Lab attack candidates. Different counts flag an audition point. The two detectors measure different things, so count differences alone do not identify missing lead notes.

| Time | What to audition and resolve |
| --- | --- |
| 0:00–0:16 | Keep the bell flashes and leave the stage dark between hits. Verify the pickup into the first rhythm. |
| 0:15.91–0:23.72 | First new riff audition. Crest had zero lead hits in the next four seconds while the Lab had 23 mixed-source attacks. Decide which visor accents belong to the riff and which are drum or hat hits. |
| 0:31.52 | Full groove starts. Check the first bass-wisp cue and whether the change lands on the downbeat. |
| 1:02.72 | Solo entrance. Check the roughly 50 ms difference from the earlier stage reference. Retain the directional battle and listen for the strongest accents. |
| 1:22.50 | Lab flags a harmonic change inside the solo while both detectors remain busy. Compare a new direction or accent grouping against the current four-bar continuation. |
| 1:33.92 and 1:49.52 | Beat returns and full groove II. Confirm what carries over from before the solo, and whether a new riff needs its own light at either entry. |
| 2:20.70 | Breakdown. Clear the strong drum light when the arrangement drops. |
| 2:28.75–2:36.55 | Late shift audition. The Lab records 31 attacks in four seconds, Crest lead only 3. Confirm the audible motif and its register. |
| 2:50.50–2:58.30 | Outro pickup and groove return audition. The Lab marks a change before Crest’s 2:51.90 groove boundary. Check whether the visor cue should enter on the pickup, the downbeat, or both. |
| 3:23.50–end | Check the cutoff independently. Let the last light decay with the ending. |

For each accepted riff, record exact source-time start and end, attack list, pitch class or register where confident, phrase or loop identity, and palette. Resolve ambiguous pitches by listening or checking a separated stem. Use a steady fallback color when the dominant chord template is unclear. Keep an A/B of the original Crest and Thomas form on the same source window before promoting the settings.
