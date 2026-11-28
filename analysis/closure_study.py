"""Test ordered opening and closing colors with prespecified relaxations."""

import hashlib
import json
from collections import Counter
from random import Random

from documentary_patterns import ordered
from retrieval import color
from run import OUTPUT, write_json
from validate_patterns import monte_carlo


VARIANTS = ('singleton_end', 'any_end_pair', 'last_four')
FOLLOWUPS = ('near_end_top', 'interior_boundary')
PERMUTATIONS = 999
SEED = 1681


def comparisons(record):
    cords = ordered(record)
    groups = record['groups']
    if len(cords) < 4 or not groups or groups[0]['issues'] or groups[0]['size'] < 2:
        return cords, {}
    counts = Counter(c['recorded_order'] for c in cords)

    def valid(i):
        a, b = (cords[j]['recorded_order'] for j in (i, i + 1))
        return a + 1 == b and counts[a] == counts[b] == 1

    if not valid(0):
        return cords, {}
    final_children = [i for i in range(max(2, len(cords) - 4), len(cords) - 1) if valid(i)]
    end = len(cords) - 2
    singletons = len(groups) >= 3 and all(g['size'] == 1 and not g['issues'] for g in groups[-2:])
    top_pairs = [i for i in range(max(2, len(cords) - 8), len(cords) - 1)
                 if valid(i) and any(c['okr_classification'] == 'T' for c in cords[i:i + 2])]
    boundaries = {left['last_order'] for left, right in zip(groups, groups[1:])
                  if not left['issues'] and not right['issues'] and left['last_order'] + 1 == right['first_order']}
    interior = [i for i in range(2, len(cords) - 5) if valid(i) and cords[i]['recorded_order'] in boundaries]
    return cords, dict(singleton_end=[end] if singletons and end in final_children else [],
                       any_end_pair=[end] if end in final_children else [], last_four=final_children,
                       near_end_top=top_pairs, interior_boundary=interior)


def matched_edges(colors, endings):
    a, b = colors[0], colors[1]
    if not a or not b or a == b:
        return []
    return [i for i in endings if colors[i] == a and colors[i + 1] == b]


def evidence(record, cords, endings):
    colors = list(map(color, cords))
    matches = matched_edges(colors, endings)
    evaluable = any(colors[i] and colors[i + 1] for i in endings)
    if not colors[0] or not colors[1]:
        status = 'uncertain'
    elif colors[0] == colors[1]:
        status = 'opening_same'
    elif matches:
        status = 'match'
    else:
        status = 'outside' if evaluable else 'uncertain'
    examples = []
    for i in matches:
        keys = (0, 1, i, i + 1)
        values = [cords[j]['total_value'] for j in keys]
        paired_equality = all(v is not None and v > 0 for v in values) and values[0] == values[1] and values[2] == values[3]
        examples.append(dict(record=record['key'], kh=record['okr_id'], paired_equality=paired_equality,
                             exact_values=None not in values and values[:2] == values[2:], values=values,
                             orders=[cords[j]['recorded_order'] for j in keys], colors=[colors[j] for j in keys],
                             cord_ids=[cords[j]['cord_id'] for j in keys]))
    return status, examples


def study(records, selected, seed):
    states = {variant: Counter() for variant in selected}
    hits = {variant: [] for variant in selected}
    inputs = []
    for record in records:
        cords, candidates = comparisons(record)
        variants = {v: candidates.get(v, []) for v in selected}
        if not any(variants.values()):
            continue
        for variant, endings in variants.items():
            if endings:
                status, found = evidence(record, cords, endings)
                states[variant][status] += 1
                hits[variant].extend(found)
        colors = list(map(color, cords))
        if not colors[0] or not colors[1]:
            continue
        usable = {v: [i for i in ends if colors[i] and colors[i + 1]] for v, ends in variants.items()}
        relevant = sorted({0, 1, *(j for ends in usable.values() for i in ends for j in (i, i + 1))})
        lookup = {index: slot for slot, index in enumerate(relevant)}
        pairs = [[(lookup[i], lookup[i + 1]) for i in usable[variant]] for variant in selected]
        inputs.append(([c for c in colors if c], len(relevant), pairs))
    null = [[] for _ in selected]
    rng = Random(seed)
    for _ in range(PERMUTATIONS):
        totals = [0] * len(selected)
        for palette, n, pairs in inputs:
            sample = rng.sample(palette, n)
            if sample[0] == sample[1]:
                continue
            for i, variant in enumerate(pairs):
                totals[i] += any(sample[a] == sample[0] and sample[b] == sample[1] for a, b in variant)
        for counts, total in zip(null, totals):
            counts.append(total)
    results = {}
    for variant, counts in zip(selected, null):
        control = monte_carlo(states[variant]['match'], counts)
        results[variant] = dict(states=states[variant], tested_shape=sum(states[variant].values()),
                                matches=hits[variant], control=control,
                                adjusted_p_upper=min(1, len(selected) * control['p_upper']))
        print(variant, dict(states[variant]), control['null_mean'], control['p_upper'])
    return results


def run():
    raw = (OUTPUT / 'visual-search.json').read_bytes()
    data = json.loads(raw)
    records = [r for r in data['records'].values() if r['okr_id']]
    reference_record = data['records'][data['reference_record']]
    cords, variants = comparisons(reference_record)
    _, found = evidence(reference_record, cords, variants['singleton_end'])
    reference, = found
    assert reference['values'] == [400, 400, 500, 500]
    report = dict(schema_version=1, input_sha256=hashlib.sha256(raw).hexdigest(),
                  revision=data['parameters']['revision'], seed=SEED, permutations=PERMUTATIONS,
                  records=len(records), reference=reference, variants=study(records, VARIANTS, SEED),
                  followup_seed=SEED + 1, followups=study(records, FOLLOWUPS, SEED + 1))
    write_json(OUTPUT / 'closure-study.json', report, pretty=True)


if __name__ == '__main__':
    run()
