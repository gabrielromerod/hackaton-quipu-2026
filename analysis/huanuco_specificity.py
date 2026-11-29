"""Is the Huánuco pair signal specific to Huánuco, or generic balance? A self-contained follow-up study.

The catalog already groups the cords (``okr_group_id``); this script never derives groups. It re-implements the
team's pair rule from the Medium edition alone, checks that it reproduces their published counts, and then asks
four questions with the same within-record shuffle:

1. Share profile: where, between 0 and 100 %, do adjacent catalog groups split their combined total?
2. Disjoint bands: the Huánuco band and the 50/50 placebo band overlap; what happens where they do not?
3. Two-block template: four consecutive groups shaped like (800 + 700) against (800 + 580).
4. Group-by-group shape: how often does a catalog group repeat the proportions of a Huánuco group, and how many
   records repeat several of them at once?

Run from the repository root: ``python3 analysis/huanuco_specificity.py`` (about two minutes for 9,999 shuffles).
The report goes to ``dataset/processed/huanuco-specificity.json``.
"""

import argparse
import csv
import json
from collections import Counter, defaultdict
from math import sqrt
from pathlib import Path
from random import Random

ROOT = Path(__file__).resolve().parents[1]
CORDS = ROOT / "dataset/raw/open-quipu/medium/cords.csv"
OUTPUT = ROOT / "dataset/processed/huanuco-specificity.json"
REVISION = "00f56d77fd021ead55177dd046c34340638c2609"
SEED = 1552  # the team's runs use 1549-1551; a new seed keeps this study's draws independent

# The team's pair rule (analysis/huanuco.py on branch quipu-evidence-handoff).
STATE, LOCAL = 800 / 1500, 800 / 1380
TOLERANCE = 0.04
MIN_TOTAL = 20
PAIR_BAND = (STATE - TOLERANCE, LOCAL + TOLERANCE)
HALF_WIDTH = (LOCAL - STATE) / 2 + TOLERANCE
PLACEBO_50 = (0.5 - HALF_WIDTH, 0.5 + HALF_WIDTH)
PLACEBO_70 = (0.7 - HALF_WIDTH, 0.7 + HALF_WIDTH)
BLOCK_SHARE = 1500 / 2880  # (800 + 700) against (800 + 580), without the two closing cords of 500

# Disjoint bands. "below" mirrors "above" around 50 %: if only balance mattered, both would behave alike.
BANDS = {
    "mirror_of_huanuco_only": (1 - PAIR_BAND[1], PLACEBO_50[0]),
    "placebo_only": (PLACEBO_50[0], PAIR_BAND[0]),
    "overlap": (PAIR_BAND[0], PLACEBO_50[1]),
    "huanuco_only": (PLACEBO_50[1], PAIR_BAND[1]),
}

# Multi-cord groups of the reference record QU1001, in order (docs/reference/huanuco-model.md).
REFERENCE_GROUPS = {
    "G1": (400, 400),
    "G2": (150, 150, 200, 200),
    "G3": (120, 60, 120, 60, 400, 40),
    "G4": (240, 40, 40, 40, 60, 40, 40, 40, 40),
    "G5": (68, 40, 40),
}
SHAPE_THRESHOLDS = (0.02, 0.05, 0.10)
MULTI_THRESHOLD = 0.05


def load_records(path=CORDS):
    """Level-one cords of every record, in recorded order: ``{record: [(order, cord_id, group_id, value)]}``."""
    records = defaultdict(list)
    with path.open(encoding="utf-8-sig", newline="") as stream:
        for row in csv.DictReader(stream):
            if row["okr_level"] != "1":
                continue
            group = int(row["okr_group_id"]) if row["okr_group_id"] else None
            value = int(row["total_value"]) if row["total_value"] else None  # a blank is unknown, never zero
            records[(row["quipu_id"], int(row["record_index"]))].append(
                (int(row["recorded_order"]), row["cord_id"], group if group and group > 0 else None, value))
    return {key: sorted(cords) for key, cords in records.items()}


def okr_ids(quipu_id, _cache={}):
    """KH identifiers of a QU entry, in record-slot order."""
    if not _cache:
        with (CORDS.parent / "quipus.csv").open(encoding="utf-8-sig", newline="") as stream:
            _cache.update({row["quipu_id"]: json.loads(row["okr_ids"]) for row in csv.DictReader(stream)})
    return _cache[quipu_id]


