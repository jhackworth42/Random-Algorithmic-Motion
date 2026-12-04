"""Assemble the standalone Crest choreography page from the page source and a cues file.

  python render/crest/build_page.py --cues work/aerodynamic/crest-cues.json \
    --out work/aerodynamic/crest-choreography.html

The page holds timing data only. Load the recording in the page to hear it in sync; it stays on the device.
"""
import argparse, json, pathlib

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--cues', required=True); ap.add_argument('--out', required=True); ap.add_argument('--coverage'); a = ap.parse_args()
    here = pathlib.Path(__file__).parent
    head = (here / 'choreography.head.html').read_text(); engine = (here / 'engine.js').read_text(); app = (here / 'choreography.app.js').read_text()
    cues = json.load(open(a.cues))
    coverage = json.loads(pathlib.Path(a.coverage).read_text()) if a.coverage else None
    if coverage and coverage['source_audio_sha256'] != cues.get('source_audio_sha256'):
        ap.error('coverage and cues use different recordings')
    retro = (here / 'thomas-retro.js').read_text()
    payload = json.dumps(cues, separators=(',', ':')).replace('<', '\\u003c')
    audit = json.dumps(coverage, separators=(',', ':')).replace('<', '\\u003c')
    page = head + f'const CUES={payload};\nconst COVERAGE={audit};\n' + engine + retro + app
    pathlib.Path(a.out).write_text(page); print(f'{a.out}: {len(page) // 1024} KB')

if __name__ == '__main__':
    main()
