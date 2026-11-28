"""Corpus-level order controls and descriptive associations."""

from collections import Counter
from math import sqrt
from random import Random
from statistics import mean

from huanuco import (FULL_BALANCE_TOLERANCE, FULL_TOLERANCE, PAIR_TOLERANCE,
                     PAIR_TARGETS, PAIR_TOLERANCES, full_error, pair_error)
from retrieval import color, ordered_neighbors


def ranks(values):
    order = sorted(range(len(values)), key=values.__getitem__)
    output = [0.0] * len(order)
    start = 0
    while start < len(order):
        end = start + 1
        while end < len(order) and values[order[start]] == values[order[end]]:
            end += 1
        for i in order[start:end]:
            output[i] = (start + end - 1) / 2
        start = end
    return output


def spearman(pairs):
    if len(pairs) < 2:
        return dict(n=len(pairs), rho=None)
    x, y = map(ranks, zip(*pairs))
    center = (len(x) - 1) / 2
    x, y = ([v - center for v in axis] for axis in (x, y))
    norm = sqrt(sum(v * v for v in x) * sum(v * v for v in y))
    return dict(n=len(pairs), rho=sum(a * b for a, b in zip(x, y)) / norm if norm else None)


def monte_carlo(observed, distribution):
    ordered = sorted(distribution)
    n = len(ordered)
    return dict(observed=observed, null_mean=mean(ordered), null_min=ordered[0], null_max=ordered[-1],
                null_p025=ordered[int((n - 1) * 0.025)], null_p975=ordered[int((n - 1) * 0.975)],
                p_upper=(1 + sum(v >= observed for v in ordered)) / (n + 1),
                p_lower=(1 + sum(v <= observed for v in ordered)) / (n + 1))


def numeric_controls(records, repetitions, seed):
    inputs = []
    topological = Counter()
    half_width = (max(PAIR_TARGETS.values()) - min(PAIR_TARGETS.values())) / 2 + PAIR_TOLERANCE
    placebo = {'balanced_50': (0.5 - half_width, 0.5 + half_width),
               'asymmetric_70': (0.7 - half_width, 0.7 + half_width)}
    for record in records:
        groups = record['groups']
        pairs = [tuple(p['groups']) for p in record['pair_windows']]
        full = [tuple(p['groups']) for p in record['full_windows']]
        topological.update(pair_windows=len(pairs), full_windows=len(full),
                           pair_records=bool(pairs), full_records=bool(full))
        complete_pairs = [p for p in pairs if all(groups[i]['total'] is not None for i in p)]
        complete_full = [p for p in full if all(groups[i]['total'] is not None for i in p)]
        topological.update(complete_pair_windows=len(complete_pairs), complete_full_windows=len(complete_full),
                           complete_pair_records=bool(complete_pairs), complete_full_records=bool(complete_full))
        if not complete_pairs and not complete_full:
            continue
        values, slots, strata = [], [], {}
        used_groups = set(i for window in complete_pairs + complete_full for i in window)
        for i, group in enumerate(groups):
            for cord in group['cords']:
                if cord['total_value'] is not None:
                    stratum = (cord['color_status'], color(cord))
                    strata.setdefault(stratum, []).append(len(values))
                    values.append(cord['total_value'])
                    slots.append(i if i in used_groups else -1)
        strata = [indices for indices in strata.values() if len(indices) > 1]
        inputs.append((values, slots, complete_pairs, complete_full, len(groups), strata))

    def count(randomizer=None, stratified=False):
        result = Counter()
        for values, slots, pairs, full, group_count, strata in inputs:
            if randomizer:
                original = values
                values = original.copy()
                if stratified:
                    for indices in strata:
                        pool = [original[i] for i in indices]
                        randomizer.shuffle(pool)
                        for i, value in zip(indices, pool):
                            values[i] = value
                else:
                    randomizer.shuffle(values)
            totals = [0] * group_count
            for value, slot in zip(values, slots):
                if slot >= 0:
                    totals[slot] += value
            pair_counts = Counter()
            for a, b in pairs:
                error = pair_error(totals[a], totals[b])
                if error is not None:
                    share = totals[a] / (totals[a] + totals[b])
                    pair_counts['evaluable_pairs'] += 1
                    for tolerance in PAIR_TOLERANCES:
                        if error <= tolerance:
                            pair_counts[f'pair_{tolerance:.2f}'] += 1
                    for name, (low, high) in placebo.items():
                        if low <= share <= high:
                            pair_counts[name] += 1
            hits = sum(any(error <= FULL_TOLERANCE and balance <= FULL_BALANCE_TOLERANCE
                           for error, balance in (full_error([totals[i] for i in window]) or {}).values())
                       for window in full)
            pair_counts['full'] = hits
            for name, amount in pair_counts.items():
                result[f'{name}_windows'] += amount
                result[f'{name}_records'] += bool(amount)
        return result

    observed = count()
    assert observed[f'pair_{PAIR_TOLERANCE:.2f}_windows'] == sum(
        w['status'] == 'match' for r in records for w in r['pair_windows'])
    assert observed['full_windows'] == sum(w['status'] == 'match' for r in records for w in r['full_windows'])
    names = [f'pair_{threshold:.2f}' for threshold in PAIR_TOLERANCES] + ['full', *placebo]

    def compare(randomizer, bands, stratified=False):
        null = [count(randomizer, stratified) for _ in range(repetitions)]
        return {f'{name}_{unit}': monte_carlo(observed[f'{name}_{unit}'],
                                             [run[f'{name}_{unit}'] for run in null])
                for name in bands for unit in ('windows', 'records')}

    comparisons = compare(Random(seed), names)
    color_conditional = compare(Random(seed + 2), [f'pair_{PAIR_TOLERANCE:.2f}', 'full', 'balanced_50'], True)
    return dict(eligibility=dict(topological), evaluable_windows=observed['evaluable_pairs_windows'],
                evaluable_records=observed['evaluable_pairs_records'], placebo_share_ranges=placebo,
                comparisons=comparisons, color_conditional=color_conditional)


