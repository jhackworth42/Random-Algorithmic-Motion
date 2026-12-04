"""Build Crest Track Choreography from the matching Thomas gallery and Crest cues."""
import argparse
import base64
import hashlib
from stereo import visor_score
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent


def build(gallery, cues, out, audio=None):
    crest = HERE.parent / 'crest'
    html = gallery.read_text()
    data, _ = json.JSONDecoder().raw_decode(html.split('const THOMAS=', 1)[1])
    track = json.loads(cues.read_text())
    if track['source_audio_sha256'] != data['score']['source_sha256']:
        raise ValueError('The track and gallery score must match.')
    recording = audio.read_bytes() if audio else base64.b64decode(data['audio'])
    if hashlib.sha256(recording).hexdigest() != track['source_audio_sha256']:
        raise ValueError('Supply the matching recording using --audio or an embedded gallery.')
    data['stereo'] = visor_score(recording)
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
    engine = swap(engine,'const k=cap?0.95:on?0.92:0.06', 'if(!cap&&!on)continue;const k=cap?0.95:0.92')
    head = swap(head,'<option value="both">Halo', '<option value="brim">Brim accent</option><option value="both">Halo')
    head = swap(head,'Outside pulse','Beat accent')
    app = swap(app,"pulse:'both'", "pulse:'brim'")
    app = swap(app,"CTRL.pulse==='off'||(D===DD", "(CTRL.pulse==='off'||CTRL.pulse==='brim')||(D===DD")
    app = swap(app,"t-last<9?Math.exp(-(t-last)/1.2):0", "t-last<.28?Math.exp(-(t-last)/.065):0")
    app = swap(app,"bellRings(R,t,1,0,true);shell+=0.85*d.bell;", "visorStroke(R,-.85,.85,-.94,1.6*d.bell,0);shell+=1.25*d.bell;")
    app = swap(app,"drawLensLights(R,D,t);", "if(D===DD){drawSyncedVisor(R,t);drawBrim(R,t);}else drawLensLights(R,D,t);")
    app = swap(app,"R.flush(!fixed&&", "R.flush(D!==DD&&!fixed&&")
    app = swap(app,"hats:AUD.hat,bass:AUD.bass", "hats:visorLevel(t),bass:AUD.bass")
    app = swap(app,"Radio visor (treble bands only)", "Stereo visor: left and right treble attacks")
    app = swap(app,"Pulse rings outside the helmet", "Brim accents: left, center, right on the three-hit groove")
    app = swap(app,"Whole-helmet flash and rings from the visor", "Short upper-visor strike and outline flash")
    app = swap(app,"['Late entrances',146.8]", "['Late entrances',146.8],['Three-hit groove',31.24]")
    head = swap(head,'<div id="elmap">', '<p class="lead2">Three-hit groove cues the low accents at 31.522, 31.878 and 32.244 seconds. Watch the lower brim move left, center, right.</p><div id="elmap">')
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
    parser.add_argument('--audio',type=Path,help='Matching recording for galleries without embedded audio')
    args=parser.parse_args()
    build(args.gallery,args.cues,args.out,args.audio)
