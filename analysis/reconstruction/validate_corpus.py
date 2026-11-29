"""Corpus-wide check of the reconstruction pipeline: every QU/KH record, source to 3D model.

For each record it builds the scene, checks it against the source tables (cord set, values
equal to the sum of accepted knot values, knot counts), validates it as the renderer would,
builds both 3D layouts at low quality and checks the per-knot and per-cord draw ranges the
viewer animates. It also counts what the 2026-11-28 audit added to the scene and times each
stage. Writes ``dataset/processed/reconstruction/validation.json`` and prints a summary.

Usage (from the repository root)::

    python3 analysis/reconstruction/validate_corpus.py            # all records (about two minutes)
    python3 analysis/reconstruction/validate_corpus.py --limit 20 # a quick sample
"""

from __future__ import annotations

import argparse
import json
import statistics
import sys
import time
from collections import Counter, defaultdict
from contextlib import closing
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parents[1] / "visualization"))

from build_scene import RecordNotFound, build_scene  # noqa: E402
from corpus import CORPUS_REVISION, NAMESPACE_TABLES, PROCESSED_DIR, connect  # noqa: E402
from quipu_renderer.knots import knot_turns  # noqa: E402
from quipu_renderer.model3d import build_meshes  # noqa: E402
from quipu_renderer.quipu import validate_scene  # noqa: E402


def records(con) -> list[tuple[str, str]]:
    """Every (QU, KH) pair in the corpus, in QU order."""
    return [(q["quipu_id"], k) for q in con.execute("SELECT quipu_id, okr_ids FROM quipu ORDER BY quipu_id")
            for k in json.loads(q["okr_ids"] or "[]")]


def source_index(con) -> tuple[dict, dict]:
    """Cords by record and accepted knot values by cord, straight from the source tables."""
    cords = defaultdict(dict)
    for r in con.execute("SELECT cord_id, quipu_id, record_index, total_value FROM cord"):
        cords[(r["quipu_id"], r["record_index"])][r["cord_id"]] = r["total_value"]
    knots = defaultdict(list)
    for ns, t in NAMESPACE_TABLES.items():
        for r in con.execute(f"SELECT a.cord_id, k.knot_value_type FROM accepted_knot a "
                             f"JOIN {t['knot']} k ON k.KNOT_ID = a.okr_knot_id WHERE a.cord_id LIKE ?", (ns + ":%",)):
            knots[r["cord_id"]].append(r["knot_value_type"])
    return cords, knots


def check_model(scene: dict, layout: str) -> list[str]:
    """Problems in the draw ranges of one layout (empty when consistent)."""
    problems = []
    for name, extras, meshes in build_meshes(scene, layout, "low"):
        if name == "primary_cord":
            continue
        counts = {m.material: len(m.idx) for m in meshes}
        cord = sum(v for k, v in counts.items() if k in (0, 1))
        if extras["draw"]["loops"] + extras["draw"]["tube"] != cord:
            problems.append(f"{name}: cord draw range")
        for part, mat in (("recorded", 2), ("inferred", 3)):
            spans = sorted((k["display"]["first"], k["display"]["count"]) for k in extras["knots"]
                           if k["display"] and k["display"]["part"] == part)
            end = 0
            for first, count in spans:
                if first != end or count <= 0:
                    problems.append(f"{name}: {part} knot ranges")
                    break
                end = first + count
            if end != counts.get(mat, 0):
                problems.append(f"{name}: {part} knot total")
    return problems


def main(argv: list[str] | None = None) -> None:
    """Check every record (or the first ``--limit``), write the report and exit 1 on any failure."""
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--limit", type=int, help="check only the first N records")
    ap.add_argument("--out", type=Path, default=PROCESSED_DIR / "validation.json")
    args = ap.parse_args(argv)
    with closing(connect("large")) as con:
        recs = records(con)[: args.limit]
        src_cords, src_knots = source_index(con)
        index_of = {(q["quipu_id"], k): i + 1 for q in con.execute("SELECT quipu_id, okr_ids FROM quipu")
                    for i, k in enumerate(json.loads(q["okr_ids"] or "[]"))}
    failures, skipped, counts = {}, [], Counter()
    timing = defaultdict(list)
    for qid, kid in recs:
        t0 = time.perf_counter()
        try:
            scene = build_scene(qid, kid)
        except RecordNotFound:
            skipped.append(f"{qid}/{kid}")
            continue
        t1 = time.perf_counter()
        problems = []
        try:
            validate_scene(scene)
        except ValueError as err:
            problems.append(f"invalid scene: {err}")
        want = src_cords[(qid, index_of[(qid, kid)])]
        if {c["cord_id"] for c in scene["cords"]} != set(want):
            problems.append("cord set differs from the source")
        for c in scene["cords"]:
            values = src_knots.get(c["cord_id"], [])
            if c["value"] != want.get(c["cord_id"]):
                problems.append(f"{c['cord_id']}: value differs from the source")
            if c["value"] is not None and c["value"] != sum(v or 0 for v in values):
                problems.append(f"{c['cord_id']}: value is not the sum of its knot values")
            if len(c["knots"]) != len(values):
                problems.append(f"{c['cord_id']}: knot count")
            ivs = c["color"]["intervals"]
            counts["cords"] += 1
            counts["cords_with_color_change"] += len(ivs) > 1
            counts["color_changes_with_recorded_ranges"] += len(ivs) > 1 and all(iv["range_cm"] for iv in ivs)
            term = c["termination"] or {}
            counts["cords_broken_or_cut"] += bool(term.get("length_is_minimum"))
            for k in c["knots"]:
                counts["knots"] += 1
                source = knot_turns(k)[1]
                if source:
                    counts[f"coil_turns_{source}"] += 1
                past = k["position_cm"] is not None and k["position_cm"] > c["length_cm"]
                counts["knots_past_cord_end"] += past
                counts["knots_past_end_of_broken_or_cut_cord"] += past and bool(term.get("length_is_minimum"))
        counts["records_with_primary_color"] += bool(scene["primary_cord"]["color"])
        for layout in ("expanded", "measured"):
            problems += [f"{layout}: {p}" for p in check_model(scene, layout)]
        t2 = time.perf_counter()
        timing["scene_s"].append(t1 - t0)
        timing["models_s"].append(t2 - t1)
        timing["cords"].append(len(scene["cords"]))
        if problems:
            failures[f"{qid}/{kid}"] = problems[:10]
    slowest = max(range(len(timing["models_s"])), key=timing["models_s"].__getitem__, default=None)
    report = {
        "corpus_revision": CORPUS_REVISION,
        "command": "python3 analysis/reconstruction/validate_corpus.py" + (f" --limit {args.limit}" if args.limit else ""),
        "records_checked": len(timing["cords"]),
        "records_without_cords": skipped,
        "records_failed": len(failures),
        "failures": failures,
        "counts": dict(sorted(counts.items())),
        "timing": {
            "scene_median_s": round(statistics.median(timing["scene_s"]), 4) if timing["scene_s"] else None,
            "models_median_s": round(statistics.median(timing["models_s"]), 4) if timing["models_s"] else None,
            "total_s": round(sum(timing["scene_s"]) + sum(timing["models_s"]), 1),
            "slowest_models_s": round(timing["models_s"][slowest], 2) if slowest is not None else None,
            "slowest_cords": timing["cords"][slowest] if slowest is not None else None,
        },
    }
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps({k: v for k, v in report.items() if k != "failures"}, indent=2))
    if failures:
        print(f"{len(failures)} records failed; see {args.out}")
        sys.exit(1)


if __name__ == "__main__":
    main()
