"""End-to-end fidelity tests: SQLite source -> scene -> glTF model.

Every expectation is read from the source tables with its own SQL, not through the
scene builder, so a mistake in the builder cannot hide itself. Records were chosen to
cover what the 2026-11-28 pipeline audit fixed:

* QU0001/KH0002 - the organizers' example; top cords;
* QU0130/KH0133 - colour changes along cords with recorded ranges, broken cords;
* QU0326/KH0340 - long knots above the units place (value = turns x 10^p), ranges;
* QU0517/KH0532 - long knots whose turns are not recorded (the value gives them);
* QU0389/KH0405 - several top cords.

Run from the repository root:
    python3 -m unittest discover -s analysis/reconstruction -p 'test_*.py'
"""

from __future__ import annotations

import json
import struct
import sys
import unittest
from collections import Counter, defaultdict
from contextlib import closing
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parents[1] / "visualization"))

from build_scene import RecordNotFound, build_scene  # noqa: E402
from corpus import connect  # noqa: E402
from quipu_renderer import Quipu  # noqa: E402
from quipu_renderer.geometry import color_bands  # noqa: E402
from quipu_renderer.knots import knot_place, knot_turns  # noqa: E402
from quipu_renderer.quipu import validate_scene  # noqa: E402

RECORDS = [("QU0001", "KH0002"), ("QU0130", "KH0133"), ("QU0326", "KH0340"), ("QU0517", "KH0532"),
           ("QU0389", "KH0405")]
TABLES = {"okr": ("okr_cord", "okr_knot", "okr_ascher_cord_color"),
          "as1_as9": ("as1_as9_cord", "as1_as9_knot", "as1_as9_ascher_cord_color")}


def source_facts(quipu_id: str, okr_id: str) -> dict:
    """What the source says about one record, read directly from SQLite."""
    with closing(connect("large")) as con:
        okr_ids = json.loads(con.execute("SELECT okr_ids FROM quipu WHERE quipu_id = ?", (quipu_id,)).fetchone()[0])
        index = okr_ids.index(okr_id) + 1
        cords = {r["cord_id"]: dict(r) for r in con.execute(
            "SELECT * FROM cord WHERE quipu_id = ? AND record_index = ?", (quipu_id, index))}
        ns = next(iter(cords)).split(":")[0]
        cord_t, knot_t, color_t = TABLES[ns]
        knots = defaultdict(list)
        for r in con.execute(
                f"SELECT a.cord_id, k.knot_value_type, k.TYPE_CODE FROM accepted_knot a "
                f"JOIN {knot_t} k ON k.KNOT_ID = a.okr_knot_id WHERE a.quipu_id = ?", (quipu_id,)):
            if r["cord_id"] in cords:
                knots[r["cord_id"]].append(dict(r))
        src = {}
        for cid in cords:
            row = con.execute(f"SELECT TERMINATION FROM {cord_t} WHERE CORD_ID = ?", (int(cid.split(":")[2]),)).fetchone()
            src[cid] = row["TERMINATION"] if row else None
        ranges = defaultdict(list)
        primary = []
        for r in con.execute(f"SELECT CORD_ID, PCORD_FLAG, FULL_COLOR, RANGE_BEG, RANGE_END FROM {color_t} "
                             f"WHERE quipu_id = ? ORDER BY CORD_ID, COLOR_RANGE", (quipu_id,)):
            (primary if r["PCORD_FLAG"] else ranges[f"{ns}:cord:{r['CORD_ID']}"]).append(dict(r))
    return {"cords": cords, "knots": knots, "termination": src, "ranges": ranges, "primary": primary}


def parse_glb(data: bytes) -> tuple[dict, bytes]:
    """The JSON chunk and binary chunk of a ``.glb`` file."""
    magic, _, _ = struct.unpack_from("<III", data, 0)
    assert magic == 0x46546C67
    js_len, _ = struct.unpack_from("<II", data, 12)
    gltf = json.loads(data[20:20 + js_len])
    bin_len, _ = struct.unpack_from("<II", data, 20 + js_len)
    return gltf, data[28 + js_len:28 + js_len + bin_len]


