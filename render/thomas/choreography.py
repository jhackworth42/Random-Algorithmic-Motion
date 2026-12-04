"""Build Crest Track Choreography from the matching Thomas gallery and Crest cues."""
import argparse
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent


def build(gallery, cues, out):
    crest = HERE.parent / 'crest'
    html = gallery.read_text()
    data, _ = json.JSONDecoder().raw_decode(html.split('const THOMAS=', 1)[1])
    track = json.loads(cues.read_text())
    if track['source_audio_sha256'] != data['score']['source_sha256']:
        raise ValueError('The track and gallery score must match.')
    projection = (HERE / 'gallery.js').read_text().split('const music=THOMAS.score;')[0]
    engine = (crest / 'engine.js').read_text()
    head = (crest / 'choreography.head.html').read_text()
    app = (crest / 'choreography.app.js').read_text()

    def swap(text, before, after):
        if text.count(before) != 1:
            raise ValueError(f'Crest source changed near {before[:55]}')
        return text.replace(before, after)

    head = swap(head, 'CREST × AERODYNAMIC / CHOREOGRAPHY', 'CREST TRACK CHOREOGRAPHY / THOMAS')
    head = swap(head, 'Harmony shift</option>', 'Harmony shift</option>' +
                ''.join(f'<option value="{k}">{v}</option>' for k,v in
                        [('red','Red Alert'),('yellow','Signal yellow'),('gold','Gold Leaf'),('warm','Red / Yellow')]))
    engine = swap(engine, 'const PHL=vC(0);', 'const PHL=1.35;')
    app = swap(app,'const REN=new Ren();',projection + (HERE/'choreography.js').read_text() + """
tonalZones.forEach(([zone],i)=>{
  const k='tonal'+i;EL[k]=0;
  ELS.push({k,name:'Tonal '+(i+1),to:zone+': estimated component from the full mix',c:'#9db7ce'});
});
const REN=new Ren();""")
    app = swap(app,'R.begin(x,W,H,yaw,pitch,D);','R.begin(x,W,H,0,0,D);')
    app = swap(app,'if(CTRL.visor', 'const fixed=fixedPalettes[CTRL.color];if(fixed)D.pal=fixed;\n  if(CTRL.visor')
    app = app[:app.index('  drawShell(R,o.shell)')] + app[app.index('  R.flush(D.pal.c,D.width);fillLens'):]
    app = swap(app,'fillLens(R,D);','drawThomasPlate(x,W,H,D,o,t);')
    app = swap(app,"R.flush(o.visor==='eq'||o.visor==='chroma'?RAINBOW:D.pal.c", "R.flush(!fixed&&(o.visor==='eq'||o.visor==='chroma')?RAINBOW:D.pal.c")
    app = swap(app,"(CTRL.color==='harmony'||D===DC?HARM.c:D.pal.c)", "(fixed?fixed.c:CTRL.color==='harmony'||D===DC?HARM.c:D.pal.c)")
    app = swap(app,'`Harmony colors · ${s[1]}`','`${DC.pal.name} · ${s[1]}`')
    app = swap(app,"JUMP.forEach", "JUMP.push(...SECS.slice(5,8).map(s=>[s[1],s[0]]),['Late entrances',146.8]);\nJUMP.forEach")
    if data['audio']:
        head = swap(head,"No audio loaded: the visuals still run from the track's timing data. Load the MP3 to hear it in sync. It stays on your device.","Aerodynamic is included. Press Play or choose a section to hear it.")
        app = swap(app,"$('play').onclick", """audio=new Audio('data:audio/mpeg;base64,'+THOMAS.audio);
audio.preload='auto';audio.onended=()=>{playing=false;sync();};
$('play').onclick""")
    out.write_text(head+'const THOMAS='+json.dumps(data,separators=(',',':'))+';\nconst CUES='+
                   json.dumps(track,separators=(',',':'))+';\n'+engine+app)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ('gallery','cues','out'):
        parser.add_argument('--'+name,type=Path,required=True)
    args=parser.parse_args()
    build(args.gallery,args.cues,args.out)
