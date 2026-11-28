"""Profile the three Open Quipu editions for visual reconstruction.

Answers: what each edition contains, how complete each field needed for a
drawing is, and how many records can be reconstructed at each fidelity tier.

Usage (from the repository root)::

    python3 analysis/reconstruction/profile_corpus.py

Writes ``dataset/processed/reconstruction/profile.json`` and prints a summary.
"""

from __future__ import annotations

import json
import statistics
import sys
from collections import Counter, defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from colors import load_palette, parse_expression  # noqa: E402
from corpus import CORPUS_REVISION, EDITIONS, NAMESPACE_TABLES, PROCESSED_DIR, connect, positive, split_cord_id  # noqa: E402


def quantiles(values):
    values = sorted(values)
    if not values:
        return None
    pick = lambda q: values[min(len(values) - 1, int(q * (len(values) - 1) + 0.5))]  # noqa: E731
    return {"n": len(values), "min": values[0], "p25": pick(0.25), "median": pick(0.5),
            "p75": pick(0.75), "p90": pick(0.9), "max": values[-1]}


def edition_summary():
    out = {}
    for edition in EDITIONS:
        con = connect(edition)
        tables = [r[0] for r in con.execute("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")]
        cord_cols = [r[1] for r in con.execute("PRAGMA table_info(cord)")]
        out[edition] = {
            "tables": len(tables),
            "quipu_rows": con.execute("SELECT COUNT(*) FROM quipu").fetchone()[0],
            "cord_rows": con.execute("SELECT COUNT(*) FROM cord").fetchone()[0],
            "quipus_with_cords": con.execute("SELECT COUNT(DISTINCT quipu_id) FROM cord").fetchone()[0],
            "cord_columns": cord_cols,
        }
    return out


def small_medium_consistency():
    small = {r["cord_id"]: (r["total_value"], r["color_pattern"], r["recorded_order"])
             for r in connect("small").execute("SELECT cord_id,total_value,color_pattern,recorded_order FROM cord")}
    medium = {r["cord_id"]: (r["total_value"], r["color_pattern"], r["recorded_order"])
              for r in connect("medium").execute(
                  "SELECT cord_id,total_value,color_pattern,recorded_order FROM cord WHERE okr_level=1")}
    same_ids = small.keys() == medium.keys()
    mismatched = sum(1 for k in small.keys() & medium.keys() if small[k] != medium[k])
    return {"small_level1_ids_equal_medium_level1": same_ids, "attribute_mismatches": mismatched,
            "small_only": len(small.keys() - medium.keys()), "medium_only": len(medium.keys() - small.keys())}


def medium_completeness(con):
    rows = con.execute("SELECT * FROM cord").fetchall()
    n = len(rows)
    by = lambda f: dict(Counter(r[f] for r in rows))  # noqa: E731
    per_record = Counter((r["quipu_id"], r["record_index"]) for r in rows)
    return {
        "cords": n,
        "records": len(per_record),
        "cords_per_record": quantiles(list(per_record.values())),
        "level_counts": dict(sorted(by("okr_level").items())),
        "value_status": by("value_status"),
        "color_status": by("color_status"),
        "classification_top": dict(Counter(r["okr_classification"] or "(empty)" for r in rows).most_common(10)),
        "total_value_null": sum(r["total_value"] is None for r in rows),
        "group_spacing_null": sum(r["group_spacing_cm"] is None for r in rows),
        "subsidiary_without_parent": sum(r["okr_level"] > 1 and r["parent_cord_id"] is None for r in rows),
        "negative_level_cords": sum(r["okr_level"] < 0 for r in rows),
    }


def large_measurement_coverage(con):
    """Coverage of physical measurements for cords in Medium's curated selection."""
    medium_cords = con.execute("SELECT cord_id, okr_level FROM cord").fetchall()
    source = {}
    for ns, tables in NAMESPACE_TABLES.items():
        for r in con.execute(f"SELECT CORD_ID, ATTACH_POS, CORD_LENGTH, TWIST, ATTACHMENT_TYPE, CLUSTER_ID FROM {tables['cord']}"):
            source[(ns, r["CORD_ID"])] = r
    clusters = {}
    for ns, tables in NAMESPACE_TABLES.items():
        for r in con.execute(f"SELECT CLUSTER_ID, START_POSITION, END_POSITION FROM {tables['cord_cluster']}"):
            clusters[(ns, r["CLUSTER_ID"])] = r
    by_level = defaultdict(Counter)
    for c in medium_cords:
        ns, num = split_cord_id(c["cord_id"])
        s = source.get((ns, num))
        lvl = "1" if c["okr_level"] == 1 else ("2+" if c["okr_level"] > 1 else "top(<0)")
        k = by_level[lvl]
        k["cords"] += 1
        if s is None:
            k["no_source_row"] += 1
            continue
        k["attach_pos_recorded"] += positive(s["ATTACH_POS"]) is not None
        k["cord_length_recorded"] += positive(s["CORD_LENGTH"]) is not None
        k["twist_known"] += (s["TWIST"] or "").strip() in ("S", "Z")
        k["attachment_known"] += (s["ATTACHMENT_TYPE"] or "").strip() in ("R", "V", "H")
        cl = clusters.get((ns, s["CLUSTER_ID"]))
        k["group_start_end_recorded"] += bool(cl and positive(cl["START_POSITION"]) and positive(cl["END_POSITION"]))
    knots = Counter()
    for ns, tables in NAMESPACE_TABLES.items():
        q = f"""SELECT k.TYPE_CODE, k.DIRECTION, kc.START_POS FROM accepted_knot a
                JOIN {tables['knot']} k ON k.KNOT_ID = a.okr_knot_id
                LEFT JOIN {tables['knot_cluster']} kc ON kc.CLUSTER_ID = k.CLUSTER_ID
                WHERE a.cord_id LIKE '{ns}:%'"""
        for r in con.execute(q):
            knots["accepted_knots"] += 1
            knots["position_recorded"] += positive(r["START_POS"]) is not None
            knots["direction_known"] += (r["DIRECTION"] or "") in ("S", "Z")
            knots[f"type_{(r['TYPE_CODE'] or '').strip() or 'empty'}"] += 1
    primary = Counter()
    for ns, tables in NAMESPACE_TABLES.items():
        for r in con.execute(f"SELECT PCORD_LENGTH FROM {tables['primary']} WHERE quipu_id IS NOT NULL"):
            primary["primary_cords"] += 1
            primary["length_recorded"] += positive(r["PCORD_LENGTH"]) is not None
    return {"cords_by_level": {k: dict(v) for k, v in by_level.items()}, "knots": dict(knots), "primary_cords": dict(primary)}


