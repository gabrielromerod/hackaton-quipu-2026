"""Regression checks for the catalog group and color display in the 3D viewer."""

import sys
import unittest
import json
import struct
from pathlib import Path
from xml.etree import ElementTree

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "visualization"))

from build_scene import build_scene
from colors import parse_expression, recover_components
from quipu_renderer import Quipu
from quipu_renderer.catalog import catalog_groups
from quipu_renderer.geometry import color_bands
from quipu_renderer.preview import render_preview, render_preview_model
from serve_3d import list_catalog


class CatalogViewerTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.scene = build_scene("QU0442", "KH0457")

    def test_switcher_comes_from_sqlite(self):
        catalog = list_catalog()
        by_href = {row["href"]: row for row in catalog}
        self.assertEqual(len(by_href), len(catalog))
        self.assertEqual(by_href["QU0442_KH0457_3d.html"]["cord_count"], len(self.scene["cords"]))
        self.assertIn("QU0004_KH0005_3d.html", by_href)

    def test_compact_color_preserves_uncertainty_when_operator_is_absent(self):
        palette = {"MB": {"hex": "#673923", "description": "brown"},
                   "W": {"hex": "#f4f4f4", "description": "white"}}
        row = {f"COLOR_CD_{i}": None for i in range(1, 6)} | {f"OPERATOR_{i}": None for i in range(1, 5)}
        row.update(COLOR_CD_1="MB", COLOR_CD_2="W")
        interval = parse_expression("MBW", palette)["intervals"][0]
        recover_components(interval, row, palette)
        self.assertEqual(interval["mode"], "components_only")
        self.assertEqual(interval["component_expression"], "MB + W")
        row["OPERATOR_1"] = ":"
        interval = parse_expression("MBW", palette)["intervals"][0]
        recover_components(interval, row, palette)
        self.assertEqual(interval["text"], "MBW")
        self.assertEqual(interval["component_expression"], "MB:W")

    def test_hosted_viewer_leaves_the_model_in_a_separate_asset(self):
        html = Quipu(self.scene).html(model_url="QU0442_KH0457.glb")
        self.assertIn('"model_url": "QU0442_KH0457.glb"', html)
        self.assertNotIn('"glb":', html)

    def test_catalog_membership_and_fragmented_source_group(self):
        groups = catalog_groups(self.scene)
        self.assertEqual([g["size"] for g in groups], [2, 46, 13, 4])
        self.assertEqual(groups[0]["total"], 930)
        self.assertIsNone(groups[2]["total"])
        self.assertEqual(len(catalog_groups(build_scene("QU0004", "KH0005"))), 7)
        fragmented = catalog_groups(build_scene("QU0002", "KH0003"))
        self.assertEqual([g["source_group_id"] for g in fragmented], [1019841, 1019842])

    def test_uncertain_color_changes_have_no_position_in_3d(self):
        by_order = {c["order"]: c for c in self.scene["cords"]}
        recorded = by_order[58]
        bands = color_bands(recorded["color"], recorded["length_cm"], recorded_only=True)
        self.assertEqual([b[:2] for b in bands], [(0, 9.5), (9.5, 17.5), (17.5, 19.5), (19.5, 20.5), (20.5, 39.5)])
        self.assertEqual(bands[3][2], "barber_pole")
        unlocated = by_order[33]
        self.assertEqual([(b[2], b[4]) for b in color_bands(unlocated["color"], unlocated["length_cm"], recorded_only=True)],
                         [("unlocated", None)])

    def test_match_preview_animates_only_the_selected_group(self):
        svg = ElementTree.fromstring(render_preview(self.scene, 1017656))
        group = catalog_groups(self.scene)[0]
        cords = [elem for elem in svg.findall("{*}g") if elem.attrib.get("class", "").startswith("preview-cord")]
        self.assertEqual(len(cords), len(group["member_ids"]))
        self.assertIn("prefers-reduced-motion", svg.find("{*}style").text)
        self.assertTrue(svg.findall("{*}g/{*}ellipse"))

    def test_match_glb_keeps_the_original_cord_and_knot_records(self):
        data = render_preview_model(self.scene, 1017656)
        size = struct.unpack_from("<I", data, 12)[0]
        model = json.loads(data[20:20 + size])
        cords = [node["extras"] for node in model["nodes"] if "cord_id" in node["extras"]]
        self.assertEqual([c["cord_id"] for c in cords], catalog_groups(self.scene)[0]["member_ids"])
        self.assertEqual(cords[1]["color"], "AB:GG:W")
        self.assertEqual(cords[1]["attachment"]["side"], "R")
        self.assertGreater(cords[1]["display_start"][2], 0)
        self.assertTrue(any(k["display"] for k in cords[1]["knots"]))


if __name__ == "__main__":
    unittest.main()
