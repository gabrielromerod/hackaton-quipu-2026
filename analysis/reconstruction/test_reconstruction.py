"""Regression tests against the organizers' worked example (QU0001 / KH0002).

Expected facts come from docs/reference/reconstructing-a-quipu.md.

Run from the repository root::

    python3 -m unittest discover -s analysis/reconstruction -p 'test_*.py'
"""

from __future__ import annotations

import importlib.util
import json
import re
import shutil
import struct
import sys
import unittest
from collections import Counter
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

from build_scene import build_scene  # noqa: E402

# Display anchors move with mesh resolution (sway curves are sampled differently) and the
# per-knot mesh ranges exist only when meshes are built; records must match everywhere else.
DISPLAY_KEYS = ("display_start", "display_end", "display_shift_cm", "draw")


def strip_display(rows):
    out = []
    for e in rows:
        e = {k: v for k, v in e.items() if k not in DISPLAY_KEYS}
        if "knots" in e:
            e["knots"] = [{k: v for k, v in kn.items() if k != "display"} for kn in e["knots"]]
        out.append(e)
    return out
from colors import parse_expression  # noqa: E402

sys.path.insert(0, str(HERE.parents[1] / "visualization"))

from quipu_renderer import Quipu  # noqa: E402
from quipu_renderer import model3d, svg  # noqa: E402
from quipu_renderer.geometry import CM, Mesh, Path3, sweep  # noqa: E402
from quipu_renderer.knots import COIL_TYPES, knot_turns  # noqa: E402