def color_resolution(con):
    palette = load_palette(con)
    counts = Counter()
    unresolved = Counter()
    for (expr,) in con.execute("SELECT color_pattern FROM cord"):
        parsed = parse_expression(expr, palette)
        if not parsed["intervals"]:
            counts["absent"] += 1
            continue
        counts["resolved" if parsed["resolved"] else "unresolved"] += 1
        modes = {i["mode"] for i in parsed["intervals"]}
        for m in modes:
            counts[f"mode_{m}"] += 1
        if len(parsed["intervals"]) > 1:
            counts["multi_interval"] += 1
        for i in parsed["intervals"]:
            for c in i["components"]:
                if c["hex"] is None:
                    unresolved[c["code"]] += 1
    return {"palette_codes": len(palette), "cords": dict(counts), "unresolved_codes_top": dict(unresolved.most_common(10))}


def record_tiers(con):
    """Classify each (quipu_id, record_index) by achievable reconstruction fidelity.

    T1 topology: order and hierarchy are complete (every subsidiary has a parent).
    T2 measured layout: T1 and >=80% of level-one cords sit in groups with recorded
       start/end positions and >=80% of cords have a recorded length.
    T3 knot geometry: T2 and >=80% of accepted knots have a recorded position.
    """
    cords = con.execute("SELECT cord_id, quipu_id, record_index, okr_level, parent_cord_id FROM cord").fetchall()
    src_cord, src_cluster = {}, {}
    for ns, t in NAMESPACE_TABLES.items():
        for r in con.execute(f"SELECT CORD_ID, CORD_LENGTH, CLUSTER_ID FROM {t['cord']}"):
            src_cord[(ns, r[0])] = r
        for r in con.execute(f"SELECT CLUSTER_ID, START_POSITION, END_POSITION FROM {t['cord_cluster']}"):
            src_cluster[(ns, r[0])] = r
    knot_pos = defaultdict(lambda: [0, 0])
    for ns, t in NAMESPACE_TABLES.items():
        for r in con.execute(f"""SELECT a.cord_id, kc.START_POS FROM accepted_knot a
                 JOIN {t['knot']} k ON k.KNOT_ID = a.okr_knot_id
                 LEFT JOIN {t['knot_cluster']} kc ON kc.CLUSTER_ID = k.CLUSTER_ID
                 WHERE a.cord_id LIKE '{ns}:%'"""):
            knot_pos[r[0]][0] += 1
            knot_pos[r[0]][1] += positive(r[1]) is not None
    rec = defaultdict(Counter)
    for c in cords:
        k = rec[(c["quipu_id"], c["record_index"])]
        ns, num = split_cord_id(c["cord_id"])
        s = src_cord.get((ns, num))
        k["cords"] += 1
        k["orphan"] += c["okr_level"] > 1 and c["parent_cord_id"] is None
        k["length"] += bool(s and positive(s["CORD_LENGTH"]))
        if c["okr_level"] == 1:
            k["l1"] += 1
            cl = s and src_cluster.get((ns, s["CLUSTER_ID"]))
            k["l1_group_pos"] += bool(cl and positive(cl["START_POSITION"]) and positive(cl["END_POSITION"]))
        kn = knot_pos.get(c["cord_id"])
        if kn:
            k["knots"] += kn[0]
            k["knots_pos"] += kn[1]
    tiers = Counter()
    for k in rec.values():
        t1 = k["orphan"] == 0
        t2 = t1 and k["l1"] and k["l1_group_pos"] / k["l1"] >= 0.8 and k["length"] / k["cords"] >= 0.8
        t3 = t2 and (k["knots"] == 0 or k["knots_pos"] / k["knots"] >= 0.8)
        tiers["T3_knot_geometry" if t3 else "T2_measured_layout" if t2 else "T1_topology" if t1 else "T0_incomplete_hierarchy"] += 1
    return {"records": len(rec), "tiers": dict(tiers)}


def main():
    large = connect("large")
    result = {
        "corpus_revision": CORPUS_REVISION,
        "command": "python3 analysis/reconstruction/profile_corpus.py",
        "editions": edition_summary(),
        "small_vs_medium": small_medium_consistency(),
        "medium_completeness": medium_completeness(connect("medium")),
        "large_measurement_coverage": large_measurement_coverage(large),
        "color_resolution": color_resolution(large),
        "record_tiers": record_tiers(large),
    }
    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    out = PROCESSED_DIR / "profile.json"
    out.write_text(json.dumps(result, indent=2, ensure_ascii=False))
    print(json.dumps(result, indent=2, ensure_ascii=False))
    print(f"\nWrote {out.relative_to(PROCESSED_DIR.parents[2])}", file=sys.stderr)


if __name__ == "__main__":
    main()
