"""Audit what the Huánuco pair ratio is counting in the curated corpus."""

import hashlib
import json
from collections import Counter, defaultdict
from contextlib import closing

from run import OUTPUT, SOURCE, connect, write_json


PACHACAMAC = 'QU0168:1'
INCAHUASI = 'QU0499:1'
MIN_COMPLETE_PAIRS = 5
SUBTOTAL_PERCENT = 2
AS156_SOURCE = 'https://courses.cit.cornell.edu/quipu/data/as156.pdf#page=6'


def distance(a, b):
    return sum(abs(x - y) for x, y in zip(a, b))


def exact_pairing(rows, tolerance, marker_order=None):
    """Count permutations of labeled right groups with the observed left groups fixed."""
    complete = [row for row in rows if row['distance'] is not None]
    size = len(complete)
    sides = [marker_order is None or row['orders'][0][0] < marker_order for row in complete]
    hits = [[int(distance(a['values'][0], b['values'][1]) <= tolerance)
             for b in complete] for a in complete]
    observed = sum(hits[i][i] for i in range(size))
    distribution = {0: Counter({0: 1})}
    for used in range((1 << size) - 1):
        current = distribution.pop(used, None)
        if not current:
            continue
        left = used.bit_count()
        for right in range(size):
            if used & (1 << right) or sides[left] != sides[right]:
                continue
            next_counts = distribution.setdefault(used | (1 << right), Counter())
            for count, multiplicity in current.items():
                next_counts[count + hits[left][right]] += multiplicity
    counts = distribution[(1 << size) - 1]
    total = sum(counts.values())
    return dict(tolerance=tolerance, observed=observed, eligible=size, assignments=total,
                expected=sum(k * n for k, n in counts.items()) / total,
                p_upper=sum(n for k, n in counts.items() if k >= observed) / total)


def marker_from_source(record):
    with closing(connect(SOURCE / 'large/quipus.sqlite')) as source:
        rows = source.execute('''
            SELECT c.cord_id, c.recorded_order, t.CORD_NOTES
            FROM cord AS c
            JOIN source_record AS r ON r.quipu_id = c.quipu_id AND r.record_index = c.record_index
            JOIN okr_cord AS t ON r.source = 'okr' AND r.okr_quipu_id = t.KHIPU_ID
                                AND c.cord_id = 'okr:cord:' || t.CORD_ID
            WHERE r.quipu_id = ? AND r.record_index = ? AND c.okr_level = 1
              AND lower(t.CORD_NOTES) LIKE 'the marker%'
        ''', (record['quipu_id'], record['record_index'])).fetchall()
    marker, = rows
    return dict(cord_id=marker['cord_id'], order=marker['recorded_order'], note=marker['CORD_NOTES'])


def alternating_families(records):
    families = defaultdict(list)
    for key, record in records.items():
        lookup = {cord['cord_id']: cord for cord in record['cords']}
        for window in record['pair_windows']:
            groups = [record['groups'][i] for i in window['groups']]
            if any(g['size'] != 2 for g in groups):
                continue
            cords = [[lookup[i] for i in g['cord_ids']] for g in groups]
            expressions = tuple(tuple(c['color_pattern'] for c in group) for group in cords)
            if expressions[0] == expressions[1] or any(c['color_status'] != 'complete' for group in cords for c in group):
                continue
            values = [[c['total_value'] for c in group] for group in cords]
            difference = None if any(v is None for group in values for v in group) else distance(*values)
            status = 'incomplete' if difference is None else 'match' if difference <= 1 else 'outside_tolerance'
            families[(key, *expressions)].append(dict(groups=window['groups'], values=values,
                                                     orders=[[g['first_order'], g['last_order']] for g in groups],
                                                     distance=difference, status=status))
    eligible = []
    for (key, first, second), rows in families.items():
        if sum(row['distance'] is not None for row in rows) < MIN_COMPLETE_PAIRS:
            continue
        tests = [exact_pairing(rows, tolerance) for tolerance in (0, 1, 2)]
        eligible.append(dict(record=key, palettes=[first, second], rows=rows, tests=tests))
    return sorted(eligible, key=lambda family: (family['tests'][1]['p_upper'], family['record'], family['palettes']))


