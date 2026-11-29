"""Serve the 3D catalog directly from Open Quipu without exporting every model."""

import argparse
import json
import os
import re
import sys
import webbrowser
from contextlib import closing
from functools import lru_cache
from html import escape
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))
from analysis.reconstruction.build_scene import build_scene  # noqa: E402
from analysis.reconstruction.corpus import PROCESSED_DIR, connect  # noqa: E402
from analysis.reconstruction.colors import load_palette, parse_expression  # noqa: E402
from quipu_renderer import Quipu  # noqa: E402
from quipu_renderer.catalog import page_name  # noqa: E402
from quipu_renderer.huanuco import huanuco_data, reference_model, render_huanuco  # noqa: E402
from quipu_renderer.preview import render_preview, render_preview_model  # noqa: E402
from quipu_renderer.web_assets import THREE_ASSETS, VENDOR  # noqa: E402

API = re.compile(r"/api/(QU\d+)_([A-Z]+\d+)\.json\Z")
PREVIEW = re.compile(r"/(QU\d+)_([A-Z]+\d+)_G(\d+)\.(svg|glb)\Z")
REFERENCE = re.compile(r"/huanuco-(all|[1-7])\.glb\Z")
MESH_QUALITY = "low" if os.environ.get("QUIPU_COMPACT_MESHES") == "1" else "medium"


def list_catalog():
    with closing(connect()) as con:
        counts = {(r[0], r[1]): r[2] for r in con.execute(
            "SELECT quipu_id, record_index, count(*) FROM cord GROUP BY quipu_id, record_index")}
        return [
            {"quipu_id": row["quipu_id"], "okr_id": okr, "alias": row["alias"], "provenance": row["provenance"],
             "cord_count": counts[row["quipu_id"], index], "href": page_name(row["quipu_id"], okr)}
            for row in con.execute("SELECT quipu_id, okr_ids, alias, provenance FROM quipu ORDER BY quipu_id")
            for index, okr in enumerate(json.loads(row["okr_ids"] or "[]"), 1)
            if (row["quipu_id"], index) in counts
        ]


@lru_cache(maxsize=1)
def palette_page():
    with closing(connect()) as con:
        palette = load_palette(con)
    items = "".join(f'<li><i style="background:{entry["hex"]}"></i><b>{escape(code)}</b> '
                    f'<code>{entry["hex"]}</code><br>{escape(entry["description"] or "")}</li>'
                    for code, entry in sorted(palette.items()))
    return (f'<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width">'
            '<title>Open Quipu Large color palette</title><style>body{max-width:1040px;margin:24px auto;padding:0 16px;'
            'font:16px/1.5 system-ui;color:#182825;background:#f2f2eb}ul{display:grid;grid-template-columns:'
            'repeat(auto-fill,minmax(155px,1fr));list-style:none;gap:12px;padding:0}li{padding:9px;background:white;'
            'border:1px solid #dcded9;border-radius:7px}i{display:block;height:55px;border:1px solid #b8bdb6;'
            'border-radius:4px;margin-bottom:6px}code{float:right}</style><a href="/">3D catalog</a>'
            f'<h1>Open Quipu Large color palette</h1><p>{len(palette)} RGB swatches from <code style="float:none">okr_ascher_color_dc</code>. '
            'Swatches show the stored RGB values without 3D shading. The names and RGB values are catalog approximations.</p>'
            f'<ul>{items}</ul></html>').encode("utf-8")


scene_for = lru_cache(maxsize=32)(build_scene)
preview_for = lru_cache(maxsize=48)(lambda qu, kh, gid: render_preview(scene_for(qu, kh), gid).encode("utf-8"))
preview_model = lru_cache(maxsize=12)(lambda qu, kh, gid: render_preview_model(scene_for(qu, kh), gid, MESH_QUALITY))


