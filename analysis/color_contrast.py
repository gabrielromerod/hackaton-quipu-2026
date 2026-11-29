"""Measure the minimum display palette that preserves recorded color changes."""

import hashlib
import json
from collections import Counter
from random import Random
from statistics import median

from documentary_patterns import ordered
from reconstruction.colors import parse_expression
from retrieval import color, ordered_neighbors
from run import OUTPUT, write_json
from validate_patterns import monte_carlo


SEED = 1673
PERMUTATIONS = 199
MIN_EDGES = 20


def contrast_graph(expressions, edges):
    adjacency = {expression: set() for expression in expressions}
    for i, j in edges:
        a, b = expressions[i], expressions[j]
        if a != b:
            adjacency[a].add(b)
            adjacency[b].add(a)
    return adjacency


def two_class_palette(adjacency):
    assigned = {}
    for first in sorted(adjacency):
        if first in assigned:
            continue
        assigned[first] = 0
        stack = [first]
        while stack:
            node = stack.pop()
            for neighbor in adjacency[node]:
                if neighbor not in assigned:
                    assigned[neighbor] = 1 - assigned[node]
                    stack.append(neighbor)
                elif assigned[node] == assigned[neighbor]:
                    return None
    return assigned


def minimum_palette(adjacency):
    two = two_class_palette(adjacency)
    if two is not None:
        return two

    ordered_nodes = sorted(adjacency)
    assigned = {}

    def next_node():
        options = [(node, {assigned[n] for n in adjacency[node] if n in assigned})
                   for node in ordered_nodes if node not in assigned]
        return max(options, key=lambda choice: (len(choice[1]), len(adjacency[choice[0]]), choice[0]))

    # A greedy saturation ordering gives an upper bound before the exact search.
    while len(assigned) < len(adjacency):
        node, blocked = next_node()
        assigned[node] = next(i for i in range(len(blocked) + 1) if i not in blocked)
    best = assigned.copy()

    def feasible(limit, used):
        if len(assigned) == len(adjacency):
            return True
        node, blocked = next_node()
        for i in range(min(used + 1, limit)):
            if i in blocked:
                continue
            assigned[node] = i
            if feasible(limit, max(i + 1, used)):
                return True
            del assigned[node]
        return False

    for limit in range(3, classes(best)):
        assigned.clear()
        if feasible(limit, 0):
            return assigned
    return best


def classes(mapping):
    return len(set(mapping.values()))


def summarize(record):
    pendants = ordered(record)
    groups = {cord_id: group['source_group_id'] for group in record['groups'] if not group['issues']
              for cord_id in group['cord_ids']}
    known = [(cord['cord_id'], color(cord)) for cord in pendants if color(cord)]
    expressions = [expression for _, expression in known]
    indices = {cord_id: i for i, (cord_id, _) in enumerate(known)}
    edges, boundaries = [], []
    for a, b in ordered_neighbors(pendants):
        x, y = a['cord_id'], b['cord_id']
        if x in indices and y in indices:
            pair = (indices[x], indices[y])
            edges.append(pair)
            if x in groups and y in groups and groups[x] != groups[y]:
                boundaries.append(pair)
    mapping = minimum_palette(contrast_graph(expressions, edges))
    boundary_palette = minimum_palette(contrast_graph(expressions, boundaries))
    changed = sum(expressions[i] != expressions[j] for i, j in edges)
    boundary_changed = sum(expressions[i] != expressions[j] for i, j in boundaries)
    assert all((expressions[i] != expressions[j]) == (mapping[expressions[i]] != mapping[expressions[j]])
               for i, j in edges)
    return dict(kh=record['okr_id'], observed_expressions=len(mapping), minimum_classes=classes(mapping),
                boundary_classes=classes(boundary_palette), evaluated_edges=len(edges), observed_changes=changed,
                evaluated_boundaries=len(boundaries), observed_boundary_changes=boundary_changed,
                mapping=mapping), (expressions, edges)


def recorded_components(expressions, palette):
    components = set()
    for expression in expressions:
        parsed = parse_expression(expression, palette)
        if not parsed['resolved']:
            return None
        for interval in parsed['intervals']:
            codes = interval['components']
            if not codes or interval['mode'] == 'other' or (interval['mode'] == 'solid' and len(codes) != 1):
                return None
            components.update(code['code'] for code in codes)
    return sorted(components)


def run():
    raw = (OUTPUT / 'visual-search.json').read_bytes()
    data = json.loads(raw)
    palette = {code: dict(hex=entry['hex'], description=entry.get('name')) for code, entry in data['palette'].items()}
    results, control_inputs = {}, []
    for key, record in data['records'].items():
        row, inputs = summarize(record)
        if not row['observed_expressions']:
            continue
        row['recorded_components'] = recorded_components(row['mapping'], palette)
        results[key] = row
        if row['kh'] and row['evaluated_edges'] >= MIN_EDGES and row['observed_expressions'] >= 3:
            control_inputs.append((row, inputs))
    records = [row for row in results.values() if row['kh']]
    resolved = [row for row in records if row['recorded_components'] is not None]
    two_components = [row for row in resolved if len(row['recorded_components']) == 2]
    mixed_two = [row for row in two_components if row['observed_expressions'] > 2]
    observed = sum(row['minimum_classes'] <= 2 for row, _ in control_inputs)
    rng = Random(SEED)
    null = []
    for _ in range(PERMUTATIONS):
        eligible = 0
        for _, (expressions, edges) in control_inputs:
            permuted = expressions.copy()
            rng.shuffle(permuted)
            eligible += two_class_palette(contrast_graph(permuted, edges)) is not None
        null.append(eligible)
    report = dict(
        schema_version=1, input_sha256=hashlib.sha256(raw).hexdigest(), revision=data['parameters']['revision'],
        records=results,
        archaeological=dict(
            records=len(records),
            minimum_classes=Counter(row['minimum_classes'] for row in records),
            boundary_classes=Counter(row['boundary_classes'] for row in records if row['evaluated_boundaries']),
            evaluated_boundaries=sum(row['evaluated_boundaries'] for row in records),
            observed_boundary_changes=sum(row['observed_boundary_changes'] for row in records),
            median_observed_expressions=median(row['observed_expressions'] for row in records),
        ),
        order_control=dict(seed=SEED, permutations=PERMUTATIONS, minimum_edges=MIN_EDGES,
                           minimum_observed_expressions=3, records=len(control_inputs),
                           minimum_classes=Counter(row['minimum_classes'] for row, _ in control_inputs),
                           **monte_carlo(observed, null)),
        recorded_components=dict(
            resolved_records=len(resolved), two_components=len(two_components),
            two_components_more_than_two_expressions=len(mixed_two),
            examples=[dict(kh=row['kh'], components=row['recorded_components'], expressions=sorted(row['mapping']))
                      for row in sorted(mixed_two, key=lambda row: (-row['evaluated_edges'], row['kh']))[:5]],
        ),
    )
    write_json(OUTPUT / 'color-contrast.json', report, pretty=True)
    print('Archaeological records:', report['archaeological'], flush=True)
    print('Ordered color control:', report['order_control'], flush=True)
    print('Recorded components:', report['recorded_components'], flush=True)
    for row in results.values():
        if row['kh'] in {f'KH{i:04}' for i in range(323, 329)} or row['kh'] is None:
            print({key: value for key, value in row.items() if key != 'mapping'}, flush=True)


if __name__ == '__main__':
    run()