class SceneMatchesSource(unittest.TestCase):
    """The scene keeps every cord, link, value, knot, colour range and end recorded in the source."""

    @classmethod
    def setUpClass(cls):
        cls.cases = [(rec, build_scene(*rec), source_facts(*rec)) for rec in RECORDS]

    def test_cords_parents_and_levels(self):
        for rec, scene, src in self.cases:
            with self.subTest(rec=rec):
                got = {c["cord_id"]: (c["parent_cord_id"], c["level"], c["order"]) for c in scene["cords"]}
                want = {cid: (r["parent_cord_id"], r["okr_level"], r["recorded_order"]) for cid, r in src["cords"].items()}
                self.assertEqual(got, want)

    def test_values_are_the_sum_of_accepted_knots_and_never_imputed(self):
        for rec, scene, src in self.cases:
            for c in scene["cords"]:
                with self.subTest(rec=rec, cord=c["cord_id"]):
                    self.assertEqual(c["value"], src["cords"][c["cord_id"]]["total_value"])
                    if c["value"] is not None:
                        self.assertEqual(c["value"], sum(k["knot_value_type"] for k in src["knots"][c["cord_id"]]))
                    self.assertEqual(Counter(k["value_type"] for k in c["knots"]),
                                     Counter(k["knot_value_type"] for k in src["knots"][c["cord_id"]]))

    def test_color_ranges_and_primary_color(self):
        for rec, scene, src in self.cases:
            for c in scene["cords"]:
                rows = src["ranges"].get(c["cord_id"], [])
                ivs = c["color"]["intervals"]
                if len(ivs) > 1 and len(rows) == len(ivs):
                    with self.subTest(rec=rec, cord=c["cord_id"]):
                        for iv, row in zip(ivs, rows):
                            if row["RANGE_END"] and row["RANGE_END"] > (row["RANGE_BEG"] or 0):
                                self.assertEqual(iv["range_cm"], [round(row["RANGE_BEG"] or 0, 3), round(row["RANGE_END"], 3)])
            if src["primary"]:
                self.assertEqual(scene["primary_cord"]["color"]["expression"],
                                 " | ".join(r["FULL_COLOR"] for r in src["primary"] if r["FULL_COLOR"]))
        ranged = sum(bool(iv["range_cm"]) for _, s, _ in self.cases for c in s["cords"]
                     for iv in c["color"]["intervals"] if len(c["color"]["intervals"]) > 1)
        self.assertGreater(ranged, 0, "the chosen records must exercise colour ranges")

    def test_termination_and_minimum_length(self):
        for rec, scene, src in self.cases:
            for c in scene["cords"]:
                code = (src["termination"][c["cord_id"]] or "").strip().strip("'") or None
                with self.subTest(rec=rec, cord=c["cord_id"]):
                    self.assertEqual((c["termination"] or {}).get("code"), code)
                    if code in ("B", "C"):
                        self.assertTrue(c["termination"]["length_is_minimum"])
        broken = sum(bool(c["termination"] and c["termination"]["code"] == "B") for _, s, _ in self.cases for c in s["cords"])
        self.assertGreater(broken, 0)

    def test_top_cords_and_their_subsidiaries_point_up(self):
        for rec, scene, _ in self.cases:
            by_id = {c["cord_id"]: c for c in scene["cords"]}
            for c in scene["cords"]:
                top = (c["classification"] == "T" or c["level"] < 0)
                parent = by_id.get(c["parent_cord_id"])
                if top or (parent and parent["direction"] == "up"):
                    self.assertEqual(c["direction"], "up", (rec, c["cord_id"]))
        # KH0002 7.1 hangs from top cord 7; the 0.1 builder drew it down, through its parent.
        kh0002 = next(s for rec, s, _ in self.cases if rec == ("QU0001", "KH0002"))
        self.assertEqual(next(c for c in kh0002["cords"] if c["cord_id"] == "as1_as9:cord:3059033")["direction"], "up")

    def test_unknown_record_raises(self):
        with self.assertRaises(RecordNotFound):
            build_scene("QU0001", "KH9999")


