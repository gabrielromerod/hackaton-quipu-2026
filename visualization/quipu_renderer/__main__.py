"""Command line: ``python3 visualization/quipu_renderer SCENE.json -o OUT.html [-o OUT.png ...]``.

The output format follows each file's suffix (.svg, .png, .glb, .html). ``--layout`` is
measured|schematic|spaced|stretched|illustrated for .svg and .png, and expanded|measured for .glb and .html. ``--highlights``
takes a JSON object of similarity sets, e.g. ``{"Block A": "1-6, 9"}``.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

if not __package__:  # run as a directory: make the package importable
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from quipu_renderer import Quipu  # noqa: E402


def main(argv=None):
    ap = argparse.ArgumentParser(prog="quipu_renderer", description="Draw a quipu-scene file (0.1 or 0.2)")
    ap.add_argument("scene", type=Path)
    ap.add_argument("-o", "--out", type=Path, action="append", required=True, help=".svg, .png, .glb or .html (repeatable)")
    ap.add_argument("--layout", help="svg, png: measured|schematic|spaced|stretched|illustrated (default measured); glb, html: expanded|measured (default expanded)")
    ap.add_argument("--per-row", type=int, help="svg, png with spaced|stretched: cords per row before wrapping (default 28; fits A4 or Letter landscape)")
    ap.add_argument("--theme", choices=("dark", "light"), help="svg, png with illustrated: background (default dark)")
    ap.add_argument("--scale", type=float, help="png: size multiplier (default 2; 3.125 = 300 dpi when printed)")
    ap.add_argument("--quality", choices=Quipu.QUALITIES, default="medium", help="3D mesh resolution")
    ap.add_argument("--highlights", type=Path, help="JSON object of similarity sets for .html")
    ap.add_argument("--no-subsidiaries", action="store_true", help="similarity sets do not color subsidiaries")
    args = ap.parse_args(argv)
    try:
        quipu = Quipu(args.scene, quality=args.quality)
        for out in args.out:
            options = {"layout": args.layout} if args.layout else {}
            kind = out.suffix.lower()
            if kind in (".svg", ".png") and args.per_row is not None:
                options["per_row"] = args.per_row
            if kind in (".svg", ".png") and args.theme:
                options["theme"] = args.theme
            if kind == ".png" and args.scale is not None:
                options["scale"] = args.scale
            if kind == ".html":
                if args.highlights:
                    options["highlights"] = json.loads(args.highlights.read_text(encoding="utf-8"))
                options["include_subsidiaries"] = not args.no_subsidiaries
            print(quipu.save(out, **options))
    except (ValueError, RuntimeError) as err:
        ap.error(str(err))


if __name__ == "__main__":
    main()
