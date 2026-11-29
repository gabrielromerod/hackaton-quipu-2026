"""Present the existing Huánuco comparison reports without recalculating scores."""

import hashlib
import json
from math import sqrt
from pathlib import Path

from .catalog import page_name
from .gltf import to_glb
from .web_assets import three_scripts


def reference_model(directory, group_number, parse_expression, palette):
    search = json.loads((directory / "visual-search.json").read_bytes())
    source = search["records"][search["reference_record"]]
    membership = {cid: g["number"] for g in source["groups"] for cid in g["cord_ids"]}
    # The corpus lookup maps pale blue to near-gray. This display swatch is
    # specific to the modern reference and approximates the slide's blue fibre.
    palette = {**palette, "BL": {**palette["BL"], "hex": "#6288ae"}}
    cords = []
    for raw in source["cords"]:
        parent = raw.get("parent_cord_id")
        group = membership.get(raw["cord_id"], membership.get(parent))
        if group_number is not None and group != group_number:
            continue
        length = 22 if parent else 48
        value = raw["total_value"]
        knots = []
        if value is not None:
            for place, digit in enumerate(reversed(str(value))):
                digit = int(digit)
                if not digit:
                    continue
                if place == 0:
                    knots.append({"type": "E" if digit == 1 else "L", "turns": digit, "value_type": digit,
                                  "position_cm": length * 0.82, "position_source": "schematic"})
                else:
                    knots.extend({"type": "S", "turns": None, "value_type": 10 ** place,
                                  "position_cm": length * (0.82 - 0.17 * place) + i * 0.4,
                                  "position_source": "schematic"} for i in range(digit))
        cords.append({"cord_id": raw["cord_id"], "parent_cord_id": parent, "level": raw["okr_level"],
                      "order": raw["recorded_order"], "classification": None, "direction": "down",
                      "group_id": group, "value": value, "value_status": raw["value_status"],
                      "color": parse_expression(raw["color_pattern"], palette) | {"status": raw["color_status"]},
                      "attachment": {"position_cm": 10 if parent else 0, "position_source": "schematic", "side": None},
                      "length_cm": length, "length_source": "schematic", "twist": None, "sum_check": None, "knots": knots})
    scene = {"record": {"quipu_id": "QU1001", "okr_id": None}, "schema_version": "quipu-scene/0.2",
             "corpus_revision": search["parameters"]["revision"], "generated_by": "Huánuco comparison",
             "provenance_counts": {}, "primary_cord": {"length_cm": 40, "length_source": "schematic"}, "cords": cords}
    return to_glb(scene)


def huanuco_data(directory, pages):
    """The comparison payload: for each reference group, every catalog group of the same size ranked by distance."""
    raw = (directory / "visual-search.json").read_bytes()
    search = json.loads(raw)
    report = json.loads((directory / "group-patterns.json").read_bytes())
    if report["input_sha256"] != hashlib.sha256(raw).hexdigest():
        raise ValueError("The visual search and group-pattern reports have different inputs")
    records = search["records"]
    reference = records[search["reference_record"]]
    valid_multi = {key for key, entry in report["groups"].items() if entry.get("proportions")}
    by_size = {}
    for key, record in records.items():
        page = page_name(record["quipu_id"], record["okr_id"])
        if page not in pages:
            continue
        by_id = {c["cord_id"]: c["total_value"] for c in record["cords"]}
        for group in record["groups"]:
            gid = group.get("source_group_id")
            size = len(group["cord_ids"])
            if not gid or not size or group.get("issues"):
                continue
            if size > 1 and f'{key}:G{group["number"]}' not in valid_multi:
                continue
            values = [by_id[cid] for cid in group["cord_ids"]]
            if any(v is None or v <= 0 for v in values):
                continue
            by_size.setdefault(size, []).append({
                "name": f'{record["okr_id"]} · G{group["number"]}',
                "values": values,
                "model": f"{page.removesuffix('_3d.html')}_G{gid}.glb?view=mesh-v3",
                "href": f"{page}#group-{gid}",
            })
    reference_values = {c["cord_id"]: c["total_value"] for c in reference["cords"]}
    compare = {}
    for group in reference["groups"]:
        values = [reference_values[cid] for cid in group["cord_ids"]]
        total = sum(values)
        candidates = []
        for candidate in by_size.get(len(values), []):
            other = candidate["values"]
            other_total = sum(other)
            if len(values) == 1:
                distance = abs(total - other_total)
            else:
                distance = sqrt(sum((a * other_total - b * total) ** 2 for a, b in zip(values, other))) / (total * other_total)
            candidates.append({**candidate, "distance": distance})
        compare[f'G{group["number"]}'] = {
            "values": values, "single": len(values) == 1,
            "matches": sorted(candidates, key=lambda row: (row["distance"], row["name"])),
        }

    return compare


def render_huanuco(directory, pages):
    compare = huanuco_data(directory, pages)
    web = Path(__file__).parent / "web"
    stage = (web / "huanuco-stage.html").read_text(encoding="utf-8")
    styles = (web / "huanuco-stage.css").read_text(encoding="utf-8")
    script = (web / "huanuco-stage.js").read_text(encoding="utf-8")
    payload = json.dumps(compare, ensure_ascii=False).replace("<", "\\u003c")
    return f"""<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Huánuco</title><style>{styles}</style>
<main>{stage}</main>
{three_scripts(controls=False)}
<script>const HUANUCO = {payload};</script><script>{script}</script></html>""".encode("utf-8")
