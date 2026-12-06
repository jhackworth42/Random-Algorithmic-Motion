# Random Access Light

A static site with two experiences. Aerodynamic uses the committed Crest performance from the original studio. Thomas Crest defaults to the committed lighting library. To build with the standalone Thomas Crest gallery, add `--gallery /path/to/thomas-crest-gallery.html`.

```sh
python3 site/build.py work/random-access-light
python3 -m http.server 8000 --directory work/random-access-light
```

Serve the generated directory as static files. The build does not add the source recording by default. Visitors can run the choreography silently or choose their own matching 3:32 recording. A separate local video player supports browser-compatible video files. The score is always for Aerodynamic and its pitch and chord labels are estimates.

For a deployment authorized to serve the matching recording, pass `--audio /path/to/aerodynamic.mp3`. Focused-part guides use the full mix when audio is available. The original studio and its private excerpts are independent of this build.