def catalog_runs(cords):
    """Contiguous runs of one catalog group ID, with the issues that make a run unusable."""
    order_counts = Counter(order for order, *_ in cords)
    runs = []
    for index, (order, _, group, _) in enumerate(cords):
        if not runs or group != runs[-1]["group"]:
            runs.append({"group": group, "slots": []})
        runs[-1]["slots"].append(index)
    seen = Counter(run["group"] for run in runs)
    for run in runs:
        orders = [cords[i][0] for i in run["slots"]]
        run["first"], run["last"], run["size"] = orders[0], orders[-1], len(orders)
        run["valid"] = (run["group"] is not None and seen[run["group"]] == 1
                        and all(order_counts[o] == 1 for o in orders)
                        and all(b == a + 1 for a, b in zip(orders, orders[1:])))
    return runs


def prepare(records):
    """Positional windows, fixed before any value is read."""
    prepared = []
    for key, cords in records.items():
        runs = catalog_runs(cords)
        usable = [run["valid"] and run["size"] >= 2 for run in runs]
        adjacent = [a["last"] + 1 == b["first"] for a, b in zip(runs, runs[1:])]
        pairs = [(i, i + 1) for i in range(len(runs) - 1) if usable[i] and usable[i + 1] and adjacent[i]]
        fours = [tuple(range(i, i + 4)) for i in range(len(runs) - 3)
                 if all(usable[i:i + 4]) and all(adjacent[i:i + 3])]
        prepared.append({"key": key, "runs": runs, "pairs": pairs, "fours": fours,
                         "values": [value for *_, value in cords],
                         "known": [i for i, (*_, value) in enumerate(cords) if value is not None]})
    return prepared


def shape_distance(values, reference):
    """Ordered L2 distance between proportions, as in the team's 'Compare with Huánuco' view."""
    total, reference_total = sum(values), sum(reference)
    return sqrt(sum((a / total - b / reference_total) ** 2 for a, b in zip(values, reference)))


def in_band(share, band):
    return band[0] <= share <= band[1]


def pair_error(share):
    return min(abs(share - STATE), abs(share - LOCAL))


def measure(prepared, values_of, examples=None):
    """Every statistic of the study for one assignment of values to cords.

    ``examples``, when given, collects the observed windows and groups worth inspecting.
    """
    stats = Counter()
    profile = Counter()
    pair_records, multi = set(), Counter()
    for record in prepared:
        values = values_of(record)
        totals = []
        for run in record["runs"]:
            members = [values[i] for i in run["slots"]]
            totals.append(None if None in members else sum(members))

        def share_of(a, b):
            left, right = totals[a], totals[b]
            if left is None or right is None:
                return None
            stats["complete_pairs"] += 1
            if left <= 0 or right <= 0 or left + right < MIN_TOTAL:
                return None
            return left / (left + right)

        for a, b in record["pairs"]:
            stats["pair_windows"] += 1
            share = share_of(a, b)
            if share is None:
                continue
            stats["evaluable_pairs"] += 1
            profile[min(49, int(share * 50))] += 1  # 2-point bins; 50 % opens the bin 50-52
            stats["exactly_equal"] += totals[a] == totals[b]
            if pair_error(share) <= TOLERANCE:
                stats["huanuco_pair"] += 1
                pair_records.add(record["key"])
                stats["huanuco_pair_also_placebo_50"] += in_band(share, PLACEBO_50)
            stats["placebo_50"] += in_band(share, PLACEBO_50)
            stats["placebo_70"] += in_band(share, PLACEBO_70)
            for name, (low, high) in BANDS.items():
                # half-open bands so that no window is counted twice
                stats[f"band_{name}"] += low <= share < high or (name == "huanuco_only" and share == high)

        for window in record["fours"]:
            stats["four_windows"] += 1
            block = [totals[i] for i in window]
            if None in block or min(block) <= 0 or block[0] + block[1] < MIN_TOTAL or block[2] + block[3] < MIN_TOTAL:
                continue
            stats["evaluable_fours"] += 1
            first, second = block[0] / (block[0] + block[1]), block[2] / (block[2] + block[3])
            balanced = abs((block[0] + block[1]) / sum(block) - BLOCK_SHARE) <= TOLERANCE
            stats["two_block_balance_only"] += balanced
            stats["two_block_generic"] += balanced and pair_error(first) <= TOLERANCE and pair_error(second) <= TOLERANCE
            ordered = balanced and abs(first - STATE) <= TOLERANCE and abs(second - LOCAL) <= TOLERANCE
            stats["two_block_ordered"] += ordered
            if ordered and examples is not None:
                runs = [record["runs"][i] for i in window]
                examples["two_block_ordered"].append({
                    "record": record["key"], "pendants": [runs[0]["first"], runs[-1]["last"]],
                    "group_sizes": [run["size"] for run in runs], "group_totals": block,
                    "first_shares_pct": [round(100 * first, 1), round(100 * second, 1)],
                    "block_share_pct": round(100 * (block[0] + block[1]) / sum(block), 1)})

        matched = set()
        for run in record["runs"]:
            if not run["valid"]:
                continue
            members = [values[i] for i in run["slots"]]
            if None in members or min(members) <= 0:
                continue
            for name, reference in REFERENCE_GROUPS.items():
                if len(reference) != run["size"]:
                    continue
                stats[f"shape_{name}_eligible"] += 1
                distance = shape_distance(members, reference)
                for threshold in SHAPE_THRESHOLDS:
                    stats[f"shape_{name}_within_{threshold:.2f}"] += distance <= threshold
                if examples is not None and name != "G1" and distance <= SHAPE_THRESHOLDS[-1]:
                    examples[f"shape_{name}"].append({
                        "record": record["key"], "pendants": [run["first"], run["last"]],
                        "values": members, "distance": round(distance, 4)})
                if distance <= MULTI_THRESHOLD:
                    matched.add(name)
                    if sum(members) >= MIN_TOTAL:
                        stats[f"shape_{name}_within_{MULTI_THRESHOLD:.2f}_total_ge_{MIN_TOTAL}"] += 1
        multi[len(matched)] += 1
        if examples is not None and len(matched) >= 2:
            examples["records_matching_2_or_more_reference_groups"].append(
                {"record": record["key"], "reference_groups": sorted(matched)})
    stats["huanuco_pair_records"] = len(pair_records)
    for needed in (2, 3):
        stats[f"records_matching_{needed}_or_more_reference_groups"] = sum(n for k, n in multi.items() if k >= needed)
    return stats, profile


