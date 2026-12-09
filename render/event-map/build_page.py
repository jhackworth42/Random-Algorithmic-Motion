"""Assemble the self-contained Event Map page from the template, the app script and event-map.json.

    python analysis/build_event_map.py          # refresh tracks/aerodynamic/event-map.json
    python render/event-map/build_page.py       # writes tracks/aerodynamic/crest-studio/dist/event-map.html
"""
import argparse
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent


def main():
    p = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    p.add_argument('--map', type=Path, default=ROOT / 'tracks/aerodynamic/event-map.json')
    p.add_argument('--out', type=Path, default=ROOT / 'tracks/aerodynamic/crest-studio/dist/event-map.html')
    a = p.parse_args()
    data = json.loads(a.map.read_text())
    html = (HERE / 'event-map.html').read_text()
    app = (HERE / 'event-map.js').read_text()
    for marker in ('/*__EVENT_MAP__*/null', '/*__APP__*/'):
        if html.count(marker) != 1:
            raise SystemExit(f'template marker missing: {marker}')
    payload = json.dumps(data, separators=(',', ':')).replace('</', '<\\/')
    html = html.replace('/*__EVENT_MAP__*/null', payload).replace('/*__APP__*/', app)
    a.out.parent.mkdir(parents=True, exist_ok=True)
    a.out.write_text(html)
    print(f'{a.out} ({len(html) // 1024} KB, {sum(l["count"] for l in data["lanes"])} events)')


if __name__ == '__main__':
    main()
