"""Compare documentary anchors with observable corpus structures."""

import hashlib
import json
from collections import Counter, defaultdict
from contextlib import closing
from itertools import product
from math import gcd, sqrt
from pathlib import Path
from random import Random

from run import OUTPUT, SOURCE, connect, write_json
from validate_patterns import monte_carlo


SEED = 1670
PERMUTATIONS = 999


def ordered(record):
    return sorted((c for c in record['cords'] if c['okr_level'] == 1),
                  key=lambda c: (c['recorded_order'], c['cord_id']))


def color_runs(cords):
    runs = []
    counts = Counter(c['recorded_order'] for c in cords)
    last_order = None
    previous = None
    for cord in cords:
        order = cord['recorded_order']
        color = cord['color_pattern'] if cord['color_status'] == 'complete' and counts[order] == 1 else None
        if color is not None and color == previous and order == last_order + 1:
            runs[-1].append(cord)
        elif color is not None:
            runs.append([cord])
        previous, last_order = color, order
    return runs


def attachment_lookup():
    output = {}
    with closing(connect(SOURCE / 'large/quipus.sqlite')) as large:
        for namespace in ('okr', 'as1_as9'):
            sql = f'''SELECT r.quipu_id, r.record_index, t.CORD_ID, t.ATTACHMENT_TYPE
                      FROM source_record r JOIN {namespace}_cord t ON r.okr_quipu_id=t.KHIPU_ID
                           AND r.quipu_id=t.quipu_id WHERE r.source=?'''
            for quipu, index, cord, side in large.execute(sql, (namespace,)):
                key = (f'{quipu}:{index}', f'{namespace}:cord:{cord}')
                if key in output and output[key] != side:
                    output[key] = None
                else:
                    output[key] = side
    return output


def record_rotation_control(rows, observed):
    # Keep the relationships between runs within a record fixed under the null.
    positions = [tuple(counts.get(i, 0) for i in range(1, 7)) for counts in rows]
    rotations = [[row[i:] + row[:i] for i in range(6)] for row in positions]
    total = 6 ** len(rotations)
    at_least_observed = sum(max(map(sum, zip(*configuration))) >= observed
                            for configuration in product(*rotations))
    return dict(configurations=total, at_least_observed=at_least_observed,
                p_upper=at_least_observed / total)


def santa_study(records, anchors, attachment):
    ids = set(anchors['records'])
    results = []
    outside = Counter()
    for record in records:
        cords = ordered(record)
        if not cords:
            continue
        six = [run for run in color_runs(cords) if len(run) == 6]
        color_known = sum(c['color_status'] == 'complete' and bool(c['color_pattern']) for c in cords)
        counts = Counter(attachment.get((record['key'], c['cord_id'])) or 'unknown' for c in cords)
        maxima = Counter()
        for run in six:
            values = [c['total_value'] for c in run]
            if None not in values and values.count(max(values)) == 1:
                maxima[values.index(max(values)) + 1] += 1
        groups = [g for g in record['groups'] if not g['issues'] and g['size'] == 6]
        group_ids = {tuple(g['cord_ids']) for g in groups}
        row = dict(kh=record['okr_id'], record=record['key'], provenance=record['provenance'],
                   pendants=len(cords), complete_colors=color_known, catalog_six=len(groups), color_six=len(six),
                   matched_boundaries=sum(tuple(c['cord_id'] for c in run) in group_ids for run in six),
                   color_six_share=len(six) * 6 / color_known if color_known else 0,
                   attachment=dict(counts), unique_maximum_positions=maxima)
        if record['okr_id'] in ids:
            row['runs'] = [dict(orders=[c['recorded_order'] for c in run], color=run[0]['color_pattern'],
                                cord_ids=[c['cord_id'] for c in run],
                                values=[c['total_value'] for c in run],
                                sides=[attachment.get((record['key'], c['cord_id'])) for c in run],
                                recorded_group=tuple(c['cord_id'] for c in run) in group_ids) for run in six]
        else:
            outside.update(maxima)
        results.append(row)
    santa = [r for r in results if r['kh'] in ids]
    assert len(santa) == len(ids)
    # Compare with all equally long records whose color coverage is sufficient for this task.
    ranked = sorted((r for r in results if r['pendants'] >= 50 and r['complete_colors'] >= 0.8 * r['pendants']),
                    key=lambda r: (-r['color_six_share'], r['kh']))
    for row in santa:
        row['comparison_rank'] = (1 + sum(r['color_six_share'] > row['color_six_share'] for r in ranked)
                                  if row in ranked else None)
    observed = Counter()
    for row in santa:
        observed.update(row['unique_maximum_positions'])
    rng = Random(SEED + 2)
    null = [max(Counter(rng.randint(1, 6) for _ in range(observed.total())).values(), default=0)
            for _ in range(PERMUTATIONS)]
    observed_peak = max(observed.values())
    max_control = monte_carlo(observed_peak, null)
    rotations = record_rotation_control([r['unique_maximum_positions'] for r in santa], observed_peak)
    return dict(santa=santa, compared_records=len(ranked), top=ranked[:15],
                maximum_position_study=dict(santa=observed, outside_santa=outside, control=max_control,
                                            record_rotation=rotations, seed=SEED + 2,
                                            fully_observed_unique_max_only=True),
                totals={k: sum(r[k] for r in santa) for k in ('pendants', 'catalog_six', 'color_six', 'matched_boundaries')})


