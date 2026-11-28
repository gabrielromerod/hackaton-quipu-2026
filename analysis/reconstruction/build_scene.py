"""Build a reconstruction scene (JSON) for one quipu record.

The scene is the analysis-to-visualization boundary documented in
``docs/data-contract.md`` (``quipu-scene`` schema). It joins Medium's curated
cords with Large's source measurements and labels every geometric quantity
with its provenance:

* ``recorded``  - copied from a source measurement;
* ``interpolated_in_group`` - placed between a group's recorded start and end;
* ``group_start`` - a subsidiary placed at its group's recorded start;
* ``imputed_group_median`` / ``imputed_record_median`` / ``imputed_global_median``
  - missing cord length replaced by a leave-one-out-validated median
  (see ``experiments.py``, E3);
* ``ordinal_fallback`` / ``spread_in_cluster`` - drawing conventions used only
  when no measurement exists.

Values and colors are never imputed: an absent ``total_value`` stays ``null``.

Usage (from the repository root)::

    python3 analysis/reconstruction/build_scene.py QU0001 KH0002
    python3 analysis/reconstruction/build_scene.py QU0001 KH0002 --out path.json
"""

from __future__ import annotations

import argparse
import json
import statistics
import sys
from collections import Counter, defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from colors import load_palette, parse_expression  # noqa: E402
from corpus import CORPUS_REVISION, NAMESPACE_TABLES, PROCESSED_DIR, connect, positive, split_cord_id  # noqa: E402

SCHEMA_VERSION = "quipu-scene/0.1"
GLOBAL_MEDIAN_LENGTH_CM = 32.0  # median recorded cord length, experiments.py E3
FALLBACK_PITCH_CM = 0.5          # drawing convention when a group has no positions
KNOT_SPREAD_CM = 0.4             # drawing convention for knots sharing one cluster position
TOP_LEVELS_OR_CLASS = "T"


def resolve_record(con, quipu_id: str, okr_id: str) -> dict:
    row = con.execute("SELECT * FROM quipu WHERE quipu_id = ?", (quipu_id,)).fetchone()
    if row is None:
        raise SystemExit(f"Unknown quipu_id {quipu_id}")
    okr_ids = json.loads(row["okr_ids"] or "[]")
    if okr_id not in okr_ids:
        raise SystemExit(f"{okr_id} is not listed in {quipu_id}'s okr_ids {okr_ids}")
    return {"row": row, "record_index": okr_ids.index(okr_id) + 1}