class KnotReading(unittest.TestCase):
    def test_place_and_turns(self):
        cases = [
            ({"type": "S", "value_type": 100, "turns": None}, 2, (None, None)),
            ({"type": "S", "value_type": 1, "turns": None}, 0, (None, None)),
            ({"type": "L", "value_type": 4, "turns": 4}, 0, (4, "recorded")),
            ({"type": "L", "value_type": 4, "turns": None}, 0, (4, "from_value")),  # turns not recorded
            ({"type": "L", "value_type": 30, "turns": 3}, 1, (3, "recorded")),  # long knot in the tens place
            ({"type": "L", "value_type": 10, "turns": None}, 1, (None, "unknown")),
            ({"type": "E", "value_type": 1, "turns": None}, 0, (None, None)),
            ({"type": "E", "value_type": 10, "turns": None}, 1, (None, None)),  # anomalous, kept as recorded
            ({"type": "SP", "value_type": 2, "turns": None}, 0, (2, "from_value")),
            ({"type": "S", "value_type": 7, "turns": None}, None, (None, None)),
            ({"type": None, "value_type": 10, "turns": None}, None, (None, None)),
        ]
        for k, place, turns in cases:
            with self.subTest(k=k):
                self.assertEqual(knot_place(k), place)
                self.assertEqual(knot_turns(k), turns)

    def test_corpus_long_knots_without_turns_are_drawn_from_their_value(self):
        scene = build_scene("QU0517", "KH0532")
        longs = [k for c in scene["cords"] for k in c["knots"] if k["type"] == "L" and not k["turns"]]
        self.assertTrue(longs)
        for k in longs:
            self.assertEqual(knot_turns(k), (k["value_type"], "from_value"))


class ColorBands(unittest.TestCase):
    PAL = {"components": [{"code": "W", "hex": "#ffffff"}], "mode": "solid"}

    def iv(self, text, rng):
        return {**self.PAL, "text": text, "range_cm": rng}

    def test_recorded_ranges_are_kept_and_cover_the_cord(self):
        color = {"intervals": [self.iv("W", [0, 4]), self.iv("MB", [4, 9])]}
        bands = color_bands(color, 12.0)
        self.assertEqual([(b[0], b[1], b[4]) for b in bands], [(0.0, 4, "recorded"), (4, 12.0, "recorded")])

    def test_missing_or_overlapping_ranges_split_evenly(self):
        for rngs in ([None, None], [[0, 6], [4, 9]]):
            color = {"intervals": [self.iv("W", rngs[0]), self.iv("MB", rngs[1])]}
            bands = color_bands(color, 10.0)
            self.assertEqual([(b[0], b[1], b[4]) for b in bands], [(0.0, 5.0, "even_split"), (5.0, 10.0, "even_split")])

    def test_gap_between_ranges_keeps_the_earlier_color(self):
        color = {"intervals": [self.iv("W", [0, 3]), self.iv("MB", [5, 9])]}
        self.assertEqual([(b[0], b[1]) for b in color_bands(color, 9.0)], [(0.0, 5), (5, 9.0)])

    def test_absent_color(self):
        self.assertEqual(color_bands({"intervals": []}, 5.0)[0][2], "absent")