def handler_for(catalog):
    routes = {"/" + item["href"]: item for item in catalog}
    models = {path.removesuffix("_3d.html") + ".glb": item for path, item in routes.items()}
    entry = next((item for item in catalog if item["okr_id"] == "KH0457"), catalog[0])

    @lru_cache(maxsize=1)
    def huanuco():
        return render_huanuco(PROCESSED_DIR.parent, {item["href"] for item in catalog})

    @lru_cache(maxsize=1)
    def huanuco_json():
        return huanuco_data(PROCESSED_DIR.parent, {item["href"] for item in catalog})

    @lru_cache(maxsize=8)
    def reference(group):
        with closing(connect()) as con:
            palette = load_palette(con)
        return reference_model(PROCESSED_DIR.parent, int(group) if group != "all" else None, parse_expression, palette,
                               MESH_QUALITY)

    @lru_cache(maxsize=3)
    def viewer(qu, kh):
        return Quipu(scene_for(qu, kh)).html(catalog=catalog, previews=True, model_url=f"{qu}_{kh}.glb").encode("utf-8")

    @lru_cache(maxsize=3)
    def viewer_json(qu, kh):
        data = Quipu(scene_for(qu, kh)).viewer_data(catalog=catalog, previews=True, model_url=f"{qu}_{kh}.glb")
        return json.dumps(data, ensure_ascii=False).encode("utf-8")

    @lru_cache(maxsize=2)
    def model(qu, kh):
        scene = scene_for(qu, kh)
        quality = "low" if len(scene["cords"]) > 150 else MESH_QUALITY
        return Quipu(scene, quality=quality).glb()

    class ViewerHandler(BaseHTTPRequestHandler):
        def do_GET(self):
            path = urlsplit(self.path).path
            name = path.removeprefix("/vendor/")
            if path.startswith("/vendor/") and name in THREE_ASSETS and (VENDOR / name).is_file():
                self.send_document((VENDOR / name).read_bytes(), "text/javascript; charset=utf-8", "private, max-age=3600")
                return
            api = API.fullmatch(path)
            if api and "/" + page_name(*api.groups()) in routes:
                self.send_document(viewer_json(*api.groups()), "application/json; charset=utf-8", "no-cache")
                return
            if path == "/api/huanuco.json":
                try:
                    body = json.dumps(huanuco_json(), ensure_ascii=False).encode("utf-8")
                except (ValueError, OSError, KeyError) as error:
                    self.log_error("Huanuco comparison: %s", error)
                    self.send_error(503, "The Huanuco comparison reports are unavailable or incompatible")
                    return
                self.send_document(body, "application/json; charset=utf-8", "no-cache")
                return
            if path == "/api/catalog.json":
                self.send_document(json.dumps(catalog, ensure_ascii=False).encode("utf-8"),
                                   "application/json; charset=utf-8", "no-cache")
                return
            if path == "/palette.html":
                self.send_document(palette_page(), "text/html; charset=utf-8", "no-cache")
                return
            if path == "/huanuco-source.png":
                photo = Path(__file__).resolve().parents[1] / "dataset/sources/guides/images/huanuco-5.png"
                self.send_document(photo.read_bytes(), "image/png", "public, max-age=3600")
                return
            ref = REFERENCE.fullmatch(path)
            if ref:
                try:
                    self.send_document(reference(ref[1]), "model/gltf-binary", "no-cache")
                except (OSError, ValueError, KeyError):
                    self.send_error(503, "The Huanuco reference is unavailable")
                return
            if path in ("/huanuco.html", "/visual-search.html"):
                try:
                    self.send_document(huanuco(), "text/html; charset=utf-8", "no-cache")
                except (ValueError, OSError, KeyError) as error:
                    self.log_error("Huanuco comparison: %s", error)
                    self.send_error(503, "The Huanuco comparison reports are unavailable or incompatible")
                return
            if path in ("/", "/index.html"):
                self.send_response(302)
                self.send_header("Location", "/" + entry["href"])
                self.end_headers()
                return
            record = routes.get(path)
            if record:
                self.send_document(viewer(record["quipu_id"], record["okr_id"]), "text/html", "no-cache")
                return
            record = models.get(path)
            if record:
                self.send_document(model(record["quipu_id"], record["okr_id"]), "model/gltf-binary", "no-cache")
                return
            match = PREVIEW.fullmatch(path)
            if match and "/" + page_name(*match.groups()[:2]) in routes:
                qu, kh, gid, kind = match.groups()
                builder = preview_model if kind == "glb" else preview_for
                mime = "model/gltf-binary" if kind == "glb" else "image/svg+xml"
                try:
                    data = builder(qu, kh, int(gid))
                except LookupError:
                    self.send_error(404, "Unknown catalog group")
                else:
                    self.send_document(data, mime, "private, max-age=3600")
                return
            self.send_error(404, "Unknown viewer URL")

        def send_document(self, data, mime, cache):
            self.send_response(200)
            self.send_header("Content-Type", mime)
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", cache)
            self.end_headers()
            try:
                self.wfile.write(data)
            except ConnectionError:
                pass  # The user switched records before this document arrived.

    return ViewerHandler


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8766)
    parser.add_argument("--open", action="store_true", help="open the local viewer in the default browser")
    args = parser.parse_args()
    catalog = list_catalog()
    with ThreadingHTTPServer(("127.0.0.1", args.port), handler_for(catalog)) as server:
        url = f"http://localhost:{server.server_port}/"
        print(f"3D catalog ({len(catalog)} records): {url}", flush=True)
        if args.open:
            webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