def build_scene(quipu_id: str, okr_id: str) -> dict:
    con = connect("large")
    rec = resolve_record(con, quipu_id, okr_id)
    q, record_index = rec["row"], rec["record_index"]
    palette = load_palette(con)
    cords = con.execute(
        """SELECT * FROM cord WHERE quipu_id = ? AND record_index = ?
           ORDER BY okr_level, parent_cord_id, recorded_order, cord_id""",
        (quipu_id, record_index),
    ).fetchall()
    if not cords:
        raise SystemExit(f"No cords for {quipu_id}/{okr_id}")
    namespace = split_cord_id(cords[0]["cord_id"])[0]
    t = NAMESPACE_TABLES[namespace]

    src = {}
    ids = [split_cord_id(c["cord_id"])[1] for c in cords]
    marks = ",".join("?" * len(ids))
    for r in con.execute(f"SELECT * FROM {t['cord']} WHERE CORD_ID IN ({marks})", ids):
        src[r["CORD_ID"]] = r
    cluster_ids = sorted({r["CLUSTER_ID"] for r in src.values() if r["CLUSTER_ID"] is not None})
    clusters = {}
    if cluster_ids:
        for r in con.execute(
            f"SELECT * FROM {t['cord_cluster']} WHERE CLUSTER_ID IN ({','.join('?' * len(cluster_ids))})", cluster_ids
        ):
            clusters[r["CLUSTER_ID"]] = r

    knots_by_cord = defaultdict(list)
    for r in con.execute(
        f"""SELECT a.cord_id, k.TYPE_CODE, k.DIRECTION, k.NUM_TURNS, k.knot_value_type, k.KNOT_ORDINAL,
                   k.CLUSTER_ORDINAL, k.CLUSTER_ID, kc.START_POS, kc.ORDINAL AS KC_ORDINAL, kc.TOTAL_VALUE AS KC_VALUE
            FROM accepted_knot a JOIN {t['knot']} k ON k.KNOT_ID = a.okr_knot_id
            LEFT JOIN {t['knot_cluster']} kc ON kc.CLUSTER_ID = k.CLUSTER_ID
            WHERE a.quipu_id = ? AND a.cord_id LIKE ?""",
        (quipu_id, f"{namespace}:%"),
    ):
        knots_by_cord[r["cord_id"]].append(r)

    primary = con.execute(f"SELECT * FROM {t['primary']} WHERE quipu_id = ?", (quipu_id,)).fetchall()
    primary_length = positive(primary[0]["PCORD_LENGTH"]) if len(primary) == 1 else None

    # --- cord lengths (E3: group median beats record and global medians) -------------
    recorded_len = {c["cord_id"]: positive(src.get(split_cord_id(c["cord_id"])[1], {})["CORD_LENGTH"])
                    if split_cord_id(c["cord_id"])[1] in src else None for c in cords}
    by_group = defaultdict(list)
    for c in cords:
        if recorded_len[c["cord_id"]] is not None:
            by_group[c["okr_group_id"]].append(recorded_len[c["cord_id"]])
    record_lengths = [v for v in recorded_len.values() if v is not None]

    def length_for(c):
        v = recorded_len[c["cord_id"]]
        if v is not None:
            return v, "recorded"
        if by_group.get(c["okr_group_id"]):
            return statistics.median(by_group[c["okr_group_id"]]), "imputed_group_median"
        if record_lengths:
            return statistics.median(record_lengths), "imputed_record_median"
        return GLOBAL_MEDIAN_LENGTH_CM, "imputed_global_median"

    # --- groups of cords attached to the primary cord ------------------------------------
    top_level = [c for c in cords if c["okr_level"] == 1 or (c["okr_level"] < 0 and c["parent_cord_id"] is None)]
    groups = defaultdict(list)
    for c in sorted(top_level, key=lambda c: (c["recorded_order"] or 0, c["cord_id"])):
        groups[c["okr_group_id"]].append(c)

    def group_key(item):
        gid, members = item
        cl = clusters.get(gid)
        return (cl["ORDINAL"] if cl and cl["ORDINAL"] is not None else 10**9, members[0]["recorded_order"] or 0)

    scene_groups, position = [], {}
    cursor = 0.0
    for gid, members in sorted(groups.items(), key=group_key):
        cl = clusters.get(gid)
        start = positive(cl["START_POSITION"]) if cl else None
        end = positive(cl["END_POSITION"]) if cl else None
        spacing = float(cl["SPACING"]) if cl and cl["SPACING"] is not None else members[0]["group_spacing_cm"]
        if start is not None and end is not None and end >= start:
            source = "recorded"
        else:
            start = cursor + (FALLBACK_PITCH_CM if scene_groups else 0.0)
            end = start + FALLBACK_PITCH_CM * (len(members) - 1)
            source = "ordinal_fallback"
        n = len(members)
        for i, c in enumerate(members):
            if source == "recorded" and n > 1:
                position[c["cord_id"]] = (start + (end - start) * i / (n - 1), "interpolated_in_group")
            elif source == "recorded":
                position[c["cord_id"]] = (start, "recorded")
            else:
                position[c["cord_id"]] = (start + FALLBACK_PITCH_CM * i, "ordinal_fallback")
        cursor = end + (spacing if spacing else 0.0)
        scene_groups.append({
            "group_id": gid, "ordinal": cl["ORDINAL"] if cl else None, "cord_count": n,
            "first_order": members[0]["recorded_order"], "last_order": members[-1]["recorded_order"],
            "start_cm": round(start, 3), "end_cm": round(end, 3), "position_source": source,
            "spacing_after_cm": spacing,
        })

    # --- assemble cords ------------------------------------------------------------------
    value_of = {c["cord_id"]: c["total_value"] for c in cords}
    children = defaultdict(list)
    for c in cords:
        if c["parent_cord_id"]:
            children[c["parent_cord_id"]].append(c["cord_id"])

    out_cords, sources = [], Counter()
    for c in cords:
        s = src.get(split_cord_id(c["cord_id"])[1])
        length, length_src = length_for(c)
        if c["cord_id"] in position:
            pos, pos_src = position[c["cord_id"]]
        else:
            pos = positive(s["ATTACH_POS"]) if s else None
            pos_src = "recorded"
            if pos is None:
                cl = clusters.get(s["CLUSTER_ID"]) if s else None
                pos = positive(cl["START_POSITION"]) if cl else None
                pos_src = "group_start"
            if pos is None:
                pos, pos_src = 1.0 + FALLBACK_PITCH_CM * ((c["recorded_order"] or 1) - 1), "ordinal_fallback"
        knots = []
        per_cluster = Counter()
        for k in sorted(knots_by_cord.get(c["cord_id"], []),
                        key=lambda k: (k["KC_ORDINAL"] or 0, k["CLUSTER_ORDINAL"] or 0, k["KNOT_ORDINAL"] or 0)):
            base = positive(k["START_POS"])
            idx = per_cluster[k["CLUSTER_ID"]]
            per_cluster[k["CLUSTER_ID"]] += 1
            if base is None:
                kpos, ksrc = None, "missing"
            elif idx == 0:
                kpos, ksrc = base, "recorded"
            else:
                kpos, ksrc = base + KNOT_SPREAD_CM * idx, "spread_in_cluster"
            sources[f"knot_position:{ksrc}"] += 1
            knots.append({
                "type": (k["TYPE_CODE"] or "").strip().strip("'") or None,
                "direction": k["DIRECTION"] if k["DIRECTION"] in ("S", "Z") else None,
                "turns": int(k["NUM_TURNS"]) if k["NUM_TURNS"] else None,
                "value_type": k["knot_value_type"],
                "cluster_id": k["CLUSTER_ID"],
                "position_cm": round(kpos, 3) if kpos is not None else None,
                "position_source": ksrc,
            })
        kids = children.get(c["cord_id"], [])
        kid_values = [value_of[k] for k in kids]
        if kids and c["total_value"] is not None and None not in kid_values:
            sum_check = {"children_sum": sum(kid_values), "equals_value": sum(kid_values) == c["total_value"]}
        elif kids:
            sum_check = {"children_sum": None, "equals_value": None}
        else:
            sum_check = None
        upward = (c["okr_classification"] or "") == TOP_LEVELS_OR_CLASS or c["okr_level"] < 0
        sources[f"length:{length_src}"] += 1
        sources[f"attachment:{pos_src}"] += 1
        out_cords.append({
            "cord_id": c["cord_id"],
            "parent_cord_id": c["parent_cord_id"],
            "level": c["okr_level"],
            "order": c["recorded_order"],
            "classification": c["okr_classification"] or None,
            "direction": "up" if upward else "down",
            "group_id": c["okr_group_id"],
            "value": c["total_value"],
            "value_status": c["value_status"],
            "color": parse_expression(c["color_pattern"], palette) | {"status": c["color_status"]},
            "attachment": {
                "side": (s["ATTACHMENT_TYPE"] or "").strip() or None if s else None,
                "position_cm": round(pos, 3),
                "position_source": pos_src,
            },
            "length_cm": round(length, 3),
            "length_source": length_src,
            "twist": (s["TWIST"] or "").strip() if s and (s["TWIST"] or "").strip() in ("S", "Z") else None,
            "knots": knots,
            "sum_check": sum_check,
        })

    max_pos = max((g["end_cm"] for g in scene_groups), default=0.0)
    return {
        "schema_version": SCHEMA_VERSION,
        "corpus_revision": CORPUS_REVISION,
        "generated_by": f"python3 analysis/reconstruction/build_scene.py {quipu_id} {okr_id}",
        "record": {
            "quipu_id": quipu_id, "okr_id": okr_id, "record_index": record_index,
            "alias": q["alias"], "museum": q["museum"], "provenance": q["provenance"],
            "image_url": q["image_url"], "source_namespace": namespace,
        },
        "primary_cord": {
            "length_cm": primary_length if primary_length else round(max_pos + 2.0, 3),
            "length_source": "recorded" if primary_length else "extent_of_groups",
        },
        "groups": scene_groups,
        "cords": out_cords,
        "provenance_counts": dict(sorted(sources.items())),
        "conventions": {
            "fallback_pitch_cm": FALLBACK_PITCH_CM, "knot_spread_cm": KNOT_SPREAD_CM,
            "global_median_length_cm": GLOBAL_MEDIAN_LENGTH_CM,
            "zero_measurements": "ATTACH_POS, CORD_LENGTH, positions <= 0 are treated as not recorded",
        },
    }


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("quipu_id")
    ap.add_argument("okr_id")
    ap.add_argument("--out", type=Path)
    args = ap.parse_args(argv)
    scene = build_scene(args.quipu_id, args.okr_id)
    out = args.out or PROCESSED_DIR / "scenes" / f"{args.quipu_id}_{args.okr_id}.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(scene, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"{out}  cords={len(scene['cords'])}  {scene['provenance_counts']}")


if __name__ == "__main__":
    main()