def associations(records, repetitions, seed):
    rng = Random(seed)
    color_rows = []
    counts = Counter()
    metrics = {'record_size_value_coverage': [], 'group_size_spacing': [],
               'group_size_color_purity': [], 'group_value_coverage_color_coverage': []}
    for record in records:
        groups = record['groups']
        cords = [cord for group in groups for cord in group['cords']]
        if cords:
            metrics['record_size_value_coverage'].append(
                (len(cords), sum(c['total_value'] is not None for c in cords) / len(cords)))
        valid_groups = {c['cord_id']: group['index'] for group in groups if not group['issues']
                        for c in group['cords']}
        for group in groups:
            if group['issues']:
                continue
            if group['spacing_status'] == 'available' and group['index'] < len(groups) - 1:
                metrics['group_size_spacing'].append((group['size'], group['spacing_cm']))
            complete = [color(c) for c in group['cords'] if color(c)]
            if len(complete) >= 2:
                purity = Counter(complete).most_common(1)[0][1] / len(complete)
                metrics['group_size_color_purity'].append((group['size'], purity))
            metrics['group_value_coverage_color_coverage'].append(
                (group['known_values'] / group['size'], group['complete_colors'] / group['size']))
        color_slots = {c['cord_id']: slot for slot, c in enumerate(c for c in cords if color(c))}
        expressions = [color(c) for c in cords if color(c)]
        edges = []
        for a, b in ordered_neighbors(cords):
            p, q = a['cord_id'], b['cord_id']
            if p not in valid_groups or q not in valid_groups or p not in color_slots or q not in color_slots:
                continue
            inside = valid_groups[p] == valid_groups[q]
            x, y = color_slots[p], color_slots[q]
            edges.append((x, y, inside))
            same = expressions[x] == expressions[y]
            counts['within_edges' if inside else 'boundary_edges'] += 1
            counts['within_same' if inside else 'boundary_same'] += same
            if inside and a['total_value'] is not None and b['total_value'] is not None:
                counts['equal_color_known_values' if same else 'different_color_known_values'] += 1
                counts['equal_color_equal_values' if same else 'different_color_equal_values'] += (
                    a['total_value'] == b['total_value'])
        if edges:
            color_rows.append((expressions, edges))

    def color_difference(within, boundary):
        return within / counts['within_edges'] - boundary / counts['boundary_edges']

    def shuffle_colors():
        within, boundary = 0, 0
        for original, edges in color_rows:
            expressions = original.copy()
            rng.shuffle(expressions)
            for a, b, inside in edges:
                if expressions[a] == expressions[b]:
                    within += inside
                    boundary += not inside
        return color_difference(within, boundary)

    observed = color_difference(counts['within_same'], counts['boundary_same'])
    return dict(spearman={name: spearman(values) for name, values in metrics.items()},
                color_edges=dict(counts), color_within_minus_boundary=monte_carlo(
                    observed, [shuffle_colors() for _ in range(repetitions)]))