def reconcile_as156(record, marker_order):
    """Reproduce the Aschers' published comparison without filling missing cells."""
    values = {c['recorded_order']: c['total_value'] for c in record['cords'] if c['okr_level'] == 1}
    sections = []
    for label, header, detail in [('Before marker', range(1, 5), range(9, marker_order)),
                                  ('After marker', range(5, 9), range(marker_order + 1, max(values) + 1))]:
        assert len(detail) == 28
        columns = []
        for i, order in enumerate(header):
            orders = list(detail)[i::4]
            known = sum(values[o] for o in orders if values[o] is not None)
            missing = [o for o in orders if values[o] is None]
            columns.append(dict(header_order=order, header_value=values[order],
                                detail_orders=orders, known_subtotal=known,
                                conditional_residual=values[order] - known, missing_orders=missing))
        sections.append(dict(label=label, columns=columns, header_total=sum(values[o] for o in header),
                             observed_total=sum(c['known_subtotal'] for c in columns)))
    return dict(source=AS156_SOURCE, sections=sections,
                published_assumptions=[dict(order=51, value=52), dict(order=55, value=52)])


def audit_subtotals(records):
    summary = defaultdict(Counter)
    windows = defaultdict(list)
    overall = Counter()
    for key, record in records.items():
        lookup = {c['cord_id']: c['total_value'] for c in record['cords']}
        provenance = record['provenance'] or 'Unrecorded provenance'
        counts = summary[provenance]
        counts['records'] += 1
        eligible = [w for w in record['pair_windows'] if w['error'] is not None]
        counts['evaluable'] += len(eligible)
        counts['evaluable_records'] += bool(eligible)
        for window in eligible:
            if window['status'] != 'match':
                continue
            sums = []
            for index in window['groups']:
                values = [lookup[i] for i in record['groups'][index]['cord_ids']]
                remainder = sum(values[1:])
                is_subtotal = abs(values[0] - remainder) * 100 <= SUBTOTAL_PERCENT * remainder
                sums.append(dict(head=values[0], remainder=remainder, components=values[1:],
                                 subtotal_compatible=is_subtotal))
            count = sum(group['subtotal_compatible'] for group in sums)
            counts['matches'] += 1
            counts[f'{count}_subtotal_groups'] += 1
            overall[f'{count}_subtotal_groups'] += 1
            if count:
                windows[key].append(dict(groups=window['groups'], sums=sums, totals=window['totals'],
                                         count=count, status='match'))
    return dict(provenance=summary, overall=overall, windows=windows)


def run():
    path = OUTPUT / 'visual-search.json'
    raw = path.read_bytes()
    payload = json.loads(raw)
    assert payload['schema_version'] == 1
    records = {key: row for key, row in payload['records'].items() if key != payload['reference_record']}
    families = alternating_families(records)
    marker = marker_from_source(records[PACHACAMAC])
    best = families[0]
    assert best['record'] == PACHACAMAC
    best['marker'] = marker
    best['segment_tests'] = [exact_pairing(best['rows'], tolerance, marker['order']) for tolerance in (0, 1, 2)]
    best['reconciliation'] = reconcile_as156(records[PACHACAMAC], marker['order'])
    subtotals = audit_subtotals(records)
    assert sum(subtotals['overall'].values()) == sum(row['pair_count'] for row in records.values())
    report = dict(schema_version=1, input_sha256=hashlib.sha256(raw).hexdigest(),
                  revision=payload['parameters']['revision'], min_complete_pairs=MIN_COMPLETE_PAIRS,
                  subtotal_percent=SUBTOTAL_PERCENT, families=families, subtotals=subtotals,
                  pachacamac=PACHACAMAC, incahuasi=INCAHUASI)
    write_json(OUTPUT / 'pair-audit.json', report, pretty=True)
    print(f'Wrote pair-audit.json. {len(families)} eligible directional color families.')


if __name__ == '__main__':
    run()
