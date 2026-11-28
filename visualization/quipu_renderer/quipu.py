"""The public entry point: ``Quipu``, one quipu record ready to draw."""

from __future__ import annotations

import base64
import json
import shutil
import subprocess
from html import escape
from pathlib import Path

from . import svg as _svg
from .gltf import to_glb
from .model3d import LAYOUTS as LAYOUTS_3D, QUALITY

SCHEMA = "quipu-scene/0.1"
HERE = Path(__file__).parent


def _check(value, allowed, name):
    if value not in allowed:
        raise ValueError(f"{name} must be one of {', '.join(map(repr, allowed))}, not {value!r}")


class Quipu:
    """One quipu record from a ``quipu-scene/0.1`` scene (see docs/data-contract.md).

    >>> quipu = Quipu("dataset/processed/reconstruction/scenes/QU0001_KH0002.json", quality="low")
    >>> quipu.save("kh0002.html", highlights={"Block A": "1-6, 9", "Pair": "2.1, 9.1"})
    >>> quipu.save("kh0002.svg", layout="schematic")
    >>> quipu.save("kh0002.png", layout="spaced", scale=3)  # printable: every knot can be counted
    >>> glb_bytes = quipu.glb(layout="measured")

    ``scene`` is the scene dict or the path of its JSON file. ``quality`` sets 3D mesh
    resolution only (``"low"``, ``"medium"`` or ``"high"``). Recorded values are the
    same at every quality; swaying cords are sampled more or less finely.
    """

    LAYOUTS_2D = _svg.LAYOUTS          # "measured", "schematic", "spaced", "stretched", "illustrated"
    LAYOUTS_3D = LAYOUTS_3D            # "expanded", "measured"
    QUALITIES = tuple(QUALITY)         # "low", "medium", "high"

    def __init__(self, scene: dict | str | Path, quality: str = "medium"):
        if isinstance(scene, (str, Path)):
            scene = json.loads(Path(scene).read_text(encoding="utf-8"))
        if not isinstance(scene, dict) or scene.get("schema_version") != SCHEMA:
            raise ValueError(f"expected a {SCHEMA} scene (a dict or the path of its JSON file)")
        _check(quality, self.QUALITIES, "quality")
        self.scene = scene
        self.quality = quality

    @property
    def title(self) -> str:
        rec = self.scene["record"]
        return f"{rec['quipu_id']} / {rec['okr_id']}" + (f" · {rec['alias']}" if rec.get("alias") else "")

    def __repr__(self):
        return f"Quipu({self.title!r}, cords={len(self.scene['cords'])}, quality={self.quality!r})"

    def svg(self, layout: str = "measured", x_scale: float | None = None, y_scale: float | None = None,
            per_row: int = 28, theme: str = "dark") -> str:
        """2D drawing.

        ``measured`` and ``schematic`` draw knots at their recorded centimetres (``x_scale``: px per cm
        along the primary cord, measured layout, default 28; ``y_scale``: px per cm along cords, default 6).
        ``spaced`` and ``stretched`` are for print: every knot and turn can be counted by eye.
        ``spaced`` puts knots in one row per decimal place; ``stretched`` keeps them to scale
        (``y_scale`` px per cm, chosen from the data when omitted). Both wrap after ``per_row`` cords.
        ``illustrated`` is a front view of the 3D ``expanded`` model drawn as twisted rope
        (``y_scale`` px per cm, default 20; ``theme`` ``"dark"`` or ``"light"``).
        """
        _check(layout, self.LAYOUTS_2D, "layout")
        return _svg.render(self.scene, layout, x_scale, y_scale, per_row, theme)

    def png(self, layout: str = "measured", scale: float = 2.0, **options) -> bytes:
        """2D drawing as PNG, ``scale`` times the SVG size; ``options`` go to ``svg()``.

        The SVG is sized for print at 96 px per inch, so ``scale=3.125`` gives 300 dpi.

        Converts ``svg()`` with ``rsvg-convert`` (librsvg) when it is on the PATH, else with
        the ``cairosvg`` package. Raises ``RuntimeError`` if neither is installed.
        """
        if not scale > 0:
            raise ValueError(f"scale must be positive, not {scale!r}")
        drawing = self.svg(layout, **options).encode("utf-8")
        exe = shutil.which("rsvg-convert")
        if exe:
            run = subprocess.run([exe, "--zoom", str(scale), "--format", "png"], input=drawing, capture_output=True)
            if run.returncode:
                raise RuntimeError(f"rsvg-convert failed: {run.stderr.decode(errors='replace').strip()}")
            return run.stdout
        try:
            import cairosvg
        except ImportError:
            raise RuntimeError("PNG export needs rsvg-convert (librsvg, e.g. `brew install librsvg`) "
                               "or the cairosvg package (`pip install cairosvg`)") from None
        return cairosvg.svg2png(bytestring=drawing, scale=scale)

    def glb(self, layout: str = "expanded") -> bytes:
        """3D model as binary glTF 2.0; every cord node carries its scene record in ``extras``."""
        _check(layout, self.LAYOUTS_3D, "layout")
        return to_glb(self.scene, layout, self.quality)

    def html(self, layout: str = "expanded", highlights: dict | None = None, include_subsidiaries: bool = True) -> str:
        """Standalone 3D viewer page (one file: page, styles, script and model).

        ``highlights`` preloads similarity sets: ``{"Block A": "1-6, 9", "Pair": ["2.1", "9.1"]}``.
        Cords are named by dotted order path ("2.1" is subsidiary 1 of cord 2); ranges cover
        level-one cords. With ``include_subsidiaries`` a set also colors its cords' subsidiaries.
        """
        for name in highlights or {}:
            if ":" in name or "\n" in name:  # the viewer reads one "Name: cords" line per set
                raise ValueError(f"a set name cannot contain ':' or a line break: {name!r}")
        sets = [{"label": name, "cords": cords} for name, cords in (highlights or {}).items()]
        data = {"layout": layout, "glb": base64.b64encode(self.glb(layout)).decode("ascii"),
                "highlights": {"include_subsidiaries": include_subsidiaries, "sets": sets}}
        web = HERE / "web"
        page = (web / "viewer.html").read_text(encoding="utf-8")
        page = page.replace("__CSS__", (web / "viewer.css").read_text(encoding="utf-8").strip())
        page = page.replace("__JS__", (web / "viewer.js").read_text(encoding="utf-8").strip())
        page = page.replace("__TITLE__", escape(self.title))
        return page.replace("__DATA__", json.dumps(data, ensure_ascii=False).replace("</", "<\\/"))

    def save(self, path: str | Path, **options) -> Path:
        """Write ``.svg``, ``.png``, ``.glb`` or ``.html`` (chosen by suffix); ``options`` go to that method."""
        path = Path(path)
        kind = path.suffix.lower().lstrip(".")
        _check(kind, ("svg", "png", "glb", "html"), "file suffix")
        if kind in ("png", "glb"):
            path.write_bytes(getattr(self, kind)(**options))
        else:
            path.write_text(getattr(self, kind)(**options), encoding="utf-8")
        return path
