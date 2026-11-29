"""The public entry point: ``Quipu``, one quipu record ready to draw."""

from __future__ import annotations

import base64
import json
import shutil
import subprocess
from html import escape
from pathlib import Path

from . import svg as _svg
from .catalog import attach_similarity, catalog_groups, load_similarity, page_name
from .gltf import to_glb
from .web_assets import three_scripts
from .model3d import LAYOUTS as LAYOUTS_3D, QUALITY

SCHEMAS = ("quipu-scene/0.1", "quipu-scene/0.2")  # 0.2 adds optional fields; 0.1 scenes still draw
HERE = Path(__file__).parent
WEB = HERE / "web"
REPO_ROOT = HERE.parents[1]
VIEWER_SCRIPTS = ("timeline.js", "match-preview.js", "viewer.js")  # inlined in this order


def _check(value, allowed, name):
    if value not in allowed:
        raise ValueError(f"{name} must be one of {', '.join(map(repr, allowed))}, not {value!r}")


def validate_scene(scene) -> None:
    """Raise ``ValueError`` naming the first problem if ``scene`` cannot be drawn.

    Checks the schema version, the top-level sections and, for every cord, the fields the
    renderer reads; a parent that is missing from the record is allowed (it is drawn as a root).
    """
    if not isinstance(scene, dict):
        raise ValueError("a scene must be a dict or the path of its JSON file")
    if scene.get("schema_version") not in SCHEMAS:
        raise ValueError(f"expected schema_version {' or '.join(SCHEMAS)}, not {scene.get('schema_version')!r}")
    for key in ("record", "primary_cord", "cords", "corpus_revision", "generated_by", "provenance_counts"):
        if key not in scene:
            raise ValueError(f"scene has no {key!r}")
    if not isinstance(scene["cords"], list) or not scene["cords"]:
        raise ValueError("scene has no cords")
    seen = set()
    for i, c in enumerate(scene["cords"]):
        missing = [k for k in ("cord_id", "parent_cord_id", "level", "order", "direction", "group_id", "value",
                               "value_status", "color", "attachment", "length_cm", "length_source", "knots")
                   if k not in c]
        if missing:
            raise ValueError(f"cord {i} ({c.get('cord_id')!r}) lacks {', '.join(missing)}")
        if c["cord_id"] in seen:
            raise ValueError(f"cord_id {c['cord_id']!r} appears twice")
        seen.add(c["cord_id"])
        if not (isinstance(c["length_cm"], (int, float)) and c["length_cm"] > 0):
            raise ValueError(f"cord {c['cord_id']!r} has length_cm {c['length_cm']!r}; a drawn cord needs a positive length")
        if c["direction"] not in ("up", "down"):
            raise ValueError(f"cord {c['cord_id']!r} has direction {c['direction']!r}")


class Quipu:
    """One quipu record from a ``quipu-scene`` 0.1 or 0.2 scene (see docs/data-contract.md).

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
        validate_scene(scene)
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

    def viewer_data(self, layout: str = "expanded", highlights: dict | None = None, include_subsidiaries: bool = True,
                    *, catalog: list[dict] | None = None, previews: bool = False, model_url: str | None = None) -> dict:
        """The data a 3D viewer page needs (the ``QUIPU`` object of ``html()``), as a JSON-ready dict.

        ``highlights`` preloads similarity sets: ``{"Block A": "1-6, 9", "Pair": ["2.1", "9.1"]}``.
        Cords are named by dotted order path ("2.1" is subsidiary 1 of cord 2); ranges cover
        level-one cords. With ``include_subsidiaries`` a set also colors its cords' subsidiaries.
        """
        for name in highlights or {}:
            if ":" in name or "\n" in name:  # the viewer reads one "Name: cords" line per set
                raise ValueError(f"a set name cannot contain ':' or a line break: {name!r}")
        sets = [{"label": name, "cords": cords} for name, cords in (highlights or {}).items()]
        groups = catalog_groups(self.scene)
        record = self.scene["record"]
        active_page = page_name(record["quipu_id"], record["okr_id"])
        pages = {item["href"] for item in catalog or []}
        has_similarity = attach_similarity(self.scene, groups, load_similarity(REPO_ROOT / "dataset/processed"),
                                           pages, previews)
        return {
            "layout": layout,
            **({"model_url": model_url} if model_url else {"glb": base64.b64encode(self.glb(layout)).decode("ascii")}),
            "highlights": {"include_subsidiaries": include_subsidiaries, "sets": sets},
            "groups": groups,
            "has_similarity": has_similarity,
            "catalog": catalog or [],
            "active_page": active_page,
        }

    def html(self, layout: str = "expanded", highlights: dict | None = None, include_subsidiaries: bool = True,
             *, catalog: list[dict] | None = None, previews: bool = False, model_url: str | None = None) -> str:
        """Standalone 3D viewer page (one file: page, styles, script and model).

        ``highlights`` preloads similarity sets: ``{"Block A": "1-6, 9", "Pair": ["2.1", "9.1"]}``.
        Cords are named by dotted order path ("2.1" is subsidiary 1 of cord 2); ranges cover
        level-one cords. With ``include_subsidiaries`` a set also colors its cords' subsidiaries.
        """
        data = self.viewer_data(layout, highlights, include_subsidiaries, catalog=catalog, previews=previews,
                                model_url=model_url)
        page = (WEB / "viewer.html").read_text(encoding="utf-8")
        page = page.replace("__CSS__", (WEB / "viewer.css").read_text(encoding="utf-8").strip())
        script = "\n".join((WEB / name).read_text(encoding="utf-8").strip() for name in VIEWER_SCRIPTS)
        page = page.replace("__JS__", script)
        page = page.replace("__TITLE__", escape(self.title))
        page = page.replace("__THREE_SCRIPTS__", three_scripts(standalone=model_url is None))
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
