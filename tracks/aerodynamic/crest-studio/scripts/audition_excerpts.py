"""Cut two-bar full-mix auditions at the same cue times used by the mixer."""
import json
import subprocess
from pathlib import Path

dist = Path(__file__).resolve().parents[1] / 'dist'
html = (dist/'index.html').read_text()
def embedded(name):
    return json.JSONDecoder().raw_decode(html.split('const '+name+'=')[1])[0]

score = embedded('THOMAS')['score']
cues = embedded('CUES')
tonal = []
for layer in score['layers']:
    # Choose a measured attack within an active passage after the opening bells.
    events = [e for e in layer['events'] if e[0] > 15 and any(a <= e[0] < b for a,b in layer['windows'])]
    hit = max(events,key=lambda e:e[1])[0] if events else layer['windows'][0][0]
    tonal.append(round(max(0,hit-.12),3))
times = set(tonal+[.31,15.91,17.16,31.52,62.72,66.62,68.58,146.8])
length = 8*60/cues['bpm']
files = {}
for t in sorted(times):
    key = round(t*1000)
    name = 'cue-'+str(key)+'.mp3'
    subprocess.run(['ffmpeg','-loglevel','error','-y','-ss',str(t),'-i',str(dist/'aerodynamic.mp3'),'-t',str(length),'-q:a','3',str(dist/name)],check=True)
    files[key] = name
(dist/'audition-cues.js').write_text('const AUDITIONS='+json.dumps(dict(tonal=tonal,files=files))+';\n')
