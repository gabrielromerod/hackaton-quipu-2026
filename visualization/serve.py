"""Local server for the evidence viewer: static files plus on-demand 3D pages.

    python visualization/serve.py            # then open http://127.0.0.1:8765/visualization/evidence-viewer/

``GET /render3d?key=QU0448:1`` (add ``top=1`` to also draw the upward top cords) builds the quipu scene (``analysis/reconstruction/build_scene.py``),
draws the 3D viewer page with ``quipu_renderer`` and highlights the cords of every rule match of
that record. Results are cached in ``dataset/processed/renders/``. The server binds to 127.0.0.1
only and serves the repository root, so use it on your own machine and never expose it.
"""

import argparse
import json
import re
import subprocess
import sys
from functools import partial
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'visualization'))
from quipu_renderer import Quipu  # noqa: E402

API = ROOT / 'dataset/processed/api/v1'
SCENES = ROOT / 'dataset/processed/reconstruction/scenes'
RENDERS = ROOT / 'dataset/processed/renders'
KEY = re.compile(r'^QU\d{4}:\d{1,2}$')
KH = re.compile(r'^KH\d{4}$')
MAX_CORDS = 1200  # a medium 3D page for 1,800 cords is over 100 MB; ask for ``force=1`` to try anyway


class RenderError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status, self.message = status, message


def highlights(record):
    """One similarity set per matching rule window, naming cords by their recorded order."""
    sets = {}
    for item in record['evidence']:
        if item['status'] != 'match' or len(sets) >= 8:
            continue
        spans = ', '.join(f'{record["groups"][g]["first_order"]}-{record["groups"][g]["last_order"]}'
                          for g in item['group_indexes'])
        groups = ' + '.join(f'G{record["groups"][g]["number"]}' for g in item['group_indexes'])
        name = f'{item["rule"]} {groups}'.replace(':', ' ')
        sets[name] = spans
    return sets


def without_top_cords(scene):
    """Drop cords drawn upward (classification T or negative level) and everything attached to them."""
    hidden = {c['cord_id'] for c in scene['cords'] if c.get('direction') == 'up'}
    changed = True
    while changed:
        changed = False
        for cord in scene['cords']:
            if cord['cord_id'] not in hidden and cord.get('parent_cord_id') in hidden:
                hidden.add(cord['cord_id'])
                changed = True
    return dict(scene, cords=[c for c in scene['cords'] if c['cord_id'] not in hidden]), len(hidden)


def render(key, force=False, top=False):
    if not KEY.match(key):
        raise RenderError(HTTPStatus.BAD_REQUEST, 'Invalid record key.')
    record_file = API / 'records' / (key.replace(':', '_') + '.json')
    if not record_file.is_file():
        raise RenderError(HTTPStatus.NOT_FOUND, f'{key} is not in the exported API. Run analysis/export_api.py.')
    record = json.loads(record_file.read_text(encoding='utf-8'))
    if not record.get('okr_id') or not KH.match(record['okr_id']):
        raise RenderError(HTTPStatus.UNPROCESSABLE_ENTITY, 'This record has no KH identifier, so no 3D scene can be built.')
    if record['cord_count'] > MAX_CORDS and not force:
        raise RenderError(HTTPStatus.REQUEST_ENTITY_TOO_LARGE,
                          f'{record["cord_count"]} cords would produce a very large page. Add force=1 to try anyway.')
    page = RENDERS / f'{record["quipu_id"]}_{record["okr_id"]}{"_top" if top else ""}.html'
    if not page.is_file():
        scene = SCENES / f'{record["quipu_id"]}_{record["okr_id"]}.json'
        if not scene.is_file():
            done = subprocess.run([sys.executable, str(ROOT / 'analysis/reconstruction/build_scene.py'),
                                   record['quipu_id'], record['okr_id']], cwd=ROOT, capture_output=True, text=True)
            if done.returncode:
                raise RenderError(HTTPStatus.INTERNAL_SERVER_ERROR, 'Scene build failed: ' + done.stderr.strip()[-300:])
        RENDERS.mkdir(parents=True, exist_ok=True)
        source = json.loads(scene.read_text(encoding='utf-8'))
        if not top:
            source, _ = without_top_cords(source)
        Quipu(source, quality='low').save(page, highlights=highlights(record))
    return page.read_bytes()


class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()

    def do_GET(self):
        url = urlparse(self.path)
        if url.path != '/render3d':
            return super().do_GET()
        query = parse_qs(url.query)
        try:
            body = render(query.get('key', [''])[0], force=query.get('force') == ['1'], top=query.get('top') == ['1'])
            status, kind = HTTPStatus.OK, 'text/html; charset=utf-8'
        except Exception as error:  # a failed build must answer, not drop the connection
            if not isinstance(error, RenderError):
                error = RenderError(HTTPStatus.INTERNAL_SERVER_ERROR, f'{type(error).__name__}: {error}')
            body = json.dumps({'error': error.message}).encode('utf-8')
            status, kind = error.status, 'application/json; charset=utf-8'
        self.send_response(status)
        self.send_header('Content-Type', kind)
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--port', type=int, default=8765)
    arguments = parser.parse_args()
    server = ThreadingHTTPServer(('127.0.0.1', arguments.port), partial(Handler, directory=str(ROOT)))
    print(f'Serving {ROOT} at http://127.0.0.1:{arguments.port}/visualization/evidence-viewer/')
    server.serve_forever()


if __name__ == '__main__':
    main()