class GuideExample(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.scene = build_scene("QU0001", "KH0002")
        cls.by_order = {c["order"]: c for c in cls.scene["cords"] if c["level"] == 1}

    def test_cord_counts_by_level(self):
        self.assertEqual(Counter(c["level"] for c in self.scene["cords"]), {1: 14, 2: 16, 3: 1})

    def test_top_cords_point_up(self):
        up = sorted(o for o, c in self.by_order.items() if c["direction"] == "up")
        self.assertEqual(up, [7, 14])

    def test_cord_two_and_children(self):
        cord = self.by_order[2]
        self.assertEqual(cord["value"], 39)
        kids = sorted((c for c in self.scene["cords"] if c["parent_cord_id"] == cord["cord_id"]), key=lambda c: c["order"])
        self.assertEqual([(c["order"], c["value"]) for c in kids], [(1, 2), (2, 1)])

    def test_groups_and_spacing(self):
        groups = [(g["first_order"], g["last_order"], g["spacing_after_cm"]) for g in self.scene["groups"]]
        self.assertEqual(groups, [(1, 6, 0.0), (7, 7, 6.5), (8, 13, 0.0), (14, 14, 40.0)])
        g7, g8 = self.scene["groups"][1], self.scene["groups"][2]
        self.assertAlmostEqual(g8["start_cm"] - g7["end_cm"], 6.5)

    def test_every_quantity_has_a_provenance_label(self):
        for c in self.scene["cords"]:
            self.assertIn(c["length_source"], {"recorded", "imputed_group_median", "imputed_record_median", "imputed_global_median"})
            self.assertTrue(c["attachment"]["position_source"])
            for k in c["knots"]:
                self.assertIn(k["position_source"], {"recorded", "spread_in_cluster", "missing"})


class MissingValues(unittest.TestCase):
    def test_missing_value_is_not_rendered_as_zero(self):
        cord = {"value": None, "value_status": "omitted_knots"}
        self.assertEqual(svg.value_label(cord), "?")
        self.assertEqual(svg.value_label({"value": None, "value_status": "no_knots"}), "–")
        self.assertEqual(svg.value_label({"value": 0, "value_status": "available"}), "0")

    def test_svg_renders_every_layout(self):
        quipu = Quipu(build_scene("QU0001", "KH0002"))
        for layout in Quipu.LAYOUTS_2D:
            drawing = quipu.svg(layout)
            self.assertTrue(drawing.startswith("<svg") and drawing.endswith("</svg>"))
            self.assertIn("QU0001 / KH0002", drawing)


class GltfExport(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.scene = build_scene("QU0001", "KH0002")

    @staticmethod
    def parse(glb):
        magic, version, total = struct.unpack("<III", glb[:12])
        json_len, json_type = struct.unpack("<II", glb[12:20])
        return (magic, version, total, json_type), json.loads(glb[20:20 + json_len]), json_len

    def test_glb_is_well_formed_and_keeps_provenance(self):
        glb = Quipu(self.scene).glb()
        header, gltf, json_len = self.parse(glb)
        self.assertEqual(header, (0x46546C67, 2, len(glb), 0x4E4F534A))
        bin_len, bin_type = struct.unpack("<II", glb[20 + json_len:28 + json_len])
        self.assertEqual((bin_len, bin_type), (gltf["buffers"][0]["byteLength"], 0x004E4942))
        for acc in gltf["accessors"]:
            view = gltf["bufferViews"][acc["bufferView"]]
            self.assertEqual(view["byteOffset"] % 4, 0)
            self.assertEqual(view["byteLength"], {"VEC2": 8, "VEC3": 12, "SCALAR": 4}[acc["type"]] * acc["count"])
        cords = [n for n in gltf["nodes"] if "cord_id" in n.get("extras", {})]
        self.assertEqual(len(cords), 31)
        by_order = {n["extras"]["order"]: n["extras"] for n in cords if n["extras"]["level"] == 1}
        self.assertEqual(by_order[2]["value"], 39)
        self.assertIn("position_source", by_order[2]["attachment"])
        self.assertEqual(by_order[2]["label"], "2")
        self.assertEqual(gltf["nodes"][-1]["extras"]["layout"], "expanded")

    def test_both_layouts_keep_recorded_lengths_and_labels(self):
        by_id = {c["cord_id"]: c for c in self.scene["cords"]}
        for layout in Quipu.LAYOUTS_3D:
            paths = []
            meshes = model3d.build_meshes(self.scene, layout, collect=paths)
            self.assertEqual(len(paths), 31)
            for cord_id, _, pts in paths:
                drawn = Path3(pts).total / CM
                self.assertAlmostEqual(drawn, by_id[cord_id]["length_cm"], delta=0.01, msg=(layout, cord_id))
            labels = {e["label"] for _, e, _ in meshes if "label" in e}
            self.assertTrue({"2", "2.1", "2.2"} <= labels, layout)

    def test_expanded_columns_do_not_overlap(self):
        paths = []
        model3d.build_meshes(self.scene, "expanded", collect=paths)
        st = model3d.STYLES["expanded"]
        # Hanging parts (end points) sit in distinct columns at least one pitch minus the sway apart.
        ends = sorted(pts[-1][0] for _, _, pts in paths)
        self.assertGreater(min(b - a for a, b in zip(ends, ends[1:])), st.lane - 2 * st.sway_x - 1e-9)

    def test_quality_changes_resolution_not_records(self):
        sizes, extras = {}, {}
        for quality in Quipu.QUALITIES:
            glb = Quipu(self.scene, quality=quality).glb()
            sizes[quality] = len(glb)
            nodes = self.parse(glb)[1]["nodes"]
            extras[quality] = [n["extras"] for n in nodes if "cord_id" in n.get("extras", {})]
        self.assertLess(sizes["low"], sizes["medium"])
        self.assertLess(sizes["medium"], sizes["high"])
        # Records are identical; sway curves are only sampled differently, so display
        # anchors and shifts move by under 1 mm.
        self.assertEqual(strip_display(extras["low"]), strip_display(extras["high"]))
        for lo, hi in zip(extras["low"], extras["high"]):
            self.assertLess(max(abs(a - b) for a, b in zip(lo["display_end"], hi["display_end"])), 0.001)
            self.assertLess(abs(lo["display_shift_cm"] - hi["display_shift_cm"]), 0.1)


class PrintLayouts(unittest.TestCase):
    """The spaced and stretched drawings must let a reader count every knot and turn on paper."""

    @classmethod
    def setUpClass(cls):
        cls.scene = build_scene("QU0001", "KH0002")
        cls.quipu = Quipu(cls.scene)

    @staticmethod
    def marks(drawing):
        """(cx, cy) of single-knot dots, and the number of long-knot turn bars, in the drawing."""
        dots = [(float(x), float(y)) for x, y in re.findall(
            rf'<circle cx="([\d.]+)" cy="([\d.]+)" r="{svg.DOT_R}" fill="{svg.INK}"', drawing)]
        return dots, drawing.count('width="8.6" height="4.6"')

    def test_knot_places(self):
        place = lambda t, v: svg.knot_place({"type": t, "value_type": v})
        self.assertEqual([place("S", 1), place("S", 10), place("S", 1000), place("L", 7), place("E", 1)], [0, 1, 3, 0, 0])
        self.assertIsNone(place("S", 9))   # not a place value: drawn in the "?" row, not guessed
        self.assertIsNone(place(None, 10))

    def test_one_mark_per_knot_and_turn(self):
        singles = sum(k["type"] == "S" for c in self.scene["cords"] for k in c["knots"])
        turns = sum(k["turns"] for c in self.scene["cords"] for k in c["knots"] if k["type"] == "L")
        for layout in ("spaced", "stretched"):
            dots, bars = self.marks(self.quipu.svg(layout))
            self.assertEqual(len(dots), singles + 1, layout)  # + the legend sample
            self.assertEqual(bars, turns + 3, layout)         # + the 3-turn legend sample

    def test_dots_on_one_cord_never_touch(self):
        for layout in ("spaced", "stretched"):
            dots, _ = self.marks(self.quipu.svg(layout))
            by_column = {}
            for x, y in dots:
                by_column.setdefault(x, []).append(y)
            for ys in by_column.values():
                ys.sort()
                for a, b in zip(ys, ys[1:]):
                    self.assertGreaterEqual(b - a, 2 * svg.DOT_R + 3, layout)

    def test_rows_keep_subsidiaries_with_their_cord(self):
        for per_row in (5, 12, 28):
            rows, path, _, parent = svg._columns(self.scene, per_row)
            row_of = {c["cord_id"]: i for i, row in enumerate(rows) for block in row for c in block}
            self.assertEqual(len(row_of), len(self.scene["cords"]))
            for cid, p in parent.items():
                self.assertEqual(row_of[cid], row_of[p["cord_id"]], path[cid])
        with self.assertRaises(ValueError):
            self.quipu.svg("spaced", per_row=0)


class IllustratedLayout(unittest.TestCase):
    """The 2D rope drawing is a front view of the 3D expanded model."""

    @classmethod
    def setUpClass(cls):
        cls.scene = build_scene("QU0001", "KH0002")

    def test_layout_only_matches_the_model(self):
        with_meshes = model3d.build_meshes(self.scene, "expanded", "low")
        layout_only = model3d.build_meshes(self.scene, "expanded", "low", meshes=False)
        self.assertEqual([n for n, _, _ in with_meshes], [n for n, _, _ in layout_only])
        self.assertEqual(strip_display([e for _, e, _ in with_meshes]), strip_display([e for _, e, _ in layout_only]))
        # Mesh-only fields stay empty when no mesh is built.
        for _, e, _ in layout_only:
            self.assertTrue(all(k["display"] is None for k in e.get("knots", [])))
        self.assertTrue(all(not m for _, _, m in layout_only))

    def test_every_cord_tie_and_knot_turn_is_drawn(self):
        drawing = Quipu(self.scene).svg("illustrated")
        cords = self.scene["cords"]
        self.assertEqual(drawing.count("<title>"), len(cords))
        turns = {"S": 1, "E": 2}
        wraps = sum(max(2, knot_turns(k)[0] or 2) if k["type"] in COIL_TYPES else turns.get(k["type"], 1)
                    for c in cords for k in c["knots"] if k["position_cm"] is not None)
        legend = 1 + 3 + 2  # single, long (3 turns) and figure-eight samples
        self.assertEqual(drawing.count('stroke-opacity="0.55" stroke-width="0.9"'), wraps + legend)
        # Every cord has a tie of two bights; the legend shows one more tie.
        self.assertEqual(drawing.count('stroke-opacity="0.7" stroke-width="1.3"'), 2 * len(cords) + 2)
        for c in cords:
            self.assertIn(f">{svg.value_label(c)}</text>", drawing)

    def test_legend_fits_a_small_quipu(self):
        # A narrow quipu (11 cords) once made the right legend column run past the page edge.
        drawing = Quipu(build_scene("QU0130", "KH0133")).svg("illustrated")
        width = float(re.search(r'width="([\d.]+)"', drawing).group(1))
        for x, label in re.findall(r'<text x="([\d.]+)" y="[\d.]+" font-size="10" fill="[^"]+">([^<]+)</text>', drawing):
            self.assertLessEqual(float(x) + 5.5 * len(label), width, label)  # 5.5 px: wide estimate of a 10 px glyph

    def test_themes(self):
        quipu = Quipu(self.scene)
        self.assertIn(svg.THEMES["light"]["bg"], quipu.svg("illustrated", theme="light"))
        with self.assertRaises(ValueError):
            quipu.svg("illustrated", theme="sepia")


class QaRegressions(unittest.TestCase):
    """Defects found in the 2026-11-28 code review."""

    @classmethod
    def setUpClass(cls):
        cls.scene = build_scene("QU0001", "KH0002")

    def test_missing_order_is_never_invented(self):
        scene = json.loads(json.dumps(self.scene))
        sub = next(c for c in scene["cords"] if c["level"] == 2)
        sub["order"] = None
        _, path, _, _ = svg._columns(scene, 28)
        self.assertTrue(path[sub["cord_id"]].endswith(".?"), path[sub["cord_id"]])
        self.assertIn("order #?", svg.cord_tooltip(sub))

    def test_unrecorded_ply_is_drawn_without_a_lean(self):
        self.assertEqual([model3d._hand({"twist": t}) for t in ("Z", "S", None)], [1.0, -1.0, 0.0])
        tube = Mesh(0)
        sweep(tube, Path3([(0.0, 0.0, 0.0), (0.0, -0.1, 0.0)]), lambda s: 0.002, lambda s, j: (1, 1, 1), 0.0, 8,
              cap_end=False)
        self.assertEqual({uv[0] for uv in tube.uv}, {0.0})  # the ply texture shows level bands

    def test_drawings_state_what_they_cannot_show(self):
        scene = json.loads(json.dumps(self.scene))
        cord = next(c for c in scene["cords"] if c["knots"])
        cord["knots"][0]["position_cm"] = cord["length_cm"] + 5  # recorded past the cord end
        notes = svg.caveats(scene, "not drawn", clamps_knots=True)
        self.assertTrue(any("color along the cord" in n for n in notes))  # KH0002 has one such cord
        self.assertTrue(any("1 knot recorded past the end" in n for n in notes))
        self.assertIn("past the end of the cord", Quipu(scene).svg("measured"))
        nodes = model3d.build_meshes(scene, "expanded", "low")
        parts = next(parts for name, _, parts in nodes if name == cord["cord_id"])
        self.assertIn(model3d.MAT["knot_inferred_position"], [m.material for m in parts])

    def test_set_names_cannot_break_the_viewer_format(self):
        with self.assertRaises(ValueError):
            Quipu(self.scene).html(highlights={"A: B": "1-6"})


class QuipuInterface(unittest.TestCase):
    @unittest.skipUnless(shutil.which("rsvg-convert") or importlib.util.find_spec("cairosvg"), "no SVG-to-PNG converter")
    def test_png_export(self):
        quipu = Quipu(build_scene("QU0001", "KH0002"))
        png = quipu.png("schematic", scale=1)
        self.assertEqual(png[:8], b"\x89PNG\r\n\x1a\n")
        width_1x = struct.unpack(">I", png[16:20])[0]
        width_2x = struct.unpack(">I", quipu.png("schematic", scale=2)[16:20])[0]
        self.assertAlmostEqual(width_2x / width_1x, 2.0, delta=0.01)
        with self.assertRaises(ValueError):
            quipu.png(scale=0)

    def test_rejects_bad_input(self):
        scene = build_scene("QU0001", "KH0002")
        with self.assertRaises(ValueError):
            Quipu({"cords": []})
        with self.assertRaises(ValueError):
            Quipu(scene, quality="ultra")
        with self.assertRaises(ValueError):
            Quipu(scene).glb(layout="schematic")
        with self.assertRaises(ValueError):
            Quipu(scene).save("quipu.bmp")

    def test_html_is_one_standalone_page(self):
        quipu = Quipu(build_scene("QU0001", "KH0002"), quality="low")
        page = quipu.html(highlights={"Block A": "1-6"})
        self.assertIn('"label": "Block A"', page)
        self.assertIn('"layout": "expanded"', page)
        for placeholder in ("__CSS__", "__JS__", "__TITLE__", "__DATA__"):
            self.assertNotIn(placeholder, page)
        self.assertEqual(page.count('"glb":'), 1)  # one model, embedded once
        self.assertIn('"layout": "measured"', quipu.html(layout="measured"))
        with self.assertRaises(ValueError):
            quipu.html(layout="schematic")


class Colors(unittest.TestCase):
    PALETTE = {"W": {"hex": "#f4f4f4", "description": "white"}, "AB": {"hex": "#a86540", "description": "light brown"}}

    def test_operators(self):
        self.assertEqual(parse_expression("AB:W", self.PALETTE)["intervals"][0]["mode"], "mottled")
        self.assertEqual(parse_expression("AB-W", self.PALETTE)["intervals"][0]["mode"], "barber_pole")
        self.assertEqual(len(parse_expression("W | AB", self.PALETTE)["intervals"]), 2)

    def test_absent_and_unknown(self):
        self.assertEqual(parse_expression("", self.PALETTE)["intervals"], [])
        self.assertFalse(parse_expression("MBT", self.PALETTE)["resolved"])


if __name__ == "__main__":
    unittest.main()
