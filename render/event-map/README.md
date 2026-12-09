# Event Map

One page that shows every measured event in *Aerodynamic* on the shared Crest clock and routes each one to a helmet fixture. It takes over the routing idea from PR #1 (beat-to-fixture routing, the 16-step beat designer, named mixes, JSON import/export, per-section assignments). The difference is that every light fires on the measured time of its event instead of following a level envelope.

```sh
python analysis/build_event_map.py      # tracks/aerodynamic/event-map.json (no audio needed)
python render/event-map/build_page.py   # tracks/aerodynamic/crest-studio/dist/event-map.html
```

Open `dist/event-map.html` directly, or serve `dist/` as described in the studio README. **Load your track** plays the recording in sync. The page checks the file's SHA-256 against the measured recording. **Hear the map** plays synthesized clicks and notes for every routed event, with or without the recording, so you can check the timing by ear.

## What's in the event map

The map holds 19 lanes and 3,517 events, compiled from the cue files the studio player already uses: bells, kick attacks, the three-hit groove (slots 1–3), phrase kicks, stereo hats, bass notes (estimated pitch), lead notes (estimated pitch), chord changes, outro drums, outro bass, outro synth swells, six tonal components, loop changes and motif returns. Each event records its time, strength, bar, beat, sixteenth and its offset in ms from the nearest sixteenth.

## Routes

A route is: lane → filter (minimum strength, stereo side, sections) → movement rule → fixtures, plus colour (fixed, chord or pitch), attack, decay, offset and an optional snap to the grid. The movement rules are all together, cycle, alternate, by groove slot, by stereo side, by pitch, by beat in the bar, and the lead battle (bars 1–2 of each 4-bar phrase go left/right, bar 3 goes up/down, bar 4 steps sideways). **Export cue sheet CSV** writes every routed hit with its time, bar.beat.16, fixtures and colour. A renderer can use that file directly.

The fixtures belong to the original Crest front view: 8 visor columns, the visor halves (left/right and upper/lower), brows, brim L/C/R, ears, jaw ribs L/C/R, ridge, crown, shell, collar, halo, wings and floor.
