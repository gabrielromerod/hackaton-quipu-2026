"""Validate the inference rules used by the visual reconstruction.

Each experiment hides a recorded value, predicts it with competing rules, and
reports the error, so that the layout defaults are chosen from evidence rather
than assumed. All experiments are deterministic (no sampling, no seed).

E1  Group spacing vs recorded group positions: does SPACING equal the gap
    START_POSITION(next group) - END_POSITION(group)?
E2  Positions of cords inside a group: compare linear interpolation between the
    group's recorded start/end with "all at start" and "all at midpoint", on
    groups whose cords carry distinct recorded ATTACH_POS values.
E3  Cord length imputation: leave-one-out over recorded lengths, comparing the
    global median, the record median, the group median and the median of the
    same-level cords in the record.
E4  Sum relation between a cord and its direct subsidiaries: how often does a
    cord's value equal the sum of its children's values? This measures how far
    a constraint-based inference of missing values could be trusted.

Usage (from the repository root)::

    python3 analysis/reconstruction/experiments.py

Writes ``dataset/processed/reconstruction/experiments.json``.
"""

from __future__ import annotations

import json
import statistics
import sys
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from corpus import CORPUS_REVISION, NAMESPACE_TABLES, PROCESSED_DIR, connect, positive, split_cord_id  # noqa: E402


def summarize(errors):
    if not errors:
        return {"n": 0}
    errors = sorted(errors)
    return {
        "n": len(errors),
        "mae_cm": round(statistics.fmean(errors), 3),
        "median_abs_error_cm": round(statistics.median(errors), 3),
        "p90_abs_error_cm": round(errors[int(0.9 * (len(errors) - 1))], 3),
        "share_within_0_5cm": round(sum(e <= 0.5 for e in errors) / len(errors), 4),
    }


def e1_group_spacing(con):
    """Level-one groups in Medium's selection, ordered by ORDINAL within a primary cord."""
    diffs = []
    last_group_with_spacing = 0
    for ns, t in NAMESPACE_TABLES.items():
        rows = con.execute(
            f"""SELECT KHIPU_ID, ORDINAL, START_POSITION, END_POSITION, SPACING
                FROM {t['cord_cluster']} WHERE CLUSTER_LEVEL = 1 AND quipu_id IS NOT NULL
                ORDER BY KHIPU_ID, ORDINAL"""
        ).fetchall()
        by_khipu = defaultdict(list)
        for r in rows:
            by_khipu[r["KHIPU_ID"]].append(r)
        for groups in by_khipu.values():
            for cur, nxt in zip(groups, groups[1:]):
                s, e = positive(nxt["START_POSITION"]), positive(cur["END_POSITION"])
                if s is None or e is None or cur["SPACING"] is None:
                    continue
                diffs.append(abs((s - e) - float(cur["SPACING"])))
            if groups and groups[-1]["SPACING"] not in (None, 0):
                last_group_with_spacing += 1
    out = summarize(diffs)
    out["share_exact_0_01cm"] = round(sum(d <= 0.01 for d in diffs) / len(diffs), 4) if diffs else None
    out["last_groups_with_nonzero_spacing"] = last_group_with_spacing
    return out


def e2_within_group_positions(con):
    """Can within-group cord positions be validated against recorded values?

    Level-one ATTACH_POS is almost never recorded, so the test must use
    subsidiary groups. A valid test needs a group on a single parent whose
    cords carry distinct per-cord positions inside the group's start/end
    interval. This function counts how many such groups exist and, if any do,
    scores linear interpolation against the "all at start" baseline.
    """
    stats = defaultdict(int)
    errors = {"linear_interpolation": [], "all_at_start": []}
    for ns, t in NAMESPACE_TABLES.items():
        rows = con.execute(
            f"""SELECT c.CLUSTER_ID, c.CORD_ORDINAL, c.ATTACH_POS, c.PENDANT_FROM,
                       cl.START_POSITION, cl.END_POSITION
                FROM {t['cord']} c JOIN {t['cord_cluster']} cl ON cl.CLUSTER_ID = c.CLUSTER_ID
                WHERE c.CORD_LEVEL >= 2 AND c.quipu_id IS NOT NULL
                ORDER BY c.CLUSTER_ID, c.CORD_ORDINAL"""
        ).fetchall()
        groups = defaultdict(list)
        for r in rows:
            groups[r["CLUSTER_ID"]].append(r)
        for members in groups.values():
            if len(members) < 3:
                continue
            stats["subsidiary_groups_ge3"] += 1
            pos = [positive(m["ATTACH_POS"]) for m in members]
            start, end = positive(members[0]["START_POSITION"]), positive(members[0]["END_POSITION"])
            if None in pos or start is None or end is None:
                stats["missing_position"] += 1
                continue
            if len(set(pos)) == 1:
                stats["single_position_for_all_cords"] += 1
                continue
            if len({m["PENDANT_FROM"] for m in members}) > 1:
                stats["group_spans_several_parents"] += 1
                continue
            if not (min(pos) >= start - 0.01 and max(pos) <= end + 0.01) or end <= start:
                stats["positions_outside_group_interval"] += 1
                continue
            stats["valid_test_groups"] += 1
            n = len(members)
            for i, actual in enumerate(pos[1:-1], start=1):
                errors["linear_interpolation"].append(abs(start + (end - start) * i / (n - 1) - actual))
                errors["all_at_start"].append(abs(start - actual))
    return {**stats, **{k: summarize(v) for k, v in errors.items()}}


