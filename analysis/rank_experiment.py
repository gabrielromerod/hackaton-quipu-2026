"""Benchmark a Huánuco ranking on held-out, damaged synthetic matches."""

import hashlib
import json
from collections import Counter
from itertools import product
from math import exp, log
from random import Random
from statistics import median

from documentary_patterns import ordered
from retrieval import color
from run import OUTPUT, write_json


SEED = 1549
WIDTH = 26
MIN_KNOWN = 10
PLAN = (0.30, 0.40, 0.30)
NUMERIC = (0.0, 1.0, 0.0)
CHALLENGES = 120
MASKED = 5


def pattern(cords, groups):
    values = tuple(c['total_value'] for c in cords)
    palettes = [color(c) for c in cords]
    group_ids = [groups.get(c['cord_id']) for c in cords]

    def changes(sequence):
        return tuple(a != b if a is not None and b is not None else None for a, b in zip(sequence, sequence[1:]))

    return changes(group_ids), values, changes(palettes)


def group_lookup(record):
    return {key: g['index'] for g in record['groups'] if not g['issues'] for key in g['cord_ids']}


def record_windows(record):
    cords = ordered(record)
    ordinal_counts = Counter(c['recorded_order'] for c in cords)
    groups = group_lookup(record)
    for i in range(len(cords) - WIDTH + 1):
        members = cords[i:i + WIDTH]
        orders = [c['recorded_order'] for c in members]
        if (orders[-1] - orders[0] == WIDTH - 1 and all(ordinal_counts[o] == 1 for o in orders)
                and sum(c['total_value'] is not None and c['total_value'] > 0 for c in members) >= MIN_KNOWN):
            yield members[0]['recorded_order'], pattern(members, groups)


def contrast_score(observed, expected):
    pairs = [(value, target) for value, target in zip(observed, expected) if value is not None]
    if not pairs:
        return 0.5
    scores = []
    for kind in (False, True):
        comparisons = [value == target for value, target in pairs if target == kind]
        scores.append(sum(comparisons) / len(comparisons) if comparisons else 0.5)
    # Center partial comparisons on the no-information score.
    return 0.5 + len(pairs) / len(expected) * (sum(scores) / 2 - 0.5)


def signals(observed, reference):
    groups, values, colors = observed
    target_groups, target_values, target_colors = reference
    ratios = [log(value / target) for value, target in zip(values, target_values) if value is not None and value > 0]
    if ratios:
        scale = median(ratios)
        fit = exp(-sum(min(3, abs(ratio - scale)) for ratio in ratios) / len(ratios))
        numeric = len(ratios) / len(target_values) * fit
    else:
        numeric = 0.0
    return contrast_score(groups, target_groups), numeric, contrast_score(colors, target_colors)


def blend(scores, weights):
    return sum(score * weight for score, weight in zip(scores, weights))


def simulated(reference, donor, rng, shared=None):
    """Retain one channel in hard decoys. The other channels come from a real window."""
    groups, values, colors = reference
    scale = rng.choice((0.17, 0.33, 0.7, 1.0, 1.8, 3.3))
    damage = set(rng.sample(range(WIDTH), MASKED))
    noise = rng.choice((0.12, 0.35, 0.65))
    numbers = tuple(None if i in damage else max(1, round(value * scale * exp(rng.uniform(-noise, noise))))
                    for i, value in enumerate(values))
    changed_groups, changed_colors = [list(groups), list(colors)]
    for i in rng.sample(range(WIDTH - 1), rng.choice((1, 4, 8))):
        changed_groups[i] = not changed_groups[i]
    for i in rng.sample(range(WIDTH - 1), rng.choice((2, 5, 9))):
        changed_colors[i] = not changed_colors[i]
    result = (tuple(changed_groups), numbers, tuple(changed_colors))
    if shared is None:
        return result
    return tuple(result[i] if i == shared else donor[i] for i in range(3))


def challenges(reference, windows, seed):
    rng = Random(seed)
    donors = [list(rows.values()) for rows in windows.values()]
    results = []
    for _ in range(CHALLENGES):
        selected = rng.sample(donors, min(len(donors), 30))
        patterns = [rng.choice(record) for record in selected]
        positive = signals(simulated(reference, patterns[0], rng), reference)
        negatives = [signals(simulated(reference, donor, rng, shared=i % 3), reference)
                     for i, donor in enumerate(patterns[1:10])]
        negatives.extend(signals(donor, reference) for donor in patterns[10:])
        results.append((positive, negatives))
    return results


