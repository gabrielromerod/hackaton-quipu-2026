"""Regression tests against the organizers' worked example (QU0001 / KH0002).

Expected facts come from docs/reference/reconstructing-a-quipu.md.

Run from the repository root::

    python3 -m unittest discover -s analysis/reconstruction -p 'test_*.py'
"""

from __future__ import annotations

import importlib.util
import sys
import unittest
from collections import Counter
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

from build_scene import build_scene  # noqa: E402
from colors import parse_expression  # noqa: E402

RENDERER = HERE.parents[1] / "visualization" / "quipu-renderer" / "render_svg.py"


def load_renderer():
    spec = importlib.util.spec_from_file_location("render_svg", RENDERER)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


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
        render = load_renderer()
        cord = {"value": None, "value_status": "omitted_knots"}
        self.assertEqual(render.value_label(cord), "?")
        self.assertEqual(render.value_label({"value": None, "value_status": "no_knots"}), "–")
        self.assertEqual(render.value_label({"value": 0, "value_status": "available"}), "0")

    def test_svg_renders_both_layouts(self):
        render = load_renderer()
        scene = build_scene("QU0001", "KH0002")
        for layout in ("measured", "schematic"):
            svg = render.render(scene, layout)
            self.assertTrue(svg.startswith("<svg") and svg.endswith("</svg>"))
            self.assertIn("QU0001 / KH0002", svg)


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