def scale_signature(values):
    divisor = gcd(*values)
    return tuple(v // divisor for v in values) if divisor else tuple(values)


def normalized_counts(counts):
    norm = sqrt(sum(value * value for value in counts.values()))
    return {key: value / norm for key, value in counts.items() if norm}


def provenance_study(records, attachment):
    """Check whether the material features retrieve recorded provenances across museums."""
    possible = [r for r in records if r['provenance'] and r['museum'] and r['pendants'] >= 10]
    museums = defaultdict(set)
    counts = Counter(r['provenance'] for r in possible)
    for r in possible:
        museums[r['provenance']].add(r['museum'])
    sites = sorted(site for site, n in counts.items() if n >= 10 and len(museums[site]) >= 3)
    cohort = [r for r in possible if r['provenance'] in sites]
    groups = defaultdict(list)
    for i, r in enumerate(cohort):
        groups[r['museum']].append(i)
    labels = [r['provenance'] for r in cohort]
    allowed = [[j for j, other in enumerate(cohort) if r['museum'] != other['museum']] for r in cohort]
    views = defaultdict(list)
    for r in cohort:
        cords = ordered(r)
        color = [c['color_pattern'] if c['color_status'] == 'complete' else None for c in cords]
        ordinals = Counter(c['recorded_order'] for c in cords)
        palette = Counter(('color', col) for col in color if col)
        sequence = Counter(('transition', a, b) for i, (a, b) in enumerate(zip(color, color[1:])) if a and b
                           and cords[i + 1]['recorded_order'] == cords[i]['recorded_order'] + 1
                           and ordinals[cords[i]['recorded_order']] == ordinals[cords[i + 1]['recorded_order']] == 1)
        layout = Counter(('group_size', min(g['size'], 12)) for g in r['groups'] if not g['issues'])
        for c in r['cords']:
            layout[('level', c['okr_level'])] += 1
        for c in cords:
            side = attachment.get((r['key'], c['cord_id']))
            if side in ('R', 'V', 'H'):
                layout[('side', side)] += 1
        for model, features in [('palette', palette), ('transitions', sequence), ('layout_attachment', layout)]:
            views[model].append(normalized_counts(features))

    def accuracy(matrix, assignment):
        hit = Counter()
        for i, indexes in enumerate(allowed):
            sums = Counter()
            frequencies = Counter()
            for j in indexes:
                site = assignment[j]
                sums[site] += matrix[i][j]
                frequencies[site] += 1
            selected = max(frequencies, key=lambda site: (sums[site] / frequencies[site], frequencies[site], site))
            hit[assignment[i]] += selected == assignment[i]
        return sum(hit[k] / counts[k] for k in sites) / len(sites), dict(hit)

    results = {}
    for name, features in views.items():
        matrix = [[sum(value * b.get(key, 0) for key, value in a.items()) for b in features] for a in features]
        observed, recalls = accuracy(matrix, labels)
        results[name] = dict(balanced_accuracy=observed, correct_by_provenance=recalls)
        if name == 'transitions':
            rng = Random(SEED + 1)
            null = []
            for _ in range(199):
                assignment = labels.copy()
                for indices in groups.values():
                    choices = [labels[i] for i in indices]
                    rng.shuffle(choices)
                    for index, choice in zip(indices, choices):
                        assignment[index] = choice
                null.append(accuracy(matrix, assignment)[0])
            results[name]['within_museum_label_control'] = monte_carlo(observed, null)
    zeros = [[0] * len(cohort)] * len(cohort)
    baseline, baseline_hits = accuracy(zeros, labels)
    return dict(records=len(cohort), museums=len(groups), sites={site: counts[site] for site in sites},
                majority_baseline=baseline, majority_correct_by_provenance=baseline_hits, methods=results,
                permutations=199, seed=SEED + 1)


def sequence_study(records, anchors):
    targets = {name: tuple(anchors[name]) for name in ('extractors', 'extractors_and_weavers')}
    examples = {name: [] for name in targets}
    eligible = Counter()
    windows_by_record = []
    for record in records:
        lookup = {c['cord_id']: c for c in ordered(record)}
        fixed_groups = []
        for group in record['groups']:
            if group['issues'] or group['size'] < 4:
                continue
            members = [lookup[k] for k in group['cord_ids']]
            values = [c['total_value'] for c in members]
            for name, target in targets.items():
                for i in range(len(values) - len(target) + 1):
                    observed = values[i:i + len(target)]
                    if None in observed:
                        eligible[f'{name}_incomplete'] += 1
                        continue
                    eligible[f'{name}_complete'] += 1
                    if scale_signature(observed) == scale_signature(target):
                        examples[name].append(dict(kh=record['okr_id'], record=record['key'],
                                                   group=group['number'], values=observed,
                                                   orders=[c['recorded_order'] for c in members[i:i + len(target)]],
                                                   cord_ids=group['cord_ids'][i:i + len(target)],
                                                   exact=tuple(observed) == target))
            if any(None not in values[i:i + 4] for i in range(len(values) - 3)):
                fixed_groups.append(values)
        if fixed_groups:
            # Shuffle all observed level-one values of the record, not just eligible groups.
            selected = [v for group in fixed_groups for v in group if v is not None]
            remaining = Counter(c['total_value'] for c in lookup.values() if c['total_value'] is not None)
            remaining.subtract(selected)
            pools = selected + list(remaining.elements())
            assert len(pools) == sum(c['total_value'] is not None for c in lookup.values())
            slots = []
            offset = 0
            for group in fixed_groups:
                indices = []
                for value in group:
                    indices.append(None if value is None else offset)
                    offset += value is not None
                for i in range(len(group) - 3):
                    four = indices[i:i + 4]
                    if None not in four:
                        slots.append(tuple(four))
            windows_by_record.append((pools, slots))
    rng = Random(SEED)
    counts = []
    for _ in range(PERMUTATIONS):
        matches = 0
        for pool, windows in windows_by_record:
            rng.shuffle(pool)
            matches += sum(pool[a] == pool[c] and pool[b] == pool[d] and pool[b] > 0
                           and pool[a] == 2 * pool[b] for a, b, c, d in windows)
        counts.append(matches)
    return dict(eligible=eligible, matches=examples, extractor_order_control=monte_carlo(len(examples['extractors']), counts))


def main():
    raw = (OUTPUT / 'visual-search.json').read_bytes()
    source = json.loads(raw)
    anchors = json.loads(Path(__file__).with_name('text_anchors.json').read_bytes())
    records = [r for r in source['records'].values() if r['okr_id']]
    chucuyto = anchors['chucuyto']
    assert sum(chucuyto['clothing_received_components']) == chucuyto['clothing_received_total']
    angaraes = {name: [sum(r[column] for r in rows) for column in (1, 2)]
                for name, rows in anchors['angaraes']['groups'].items()}
    assert list(angaraes.values()) == [[99, 54], [82, 43]]
    attachment = attachment_lookup()
    santa = santa_study(records, anchors['santa'], attachment)
    print('Santa', santa['totals'], 'comparison cohort', santa['compared_records'], flush=True)
    huanuco = sequence_study(records, anchors['huanuco'])
    reference = source['records'][source['reference_record']]
    passage = [c for c in ordered(reference) if 7 <= c['recorded_order'] <= 12]
    assert [c['total_value'] for c in passage] == anchors['huanuco']['extractors_and_weavers']
    huanuco['reference'] = dict(record=reference['key'], orders=[c['recorded_order'] for c in passage],
                                values=[c['total_value'] for c in passage], cord_ids=[c['cord_id'] for c in passage])
    report = dict(schema_version=1, input_sha256=hashlib.sha256(raw).hexdigest(),
                  revision=source['parameters']['revision'], record_slots=len(records), seed=SEED,
                  permutations=PERMUTATIONS, sources=anchors, santa=santa, huanuco=huanuco,
                  provenance=provenance_study(records, attachment),
                  arithmetic=dict(angaraes=angaraes, chucuyto_received=chucuyto['clothing_received_total'],
                                  chucuyto_charged=chucuyto['clothing_charged_in_books']))
    write_json(OUTPUT / 'documentary-patterns.json', report, pretty=True)
    print('Huánuco', huanuco['eligible'], {k: len(v) for k, v in huanuco['matches'].items()},
          huanuco['extractor_order_control'], flush=True)


if __name__ == '__main__':
    main()