def benchmark(cases, weights):
    ranks = [1 + sum(blend(negative, weights) >= blend(positive, weights) - 1e-12 for negative in negatives)
             for positive, negatives in cases]
    return dict(trials=len(ranks), top_1=sum(rank == 1 for rank in ranks),
                top_5=sum(rank <= 5 for rank in ranks), mean_reciprocal_rank=sum(1 / r for r in ranks) / len(ranks))


def alternative_recipes(reference):
    groups, numbers, colors = reference
    # The declared groups and every group's total are fixed across these controls.
    cut = [0, *(i + 1 for i, change in enumerate(groups) if change), WIDTH]
    rng = Random(SEED + 3)
    recipes = set()
    while len(recipes) < 50:
        pieces = [list(numbers[a:b]) for a, b in zip(cut, cut[1:])]
        for piece in pieces:
            rng.shuffle(piece)
        values = tuple(item for piece in pieces for item in piece)
        if values != numbers:
            recipes.add(values)
    return [(groups, values, colors) for values in sorted(recipes)]


def run():
    raw = (OUTPUT / 'visual-search.json').read_bytes()
    data = json.loads(raw)
    source = data['records']
    ref = source[data['reference_record']]
    reference = pattern(ordered(ref), group_lookup(ref))
    cohort = [r for r in source.values() if r['okr_id'] and r['pendants'] - r['missing_values'] >= MIN_KNOWN]
    windows = {r['key']: dict(record_windows(r)) for r in cohort}
    eligible = {key: items for key, items in windows.items() if items}
    # Keep all record slots of a QU in the same split.
    units = sorted({source[key]['quipu_id'] for key in eligible})
    Random(SEED).shuffle(units)
    train_units = set(units[::2])
    train_windows = {key: rows for key, rows in eligible.items() if source[key]['quipu_id'] in train_units}
    test_windows = {key: rows for key, rows in eligible.items() if source[key]['quipu_id'] not in train_units}
    train, test = challenges(reference, train_windows, SEED + 1), challenges(reference, test_windows, SEED + 2)
    choices = [PLAN, NUMERIC, *(tuple(n / 4 for n in vector)
                              for vector in product(range(5), repeat=3) if sum(vector) == 4)]
    trained = max(choices, key=lambda weights: (
        (m := benchmark(train, weights))['top_1'], m['top_5'], m['mean_reciprocal_rank'],
    ))
    methods = {name: dict(weights=weights, train=benchmark(train, weights), test=benchmark(test, weights))
               for name, weights in [('numeric', NUMERIC), ('plan', PLAN), ('trained', trained)]}

    ordered_hits = []
    for key, items in eligible.items():
        views = [(first, candidate, signals(candidate, reference)) for first, candidate in items.items()]
        first, candidate, parts = max(views, key=lambda view: (blend(view[2], trained), -view[0]))
        score = blend(parts, trained)
        record = source[key]
        cords = [c['cord_id'] for c in ordered(record) if first <= c['recorded_order'] < first + WIDTH]
        ordered_hits.append(dict(record=key, kh=record['okr_id'], score=score, signals=parts, first=first,
                                 last=first + WIDTH - 1, known=sum(value is not None for value in candidate[1]),
                                 cord_ids=cords))
    ordered_hits.sort(key=lambda row: (-row['score'], row['record']))
    best_per_qu = {}
    for row in ordered_hits:
        best_per_qu.setdefault(source[row['record']]['quipu_id'], row)
    candidates = list(best_per_qu.values())[:5]
    recipes = alternative_recipes(reference)
    for row in candidates:
        patterns = eligible[row['record']].values()
        alternative_maxima = [max(blend(signals(candidate, recipe), trained) for candidate in patterns)
                              for recipe in recipes]
        row['control_at_least'] = sum(alt >= row['score'] - 1e-12 for alt in alternative_maxima)
    report = dict(schema_version=1, input_sha256=hashlib.sha256(raw).hexdigest(), revision=data['parameters']['revision'],
                  seed=SEED, window_width=WIDTH, minimum_known=MIN_KNOWN, masked_values=MASKED,
                  cohort=len(cohort), eligible_records=len(eligible), train_qu=len(train_units),
                  test_qu=len(units) - len(train_units), distractors=min(30, len(test_windows)) - 1,
                  trained_weights=trained, alternatives=len(recipes), methods=methods,
                  candidates=candidates)
    write_json(OUTPUT / 'rank-experiment.json', report, pretty=True)
    print({k: report[k] for k in ('cohort', 'eligible_records', 'train_qu', 'test_qu', 'distractors', 'methods')})
    for candidate in report['candidates']:
        print({k: v for k, v in candidate.items() if k != 'cord_ids'})


if __name__ == '__main__':
    run()
