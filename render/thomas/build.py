"""Build a private, self-contained Thomas edition of the Crest gallery."""
import argparse
import base64
import hashlib
import json
import subprocess
import sys
from pathlib import Path

import numpy as np
from scipy.ndimage import distance_transform_edt
from score import tonal_score

ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent
TRACK = ROOT / 'tracks/aerodynamic'


def data64(raw):
    return base64.b64encode(raw).decode()


def geometry(atlas):
    with np.load(atlas) as data:
        pos=data['pos'][::3,::4].copy()
        normals=data['normal'][::3,::4].copy()
        parts=data['part'][::3,::4]
        z=data['zs'][::3]
    missing=~np.isfinite(pos[:,:,0])
    nearest=distance_transform_edt(missing,return_distances=False,return_indices=True)
    pos=pos[tuple(nearest)]
    normals=normals[tuple(nearest)]
    bounds=[]
    for col in parts.T:
        rows=np.flatnonzero(col==1)
        bounds.append([float(z[rows].min()),float(z[rows].max())] if len(rows) else None)
    packed=np.concatenate([pos,normals],axis=2)
    return dict(w=parts.shape[1],h=parts.shape[0],z=[float(z[0]),float(z[-1])],
                bounds=bounds,grid=data64(np.rint(packed*8192).astype('<i2').tobytes()))


def main():
    p=argparse.ArgumentParser(description=__doc__)
    for name in ['audio','atlas','outline','work','out']:
        p.add_argument('--'+name,type=Path,required=True)
    p.add_argument('--features',type=Path)
    p.add_argument('--cues',type=Path)
    p.add_argument('--embed-audio',action='store_true')
    a=p.parse_args()
    a.work.mkdir(parents=True,exist_ok=True)
    audio=a.audio.read_bytes()
    fingerprint=hashlib.sha256(audio).hexdigest()
    if fingerprint!=json.loads((TRACK/'crest-authored.json').read_text())['source_audio_sha256']:
        p.error('supply the Aerodynamic recording matching the authored clock')
    def run(script,*args):
        subprocess.run([sys.executable, ROOT/'analysis'/script,*args],check=True)
    if not a.features:
        run('extract_loudness.py','--audio',a.audio,'--out',a.work/'loudness.json')
        run('extract_features.py','--audio',a.audio,'--out',a.work)
    features=a.features or a.work/'features.npz'
    catalog=json.loads(features.with_name('feature-catalog.json').read_text())
    if catalog['metadata']['source_sha256']!=fingerprint: p.error('Lab source mismatch')
    if not a.cues:
        run('build_crest_cues.py','--audio',a.audio,'--authored',TRACK/'crest-authored.json',
            '--stage-look',TRACK/'stage-look.json','--out',a.work/'crest-cues.json')
    cues=json.loads((a.cues or a.work/'crest-cues.json').read_text())
    if cues.get('source_audio_sha256',fingerprint)!=fingerprint: p.error('Crest source mismatch')
    with np.load(features) as lab:
        score=tonal_score(lab,cues)
    score['source_sha256']=fingerprint
    (a.work/'component-score.json').write_text(json.dumps(score))
    html=(ROOT/'render/crest/light-system.html').read_text()
    def replace(old,new):
        nonlocal html
        if html.count(old)!=1: raise ValueError('Crest template changed: '+old[:50])
        html=html.replace(old,new)
    payload=dict(geometry=geometry(a.atlas),outline=data64(a.outline.read_bytes()),score=score,
                 audio=data64(audio) if a.embed_audio else '')
    replace('const REN=new Ren();','const THOMAS='+json.dumps(payload,separators=(',',':'))+';\n'+(HERE/'gallery.js').read_text()+'\nconst REN=new Ren();')
    replace("const PHL=vC(0);","const PHL=1.35;")
    replace('R.begin(ctx2,W,H,yaw,pitch,D);','R.begin(ctx2,W,H,0,0,D);')
    replace('R.gain=1;drawShell(R,D.shell);drawCollar(R,0.75);drawSeams(R,0.75);drawFin(R,0.9,t,0,D.finGlow);','R.gain=1;')
    replace('R.flush(D.pal.c,D.width);fillLens(R,D);','R.flush(D.pal.c,D.width);')
    replace('R.bloom(D.bloom*(1+0.5*AUD.kick*re));','R.bloom(D.bloom*(1+0.5*AUD.kick*re));\n  finishThomas(ctx2,D,W,H,canvas.id==="bc");')
    replace('CREST / LIGHT SYSTEM','THOMAS / CREST LIGHT SYSTEM')
    i=html.index('</header>')+len('</header>')
    html=html[:i]+(HERE/'controls.html').read_text()+html[i:]
    replace('setSpec({});refreshLibs(null);','setupThomas();setSpec({});refreshLibs(null);')
    a.out.parent.mkdir(parents=True,exist_ok=True)
    a.out.write_text(html)

if __name__=='__main__':
    main()