class ModelMatchesScene(unittest.TestCase):
    """The .glb keeps the scene's cords and knots and the index ranges the viewer animates are valid."""

    @classmethod
    def setUpClass(cls):
        cls.models = []
        for rec in RECORDS[:3]:
            scene = build_scene(*rec)
            for layout in Quipu.LAYOUTS_3D:
                cls.models.append((rec, layout, scene, *parse_glb(Quipu(scene, quality="low").glb(layout))))

    def test_one_node_per_cord_with_its_record(self):
        for rec, layout, scene, gltf, _ in self.models:
            nodes = {n["extras"]["cord_id"]: n for n in gltf["nodes"] if "cord_id" in n.get("extras", {})}
            self.assertEqual(set(nodes), {c["cord_id"] for c in scene["cords"]}, (rec, layout))
            for c in scene["cords"]:
                e = nodes[c["cord_id"]]["extras"]
                self.assertEqual((e["value"], e["level"], e["parent_cord_id"]), (c["value"], c["level"], c["parent_cord_id"]))
                self.assertEqual([k["knot_id"] for k in e["knots"]], [k["knot_id"] for k in c["knots"]])

    def test_draw_ranges_cover_each_primitive_exactly(self):
        for rec, layout, scene, gltf, _ in self.models:
            mats = [m["name"] for m in gltf["materials"]]
            for node in gltf["nodes"]:
                e = node.get("extras", {})
                if "cord_id" not in e:
                    continue
                prims = {mats[p["material"]]: gltf["accessors"][p["indices"]]["count"]
                         for p in gltf["meshes"][node["mesh"]]["primitives"]}
                cord_count = next(v for k, v in prims.items() if k.startswith("cord_"))
                with self.subTest(rec=rec, layout=layout, cord=e["cord_id"]):
                    self.assertEqual(e["draw"]["loops"] + e["draw"]["tube"], cord_count)
                    self.assertEqual(e["draw"]["loops"] % 3 + e["draw"]["tube"] % 3, 0)
                    for part, mat in (("recorded", "knot_recorded_position"), ("inferred", "knot_inferred_position")):
                        spans = sorted((k["display"]["first"], k["display"]["count"]) for k in e["knots"]
                                       if k["display"] and k["display"]["part"] == part)
                        cursor = 0
                        for first, count in spans:  # contiguous, in order, no overlap
                            self.assertEqual(first, cursor)
                            self.assertGreater(count, 0)
                            cursor = first + count
                        self.assertEqual(cursor, prims.get(mat, 0))
                    drawn = sum(k["position_cm"] is not None for k in e["knots"])
                    self.assertEqual(sum(k["display"] is not None for k in e["knots"]), drawn)

    def test_recorded_color_bands_reach_the_vertices(self):
        """Each recorded colour band of a cord appears in that cord's vertex colours."""
        checked = 0
        for rec, layout, scene, gltf, blob in self.models:
            mats = [m["name"] for m in gltf["materials"]]
            for node in gltf["nodes"]:
                e = node.get("extras", {})
                if len(e.get("color_bands", [])) < 2 or any(b["mode"] != "solid" for b in e["color_bands"]):
                    continue
                prim = next(p for p in gltf["meshes"][node["mesh"]]["primitives"] if mats[p["material"]].startswith("cord_"))
                acc = gltf["accessors"][prim["attributes"]["COLOR_0"]]
                view = gltf["bufferViews"][acc["bufferView"]]
                vals = struct.unpack_from(f"<{acc['count'] * 3}f", blob, view.get("byteOffset", 0))
                colors = {tuple(round(v, 4) for v in vals[i:i + 3]) for i in range(0, len(vals), 3)}
                for b in e["color_bands"]:
                    rgb = tuple(int(b["hex"][0][i:i + 2], 16) / 255 for i in (1, 3, 5))
                    lin = tuple(round(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4, 4) for c in rgb)
                    self.assertIn(lin, colors, (rec, layout, e["cord_id"], b))
                    checked += 1
        self.assertGreater(checked, 0)


class SceneValidation(unittest.TestCase):
    def test_rejects_broken_scenes_with_a_reason(self):
        good = build_scene("QU0001", "KH0002")
        bad_cases = {
            "schema_version": {**good, "schema_version": "quipu-scene/9"},
            "no cords": {**good, "cords": []},
            "lacks": {**good, "cords": [{k: v for k, v in good["cords"][0].items() if k != "knots"}]},
            "twice": {**good, "cords": [good["cords"][0], good["cords"][0]]},
            "positive length": {**good, "cords": [{**good["cords"][0], "length_cm": 0}]},
        }
        for reason, scene in bad_cases.items():
            with self.subTest(reason=reason):
                with self.assertRaisesRegex(ValueError, reason):
                    validate_scene(scene)
        validate_scene(good)

    def test_older_scenes_still_draw(self):
        scene = build_scene("QU0001", "KH0002")
        scene["schema_version"] = "quipu-scene/0.1"
        del scene["primary_cord"]["color"], scene["primary_cord"]["twist"]
        for c in scene["cords"]:
            del c["termination"]
            for iv in c["color"]["intervals"]:
                del iv["range_cm"]
        q = Quipu(scene, quality="low")
        self.assertTrue(q.glb().startswith(b"glTF"))
        self.assertIn("<svg", q.svg("illustrated"))


if __name__ == "__main__":
    unittest.main()
