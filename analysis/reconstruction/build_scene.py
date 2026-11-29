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
Source observations that do not change the layout are carried through so the
viewer can show them: the color range of each interval along a cord, the
primary cord's color and ply, how each cord ends (for example broken), and
each knot's source ID, value contribution, recorded turns and axis.

Usage (from the repository root)::

    python3 analysis/reconstruction/build_scene.py QU0001 KH0002
    python3 analysis/reconstruction/build_scene.py QU0001 KH0002 --out path.json
"""

from __future__ import annotations

import argparse
import json
import sqlite3
import statistics
import sys
from collections import Counter, defaultdict
from contextlib import closing
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from colors import load_palette, parse_expression, recover_components  # noqa: E402
from corpus import CORPUS_REVISION, NAMESPACE_TABLES, PROCESSED_DIR, connect, positive, split_cord_id  # noqa: E402

SCHEMA_VERSION = "quipu-scene/0.2"
GLOBAL_MEDIAN_LENGTH_CM = 32.0  # median recorded cord length, experiments.py E3
FALLBACK_PITCH_CM = 0.5          # drawing convention when a group has no positions
KNOT_SPREAD_CM = 0.4             # drawing convention for knots sharing one cluster position
TOP_LEVELS_OR_CLASS = "T"
# Terminations after which the recorded length is shorter than the cord once was.
SHORTENED_ENDS = {"B", "C"}
COLOR_TABLES = {"okr": "okr_ascher_cord_color", "as1_as9": "as1_as9_ascher_cord_color"}


class RecordNotFound(LookupError):
    """The requested QU/KH record does not exist or has no cords."""


def _code(value) -> str | None:
    """A source code with blanks and the literal ``''`` placeholder treated as absent."""
    text = (value or "").strip().strip("'").strip() if isinstance(value, str) else value
    return text or None


def _lookup(con: sqlite3.Connection, table: str) -> dict[str, str]:
    """Code-to-label dictionary from an ``okr_*_dc`` table (first two columns)."""
    return {_code(r[0]): (r[1] or "").strip() for r in con.execute(f"SELECT * FROM {table}") if _code(r[0])}


def resolve_record(con: sqlite3.Connection, quipu_id: str, okr_id: str) -> tuple[sqlite3.Row, int]:
    """Return the ``quipu`` row and the 1-based ``record_index`` of ``okr_id`` within it."""
    row = con.execute("SELECT * FROM quipu WHERE quipu_id = ?", (quipu_id,)).fetchone()
    if row is None:
        raise RecordNotFound(f"Unknown quipu_id {quipu_id}")
    okr_ids = json.loads(row["okr_ids"] or "[]")
    if okr_id not in okr_ids:
        raise RecordNotFound(f"{okr_id} is not listed in {quipu_id}'s okr_ids {okr_ids}")
    return row, okr_ids.index(okr_id) + 1


def _color_ranges(con: sqlite3.Connection, table: str, quipu_id: str, source_id: int | None) -> tuple[dict, list]:
    """Recorded color intervals by source cord ID, and the primary cord's intervals.

    Each entry carries the original expression, range and explicit component row.
    """
    by_cord, primary = defaultdict(list), []
    for r in con.execute(
        f"""SELECT KHIPU_ID, CORD_ID, PCORD_FLAG, FULL_COLOR, RANGE_BEG, RANGE_END,
                   COLOR_CD_1, COLOR_CD_2, COLOR_CD_3, COLOR_CD_4, COLOR_CD_5,
                   OPERATOR_1, OPERATOR_2, OPERATOR_3, OPERATOR_4 FROM {table}
            WHERE quipu_id = ? ORDER BY CORD_ID, COLOR_RANGE, RANGE_BEG""", (quipu_id,)
    ):
        entry = (r["FULL_COLOR"], r["RANGE_BEG"], r["RANGE_END"], r)
        if not r["PCORD_FLAG"]:
            by_cord[r["CORD_ID"]].append(entry)
        elif r["KHIPU_ID"] == source_id and source_id is not None:
            primary.append(entry)
    return by_cord, primary


def _with_ranges(color: dict, ranges: list, palette: dict) -> dict:
    """Attach each interval's recorded range along the cord (cm) when the source rows match.

    The source rows match when they have the same number of intervals and the same
    expressions (ignoring spaces). A range is kept only when its end lies beyond its start.
    """
    intervals = color["intervals"]
    same = len(ranges) == len(intervals) and all(
        (full or "").replace(" ", "") == iv["text"].replace(" ", "") for (full, _, _, _), iv in zip(ranges, intervals))
    for i, iv in enumerate(intervals):
        beg, end = (ranges[i][1], ranges[i][2]) if same else (None, None)
        valid = end is not None and float(end) > float(beg or 0)
        iv["range_cm"] = [round(float(beg or 0), 3), round(float(end), 3)] if valid else None
        if same:
            recover_components(iv, ranges[i][3], palette)
        elif any(c["hex"] is None for c in iv["components"]):
            matches = [row for full, _, _, row in ranges if (full or "").replace(" ", "") == iv["text"].replace(" ", "")]
            signatures = {tuple((row[f"COLOR_CD_{n}"] or "").strip() for n in range(1, 6)) +
                          tuple((row[f"OPERATOR_{n}"] or "").strip() for n in range(1, 5)) for row in matches}
            if len(signatures) == 1:
                recover_components(iv, matches[0], palette)
    color["resolved"] = bool(intervals) and all(iv["components"] and all(c["hex"] is not None for c in iv["components"])
                                                  for iv in intervals)
    return color


def build_scene(quipu_id: str, okr_id: str) -> dict:
    """Return the ``quipu-scene/0.2`` dict for one QU/KH record of the Large edition."""
    with closing(connect("large")) as con:
        return _build(con, quipu_id, okr_id)


def _build(con: sqlite3.Connection, quipu_id: str, okr_id: str) -> dict:
    q, record_index = resolve_record(con, quipu_id, okr_id)
    palette = load_palette(con)
    knot_types = _lookup(con, "okr_knot_type_dc")
    terminations = _lookup(con, "okr_termination_dc")
    cords = con.execute(
        """SELECT * FROM cord WHERE quipu_id = ? AND record_index = ?
           ORDER BY okr_level, parent_cord_id, recorded_order, cord_id""",
        (quipu_id, record_index),
    ).fetchall()
    if not cords:
        raise RecordNotFound(f"No cords for {quipu_id}/{okr_id}")
    namespace = split_cord_id(cords[0]["cord_id"])[0]
    t = NAMESPACE_TABLES[namespace]
    source_id = {c["cord_id"]: split_cord_id(c["cord_id"])[1] for c in cords}

    marks = ",".join("?" * len(cords))
    src = {r["CORD_ID"]: r for r in con.execute(
        f"SELECT * FROM {t['cord']} WHERE CORD_ID IN ({marks})", list(source_id.values()))}
    cluster_ids = sorted({r["CLUSTER_ID"] for r in src.values() if r["CLUSTER_ID"] is not None})
    clusters = {}
    if cluster_ids:
        clusters = {r["CLUSTER_ID"]: r for r in con.execute(
            f"SELECT * FROM {t['cord_cluster']} WHERE CLUSTER_ID IN ({','.join('?' * len(cluster_ids))})",
            cluster_ids)}

    knots_by_cord = defaultdict(list)
    for r in con.execute(
        f"""SELECT a.cord_id, k.KNOT_ID, k.TYPE_CODE, k.DIRECTION, k.NUM_TURNS, k.knot_value_type, k.KNOT_ORDINAL,
                   k.CLUSTER_ORDINAL, k.CLUSTER_ID, k.AXIS_ORIENTATION, kc.START_POS, kc.ORDINAL AS KC_ORDINAL
            FROM accepted_knot a JOIN {t['knot']} k ON k.KNOT_ID = a.okr_knot_id
            LEFT JOIN {t['knot_cluster']} kc ON kc.CLUSTER_ID = k.CLUSTER_ID
            WHERE a.quipu_id = ? AND a.cord_id LIKE ?""",
        (quipu_id, f"{namespace}:%"),
    ):
        knots_by_cord[r["cord_id"]].append(r)

    source = con.execute("""SELECT okr_quipu_id FROM source_record
                            WHERE quipu_id = ? AND record_index = ? AND source = ?""",
                         (quipu_id, record_index, namespace)).fetchone()
    source_khipu_id = source[0] if source else None
    color_ranges, primary_ranges = _color_ranges(con, COLOR_TABLES[namespace], quipu_id, source_khipu_id)
    primary = con.execute(f"SELECT * FROM {t['primary']} WHERE quipu_id = ? AND KHIPU_ID = ?",
                          (quipu_id, source_khipu_id)).fetchall()
    primary_length = positive(primary[0]["PCORD_LENGTH"]) if len(primary) == 1 else None
    primary_twist = _code(primary[0]["TWIST"]) if len(primary) == 1 else None

    # --- cord lengths (E3: group median beats record and global medians) -------------
    recorded_len = {cid: positive(src[sid]["CORD_LENGTH"]) if sid in src else None for cid, sid in source_id.items()}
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

    by_id = {c["cord_id"]: c for c in cords}

    def is_top(cord_id: str) -> bool:
        """A top cord (class T or a negative level) or a cord hanging from one points up."""
        seen = set()
        while cord_id in by_id and cord_id not in seen:
            seen.add(cord_id)
            c = by_id[cord_id]
            if (c["okr_classification"] or "") == TOP_LEVELS_OR_CLASS or c["okr_level"] < 0:
                return True
            cord_id = c["parent_cord_id"]
        return False

    out_cords, sources = [], Counter()
    for c in cords:
        s = src.get(source_id[c["cord_id"]])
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
            kind = _code(k["TYPE_CODE"])
            axis = _code(k["AXIS_ORIENTATION"])
            knots.append({
                "type": kind,
                "direction": k["DIRECTION"] if k["DIRECTION"] in ("S", "Z") else None,
                "turns": int(k["NUM_TURNS"]) if k["NUM_TURNS"] else None,
                "value_type": k["knot_value_type"],
                "cluster_id": k["CLUSTER_ID"],
                "position_cm": round(kpos, 3) if kpos is not None else None,
                "position_source": ksrc,
                "knot_id": k["KNOT_ID"],
                "type_label": knot_types.get(kind),
                "axis": axis if axis in ("AXU", "AXD") else None,
                "cluster_ordinal": k["KC_ORDINAL"],
            })
        kids = children.get(c["cord_id"], [])
        kid_values = [value_of[k] for k in kids]
        if kids and c["total_value"] is not None and None not in kid_values:
            sum_check = {"children_sum": sum(kid_values), "equals_value": sum(kid_values) == c["total_value"]}
        elif kids:
            sum_check = {"children_sum": None, "equals_value": None}
        else:
            sum_check = None
        upward = is_top(c["cord_id"])
        end_code = _code(s["TERMINATION"]) if s else None
        sources[f"length:{length_src}"] += 1
        sources[f"attachment:{pos_src}"] += 1
        color = parse_expression(c["color_pattern"], palette) | {"status": c["color_status"]}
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
            "color": _with_ranges(color, color_ranges.get(source_id[c["cord_id"]], []), palette),
            "attachment": {
                "side": (s["ATTACHMENT_TYPE"] or "").strip() or None if s else None,
                "position_cm": round(pos, 3),
                "position_source": pos_src,
            },
            "length_cm": round(length, 3),
            "length_source": length_src,
            "twist": (s["TWIST"] or "").strip() if s and (s["TWIST"] or "").strip() in ("S", "Z") else None,
            "termination": {"code": end_code, "label": terminations.get(end_code),
                            "length_is_minimum": end_code in SHORTENED_ENDS} if end_code else None,
            "knots": knots,
            "sum_check": sum_check,
        })

    max_pos = max((g["end_cm"] for g in scene_groups), default=0.0)
    primary_color = None
    if primary_ranges:
        expression = " | ".join(full for full, _, _, _ in primary_ranges if full)
        primary_color = _with_ranges(parse_expression(expression, palette), primary_ranges, palette)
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
            "color": primary_color,
            "twist": primary_twist if primary_twist in ("S", "Z") else None,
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


def main(argv: list[str] | None = None) -> None:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("quipu_id")
    ap.add_argument("okr_id")
    ap.add_argument("--out", type=Path)
    args = ap.parse_args(argv)
    try:
        scene = build_scene(args.quipu_id, args.okr_id)
    except RecordNotFound as err:
        ap.exit(1, f"{err}\n")
    out = args.out or PROCESSED_DIR / "scenes" / f"{args.quipu_id}_{args.okr_id}.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(scene, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"{out}  cords={len(scene['cords'])}  {scene['provenance_counts']}")


if __name__ == "__main__":
    main()
