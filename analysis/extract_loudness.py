"""Read EBU R128 descriptors without changing the supplied recording.

FFmpeg emits 100 ms blocks. Each measurement is attached to the end of its
emitted block; M uses a 400 ms trailing window and S a 3 s trailing window.
The original block PTS is retained. Cumulative I/LRA are program statistics,
not instantaneous musical activity. True peak here is the maximum so far.
"""
from pathlib import Path
import argparse
import hashlib
import json
import math
import re
import subprocess


def extract(source, out):
    out=Path(out);out.parent.mkdir(parents=True,exist_ok=True)
    raw=out.with_name('loudness-metadata.txt')
    log=out.with_name('loudness-ffmpeg.log')
    command=['ffmpeg','-hide_banner','-nostats','-threads','1','-i',str(source),
             '-af',f'ebur128=metadata=1:peak=true,ametadata=mode=print:file={raw}',
             '-f','null','-']
    result=subprocess.run(command,capture_output=True,text=True)
    log.write_text(result.stderr)
    if result.returncode:raise RuntimeError(result.stderr[-4000:])
    frames=[];frame=None
    for line in raw.read_text().splitlines():
        if line.startswith('frame:'):
            if frame is not None:frames.append(frame)
            m=re.search(r'pts_time:([-+0-9.eE]+)',line)
            pts=float(m.group(1))
            frame={'block_pts':pts,'time':round(pts+.1,9)}
        elif frame is not None and line.startswith('lavfi.r128.'):
            key,value=line.split('=',1)
            value=float(value)
            frame[key[len('lavfi.r128.'):]]=value if math.isfinite(value) else None
    if frame is not None:frames.append(frame)
    for f in frames:
        f['momentary_valid']=f['time']>=.4 and f.get('M') is not None and f['M']>-70
        f['shortterm_valid']=f['time']>=3. and f.get('S') is not None and f['S']>-70
        peak=f.get('true_peak',0) or 0
        f['true_peak_dbfs_so_far']=20*math.log10(peak) if peak>0 else None
    data={'schema_version':1,'source_sha256':hashlib.sha256(Path(source).read_bytes()).hexdigest(),
          'method':'FFmpeg ebur128 metadata, true-peak mode; original recording not normalized.',
          'sample_interval_seconds':.1,
          'time_rule':'time = original block_pts + 0.1 seconds; measurement is available at the end of each emitted block.',
          'window_seconds':{'M':.4,'S':3.0},
          'units':{'M':'LUFS','S':'LUFS','I':'LUFS cumulative','LRA':'LU cumulative','true_peak':'linear full-scale maximum so far','true_peak_dbfs_so_far':'dBTP cumulative'},
          'limits':['A trailing loudness window responds more slowly than an attack detector by definition.',
                    'Integrated loudness, LRA and true_peak are cumulative program statistics, not frame-local motion controls.',
                    'Early/quiet values are flagged; interpolating display points does not add temporal resolution.'],
          'summary':frames[-1], 'frames':frames}
    out.write_text(json.dumps(data,indent=2,allow_nan=False)+'\n')
    print(json.dumps({'output':str(out.resolve()),'frames':len(frames),'last':data['summary']}))


if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--audio',type=Path,required=True);p.add_argument('--out',type=Path,required=True)
    a=p.parse_args();extract(a.audio,a.out)