def e3_cord_length(con):
    cords = con.execute("SELECT cord_id, quipu_id, record_index, okr_level, okr_group_id FROM cord").fetchall()
    lengths = {}
    for ns, t in NAMESPACE_TABLES.items():
        for r in con.execute(f"SELECT CORD_ID, CORD_LENGTH FROM {t['cord']}"):
            lengths[(ns, r[0])] = positive(r[1])
    items = []
    for c in cords:
        length = lengths.get(split_cord_id(c["cord_id"]))
        if length is not None:
            items.append((c, length))
    global_median = statistics.median(l for _, l in items)
    by_record, by_group, by_level = defaultdict(list), defaultdict(list), defaultdict(list)
    for c, l in items:
        rec = (c["quipu_id"], c["record_index"])
        by_record[rec].append(l)
        by_group[(rec, c["okr_group_id"])].append(l)
        by_level[(rec, c["okr_level"])].append(l)

    def loo_median(values, own):
        rest = list(values)
        rest.remove(own)
        return statistics.median(rest) if rest else None

    errors = {"global_median": [], "record_median": [], "group_median": [], "record_same_level_median": []}
    for c, l in items:
        rec = (c["quipu_id"], c["record_index"])
        preds = {
            "global_median": global_median,
            "record_median": loo_median(by_record[rec], l),
            "group_median": loo_median(by_group[(rec, c["okr_group_id"])], l),
            "record_same_level_median": loo_median(by_level[(rec, c["okr_level"])], l),
        }
        if any(p is None for p in preds.values()):
            continue  # compare all rules on the same cords
        for k, p in preds.items():
            errors[k].append(abs(p - l))
    return {"global_median_cm": global_median, **{k: summarize(v) for k, v in errors.items()}}


def e4_subsidiary_sums(con):
    rows = con.execute("SELECT cord_id, parent_cord_id, total_value, value_status FROM cord").fetchall()
    value = {r["cord_id"]: r["total_value"] for r in rows}
    children = defaultdict(list)
    for r in rows:
        if r["parent_cord_id"]:
            children[r["parent_cord_id"]].append(r["cord_id"])
    counts = defaultdict(int)
    for parent, kids in children.items():
        counts["parents_with_children"] += 1
        pv = value.get(parent)
        kv = [value[k] for k in kids]
        if pv is None or any(v is None for v in kv):
            counts["not_evaluable_missing_value"] += 1
            continue
        counts["evaluable"] += 1
        if pv == sum(kv):
            counts["parent_equals_children_sum"] += 1
    counts["share_equal_among_evaluable"] = round(counts["parent_equals_children_sum"] / counts["evaluable"], 4)
    return dict(counts)


def main():
    con = connect("large")
    result = {
        "corpus_revision": CORPUS_REVISION,
        "command": "python3 analysis/reconstruction/experiments.py",
        "E1_group_spacing_vs_positions": e1_group_spacing(con),
        "E2_within_group_positions": e2_within_group_positions(con),
        "E3_cord_length_imputation": e3_cord_length(con),
        "E4_subsidiary_sum_relation": e4_subsidiary_sums(con),
    }
    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    (PROCESSED_DIR / "experiments.json").write_text(json.dumps(result, indent=2))
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