def summarize(observed, draws):
    ordered = sorted(draws)
    n = len(ordered)
    mean = sum(ordered) / n
    return {"observed": observed, "null_mean": round(mean, 2), "null_low": ordered[int((n - 1) * 0.025)],
            "null_high": ordered[int((n - 1) * 0.975)],
            "ratio": round(observed / mean, 2) if mean else None,
            "p_upper": round((1 + sum(v >= observed for v in ordered)) / (n + 1), 3),
            "p_lower": round((1 + sum(v <= observed for v in ordered)) / (n + 1), 3)}


def run(permutations=9999, seed=SEED):
    prepared = prepare(load_records())
    examples = defaultdict(list)
    observed, observed_profile = measure(prepared, lambda record: record["values"], examples)
    for rows in examples.values():
        for row in rows:  # "QU0124 / KH0127" instead of the internal (QU, slot) key
            quipu_id, slot = row["record"]
            row["record"] = f"{quipu_id} / {okr_ids(quipu_id)[slot - 1]}"
        rows.sort(key=lambda row: (row.get("distance", 0), row["record"]))
    randomizer = Random(seed)
    null_stats, null_profile = defaultdict(list), defaultdict(list)

    def shuffled(record):
        # Known values move among the known positions of the same record; unknown positions stay unknown.
        pool = [record["values"][i] for i in record["known"]]
        randomizer.shuffle(pool)
        values = record["values"].copy()
        for index, value in zip(record["known"], pool):
            values[index] = value
        return values

    for _ in range(permutations):
        stats, profile = measure(prepared, shuffled)
        for name in observed:
            null_stats[name].append(stats[name])
        for index in range(50):
            null_profile[index].append(profile[index])

    fixed = {"pair_windows", "four_windows"}
    fixed |= {name for name in observed if name.endswith("_eligible")}
    report = {
        "generated_by": f"python3 analysis/huanuco_specificity.py --permutations {permutations} --seed {seed}",
        "corpus_revision": REVISION, "edition": "medium", "permutations": permutations, "seed": seed,
        "null": "known level-one values shuffled within each record; group boundaries and unknown positions fixed",
        "parameters": {"pair_band": PAIR_BAND, "placebo_50_band": PLACEBO_50, "placebo_70_band": PLACEBO_70,
                       "tolerance": TOLERANCE, "min_total": MIN_TOTAL, "block_share": BLOCK_SHARE, "bands": BANDS,
                       "shape_thresholds": SHAPE_THRESHOLDS, "multi_threshold": MULTI_THRESHOLD},
        "counts": {name: observed[name] for name in sorted(fixed)},
        "tests": {name: summarize(observed[name], null_stats[name]) for name in sorted(observed) if name not in fixed},
        "examples": examples,
        "share_profile": [{"from_pct": 2 * index, "to_pct": 2 * index + 2,
                           **summarize(observed_profile[index], null_profile[index])} for index in range(50)],
    }
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--permutations", type=int, default=9999)
    parser.add_argument("--seed", type=int, default=SEED)
    arguments = parser.parse_args()
    result = run(arguments.permutations, arguments.seed)
    print(json.dumps({"counts": result["counts"], "tests": result["tests"]}, indent=2))
    print(f"Wrote {OUTPUT.relative_to(ROOT)}")
