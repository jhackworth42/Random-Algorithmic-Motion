"""Build the static Random Access Light site from the committed renderers."""
import argparse
import shutil
from pathlib import Path

SITE = Path(__file__).resolve().parent
STUDIO = SITE.parent / "tracks/aerodynamic/crest-studio/dist"

NAV = """<header class="album-nav">
  <a class="album-mark" href="index.html" aria-label="Random Access Light home">Random<br>Access Light<span>.</span></a>
  <nav aria-label="Experiences">
    <a href="index.html" AERO>Aerodynamic</a>
    <a href="thomas.html" THOMAS>Thomas Crest</a>
  </nav>
</header>"""

def navigation(active):
    return NAV.replace(active, 'aria-current="page"').replace(
        "THOMAS" if active == "AERO" else "AERO", ""
    )

def replace_once(page, old, new):
    if page.count(old) != 1:
        raise ValueError(f"Expected one studio anchor: {old!r}")
    return page.replace(old, new, 1)

def build(output, audio, gallery_path):
    output.mkdir(parents=True, exist_ok=True)
    for file in STUDIO.iterdir():
        if file.suffix in {".html", ".js", ".png", ".webp"} and file.name != "index.html":
            shutil.copyfile(file, output / file.name)
    for name in ["album.css", "album.js"]:
        shutil.copyfile(SITE / name, output / name)

    page = (STUDIO / "index.html").read_text()
    page = replace_once(page, "<title>Crest X Aerodynamic</title>",
        '<title>Aerodynamic · Random Access Light</title>\n'
        '<meta name="description" content="Explore the Aerodynamic light show, its musical score, and the Thomas Crest lighting system.">\n'
        '<link rel="stylesheet" href="album.css">')
    page = replace_once(page, '<body><nav class="watchnav"',
        '<body class="album-aero">' + navigation("AERO") + '<nav class="watchnav"')
    page = replace_once(page, '<h1>Crest X Aerodynamic</h1>\n  <p class="sub">Thomas front view · Aerodynamic · 123 BPM</p>',
        """<div class="album-title">
          <h1>Aerodynamic</h1>
          <p>Daft Punk · Discovery <span aria-hidden="true">/</span> 123 BPM</p>
        </div>""")
    start = page.index('  <section style="margin:12px 0">')
    stop = page.index('\n</div>', start)
    controls = page[start:stop]
    part, rest = controls.split('  <div class="bar ctl">', 1)
    settings, _ = rest.split('  <p class="note" id="srcnote">', 1)
    page = page[:start] + """  <p class="note" id="srcnote" role="status"></p>""" + page[stop:]

    start = page.index('<div class="stk">')
    end = page.index('<details id="cxAlt">', start)
    stage = page[start:end].removeprefix('<div class="stk">\n')
    stage, mixer = stage.split('  <div>\n<nav class="cxnav"', 1)
    mixer = '  <div>\n<nav class="cxnav"' + mixer
    stage = replace_once(stage, '<div class="performance">',
        '<div class="performance"><video id="albumVideo" controls playsinline hidden aria-label="Local performance video"></video>')
    tools_at = stage.index('  <p><a href="backgrounds.html">')
    stage, stage_tools = stage[:tools_at], stage[tools_at:]
    stage_tools = stage_tools.rsplit('</div>', 1)[0]
    page = page[:start] + '<div class="album-stage">' + stage + '</div></div>' + page[end:]
    stage_markup = page.index('<div class="album-stage">')
    transport_start = page.index('  <div class="bar">', page.index('<div class="album-title">'))
    transport_end = page.index('\n</div>', transport_start)
    transport = page[transport_start:transport_end]
    primary = '<button class="btn" id="play">▶ Play</button>'
    fullscreen = '<button class="btn" id="cinemaEnter" aria-pressed="false">⛶ Full screen</button>'
    advanced, status = transport.split('  <p class="note" id="srcnote"', 1)
    advanced = advanced.replace('  <div class="bar">', '', 1).rsplit('</div>', 1)[0]
    advanced = replace_once(advanced, primary, '')
    advanced = replace_once(advanced, fullscreen, '')
    advanced, clock = advanced.split('<span id="clock">', 1)
    transport = f"""<div class="album-transport">
      {primary}<span id="clock">{clock}
      {fullscreen}<details class="album-options"><summary>Options</summary>
        <div class="album-option-list">{advanced}</div>
      </details><p class="note" id="srcnote"{status}
    </div>"""
    stage_end = stage_markup + len('<div class="album-stage">' + stage + '</div></div>')
    page = page[:transport_start] + page[transport_end:stage_end] + transport + page[stage_end:]
    start = page.index('<details id="cxAlt">')
    end = page.index('<style>\n  .tl{', start)
    alternates = page[start:end]
    page = page[:start] + page[end:]

    start = page.index('<h2>How the track stacks</h2>')
    end = page.index('<script>\n"use strict";', start)
    analysis = """<div class="arrw"><canvas id="arr" aria-label="Instruments and notes by bar"></canvas>
      <p>Five instrument rows, followed by twelve pitch classes. Select a column to hear that bar.</p>
      </div>"""
    page = page[:start] + """<main class="album-desk" id="desk">
      <div class="album-desk-head">
      <nav aria-label="Track desk panels">
        <button type="button" data-view="score" aria-pressed="true">Score</button>
        <button type="button" data-view="features" aria-pressed="false">Features</button>
        <button type="button" data-view="lighting" aria-pressed="false">Light mixer</button>
      </nav></div>
      <section id="album-score">
        <div class="score-head"><h2>Notes &amp; harmony</h2>
          <label>Bar <input id="albumBar" type="number" min="1" value="1"></label></div>
        <div class="score-readouts">
          <div><span>Estimated chord</span><strong id="albumChord">—</strong></div>
          <div><span>Lead attacks</span><strong id="albumLead">—</strong></div>
          <div><span>Bass notes</span><strong id="albumBass">—</strong></div>
        </div>
        <p class="score-caption">Estimates from the reference recording.</p>
      """ + analysis + """</section>
      <section id="album-features" hidden>
        <h3>Recording features</h3><div class="album-features-grid" id="albumMeters"></div>
        <h3>Sections &amp; parts</h3>""" + part + """</section>
      <section id="album-lighting" hidden>
        <div class="bar ctl">""" + settings + mixer.rsplit('</div>', 1)[0] + alternates + stage_tools + """</section>
    </main><footer class="album-footer">Random Access Light · Jack Gorman</footer>
    """ + page[end:]

    page = replace_once(page, '<button class="btn" id="play">▶ Play</button>',
        """<button class="btn" id="play">Play</button>
        <button class="btn" id="albumVideoClear" type="button" hidden>Return to light show</button>""")
    page = replace_once(page, '♫ Load your track', 'Load audio')
    page = replace_once(page, "const label=playing?'❚❚ Pause':'▶ Play';", "const label=playing?'Pause':'Play';")
    page = replace_once(page, '<div class="album-option-list">', '<div class="album-option-list"><label class="btn album-upload">Load video<input id="albumVideoFile" type="file" accept="video/*"></label>')
    page = replace_once(page, '<div class="legend"><i style="background:#ffd36b"></i>bell strike<i style="background:#555"></i>loudness inside each section · click or drag to seek</div>', '')
    # The renderer populates these legacy cards during initialization.
    page = replace_once(page, '<footer class="album-footer">', '<div hidden><div id="cards"></div><div id="later"></div></div><footer class="album-footer">')
    page = replace_once(page, '<div class="tlk">', '<input id="albumSeek" aria-label="Seek Aerodynamic" type="range" min="0" step="0.1"><div class="tlk">')
    page = replace_once(page, "!/INPUT|BUTTON/.test(document.activeElement.tagName)", "!document.activeElement.closest('input,button,select,a,video,summary')&&$('albumVideo').hidden")

    page = replace_once(page, '<input type="file" id="file" accept="audio/*" hidden>',
        '<input type="file" id="file" accept="audio/*" class="album-file">')
    page = replace_once(page, '</script></body>', '</script><script src="album.js"></script></body>')
    page = replace_once(page, "let mixURL='aerodynamic.mp3';", f"let mixURL={'true' if audio else 'false'}?'aerodynamic.mp3':'';")
    page = replace_once(page, '\naudio=new Audio(mixURL);', "\naudio=new Audio();if(mixURL)audio.src=mixURL;")
    page = replace_once(page, 'if(audio)return audioOffset+audio.currentTime;', 'if(mixURL)return audioOffset+audio.currentTime;')
    page = replace_once(page, 'if(audio){const local=', 'if(mixURL){const local=')
    page = replace_once(page, ' playing=p;sync();', """ if(!mixURL){clockT=curT();if(p&&clockT>=DUR-0.1)clockT=0;clockAt=now();playing=p;sync();return;}
 playing=p;sync();""")
    a = page.index("$('file').onchange=")
    b = page.index("window.addEventListener('keydown'", a)
    page = page[:a] + """let uploadedAudioURL;
$('file').onchange=e=>{
  const file=e.target.files?.[0]; if(!file)return;
  const t=curT();setPlay(false);
  if(uploadedAudioURL)URL.revokeObjectURL(uploadedAudioURL);
  mixURL=uploadedAudioURL=URL.createObjectURL(file);
  endInspect();seek(t);
  $('srcnote').textContent=file.name+' · local audio. The cue map follows the reference recording.';
  setPlay(true);e.target.value='';
};
""" + page[b:]
    page = replace_once(page, " const id=inspect?.id,focused=", " if(!mixURL){seek(time);return;}\n const id=inspect?.id,focused=")
    page = replace_once(page, "if(!audio&&playing&&t>=DUR-0.1)", "if(!mixURL&&playing&&t>=DUR-0.1)")
    page = replace_once(page, "drawArr(stillMode?0:t);", "drawArr(t);window.albumTick?.(t,playing);")
    page = replace_once(page, "if(!stillMode||paintStill){", "if($('albumVideo').hidden&&(!stillMode||paintStill)){")
    page = replace_once(page, "stage.addEventListener('click',()=>{if(document.body", "stage.addEventListener('click',e=>{if(e.target.closest('video,button'))return;if(document.body")
    page = replace_once(page, "window.__seek=seek;", """window.albumScore={cues:CUES,pitches:PITCHES,leadTimes:LN,note:pitchName,seek(t){setPlay(false);endInspect();seek(t);},
      pause(){setPlay(false);},get hasAudio(){return Boolean(mixURL);}};
window.__seek=seek;""")
    # Recordings and private audition excerpts are supplied by the deployment, when available.
    a = page.index(" const id=inspect?.id,focused=")
    b = page.index("\n}", a)
    page = page[:a] + """ $('listenBox').hidden=true;
 listenSource(mixURL,time);
 if(inspect)$('inspectLabel').textContent=inspect.label+' · '+fmt(inspect.start)+'–'+fmt(inspect.end)+' · Full recording.';""" + page[b:]
    (output / "index.html").write_text(page)

    gallery = gallery_path.read_text()
    gallery = replace_once(gallery, "</head>",
        '<link rel="stylesheet" href="album.css"></head>')
    gallery = replace_once(gallery, "<body>", '<body class="album-thomas">' + navigation("THOMAS"))
    if "THOMAS / CREST LIGHT SYSTEM" in gallery:
        gallery = replace_once(gallery, "<h1>THOMAS / CREST LIGHT SYSTEM</h1>", '<h1>Thomas Crest</h1>')
    (output / "thomas.html").write_text(gallery)
    if audio:
        shutil.copyfile(audio, output / "aerodynamic.mp3")
    else:
        (output / "aerodynamic.mp3").unlink(missing_ok=True)

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("output", type=Path)
    parser.add_argument("--audio", type=Path, help="Optional matching recording for an authorized deployment")
    parser.add_argument("--gallery", type=Path, default=STUDIO / "library.html",
        help="Optional standalone Thomas Crest gallery HTML")
    args = parser.parse_args()
    if args.output.resolve() in {STUDIO.resolve(), SITE.resolve()}:
        parser.error("Choose an output directory outside the source directories")
    build(args.output, args.audio, args.gallery)
