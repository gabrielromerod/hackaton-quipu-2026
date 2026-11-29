"""Find ordered pendant–subsidiary structures like Huánuco #3 and #4."""

import hashlib
import json
from collections import Counter, defaultdict
from random import Random

from run import OUTPUT, write_json
from validate_patterns import monte_carlo


TOLERANCE = 0.02


def branch_features(values):
    a, x, b, y = values
    if any(v is None for v in values) or a <= 0 or b <= 0:
        return None
    return (a / (a + b), x / a, y / b)


def record_pairs(record):
    cords = record['cords']
    children = defaultdict(list)
    for cord in cords:
        if cord['parent_cord_id']:
            children[cord['parent_cord_id']].append(cord)
    roots = sorted((c for c in cords if c['okr_level'] == 1),
                   key=lambda c: (c['recorded_order'], c['cord_id']))
    order_count = Counter(c['recorded_order'] for c in roots)
    for a, b in zip(roots, roots[1:]):
        first, second = a['recorded_order'], b['recorded_order']
        if second != first + 1 or order_count[first] != 1 or order_count[second] != 1:
            continue
        left, right = children[a['cord_id']], children[b['cord_id']]
        if len(left) != 1 or len(right) != 1:
            continue
        x, y = left[0], right[0]
        if x['okr_level'] == y['okr_level'] == 2 and not children[x['cord_id']] and not children[y['cord_id']]:
            yield (a, x, b, y)


def branch_evidence(record, target):
    for cords in record_pairs(record):
        values = [cord['total_value'] for cord in cords]
        features = branch_features(values)
        errors = [abs(a - b) for a, b in zip(features, target)] if features else None
        yield dict(record=record['key'], kh=record['okr_id'], alias=record['alias'],
                   orders=[cords[0]['recorded_order'], cords[2]['recorded_order']],
                   cord_ids=[c['cord_id'] for c in cords], values=values, features=features,
                   colors=[c['color_pattern'] if c['color_status'] == 'complete' else None for c in cords],
                   distance=max(errors) if errors else None, errors=errors)


def subtotal_control(records):
    pools = defaultdict(list)
    for record in records:
        children = defaultdict(list)
        for cord in record['cords']:
            if cord['okr_level'] == 2 and cord['parent_cord_id']:
                children[cord['parent_cord_id']].append(cord)
        for cord in record['cords']:
            branch = children[cord['cord_id']]
            if cord['okr_level'] != 1 or len(branch) < 2 or cord['total_value'] is None:
                continue
            values = [c['total_value'] for c in branch]
            if None not in values:
                pools[record['key'], len(branch)].append((cord['total_value'], sum(values), record['okr_id'],
                                                          cord['recorded_order'], values, record['key'], cord['cord_id']))
    eligible = sum(map(len, pools.values()))
    examples = [row for pool in pools.values() for row in pool if row[0] == row[1]]
    variable = [pool for pool in pools.values() if len({row[1] for row in pool}) > 1]
    observed = sum(row[0] == row[1] for pool in variable for row in pool)
    rng = Random(1550)
    null = []
    for _ in range(999):
        count = 0
        for pool in variable:
            totals = [row[1] for row in pool]
            rng.shuffle(totals)
            count += sum(row[0] == total for row, total in zip(pool, totals))
        null.append(count)
    return dict(eligible=eligible, observed_matches=len(examples),
                permutable=sum(map(len, variable)), seed=1550, control=monte_carlo(observed, null),
                examples=[dict(parent=row[0], kh=row[2], order=row[3], children=row[4], record=row[5], cord_id=row[6])
                          for row in examples[:12]])


def run():
    raw = (OUTPUT / 'visual-search.json').read_bytes()
    data = json.loads(raw)
    ref = data['records'][data['reference_record']]
    reference_pair, = record_pairs(ref)
    reference_values = [c['total_value'] for c in reference_pair]
    assert reference_values == [150, 10, 150, 20]
    target = branch_features(reference_values)
    rows = [row for record in data['records'].values() if record['okr_id'] for row in branch_evidence(record, target)]
    ranked = sorted((row for row in rows if row['distance'] is not None),
                    key=lambda row: (row['distance'], row['record'], row['orders']))
    complete_colors = [r for r in ranked if all(r['colors'])]
    sensitivity = {str(round(t * 100)): sum(r['distance'] <= t for r in ranked) for t in (.01, .02, .04)}
    pairs_by_record = defaultdict(list)
    for row in ranked:
        pairs_by_record[row['record']].append(row)
    pools = []
    for pairs in pairs_by_record.values():
        mapping = {row['cord_ids'][i]: row['values'][i] for row in pairs for i in (1, 3)}
        tested = [(row['values'][0], row['values'][2], row['cord_ids'][1], row['cord_ids'][3]) for row in pairs
                  if abs(row['features'][0] - target[0]) <= TOLERANCE]
        if tested:
            pools.append((mapping, tested))
    rng = Random(1549)
    shuffled_counts = []
    for _ in range(999):
        hits = 0
        for mapping, pairs in pools:
            values = list(mapping.values())
            rng.shuffle(values)
            shuffled = dict(zip(mapping, values))
            hits += sum(abs(shuffled[x] / a - target[1]) <= TOLERANCE and
                        abs(shuffled[y] / b - target[2]) <= TOLERANCE for a, b, x, y in pairs)
        shuffled_counts.append(hits)
    output = dict(schema_version=1, input_sha256=hashlib.sha256(raw).hexdigest(),
                  revision=data['parameters']['revision'], reference=next(branch_evidence(ref, target)),
                  tolerance=TOLERANCE, structural_pairs=len(rows), structural_records=len({r['record'] for r in rows}),
                  incomplete_pairs=len(rows) - len(ranked), numeric_pairs=len(ranked),
                  numeric_records=len({r['record'] for r in ranked}), threshold_counts_pp=sensitivity,
                  permutation_seed=1549, permutations=999,
                  child_value_control=monte_carlo(sensitivity['2'], shuffled_counts),
                  subsidiary_subtotals=subtotal_control(r for r in data['records'].values() if r['okr_id']),
                  exact_value_patterns=sum(r['values'] == reference_values for r in ranked),
                  complete_color_pairs=len(complete_colors),
                  same_color_roles=sum(a == b and x == y and a != x for a, x, b, y in
                                       (r['colors'] for r in complete_colors)),
                  top=ranked[:12])
    write_json(OUTPUT / 'branch-similarity.json', output, pretty=True)
    print({k: v for k, v in output.items() if k not in ('reference', 'top')})
    for row in output['top'][:4]:
        print(row['kh'], row['orders'], row['values'], row['distance'])


if __name__ == '__main__':
    run()
