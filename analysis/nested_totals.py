"""Reconcile nested additive groups in both directions without filling source values."""

import hashlib
import json

from audit_pair_matches import AS156_SOURCE, PACHACAMAC, reconcile_as156
from run import OUTPUT, write_json


HUANUCO_SOURCE = 'https://hackatonquipu.com/bases#modelo'
PURUCHUCO_SOURCE = 'https://repositoriodigital.bnp.gob.pe/bnp/recursos/2/html/el-imperio-inka/304/'


def node(label, children=(), *, stated=None, kind=None, ref=None):
    return dict(label=label, children=list(children), stated=stated, kind=kind, ref=ref)


def upper_sum(bounds):
    return None if any(high is None for _, high in bounds) else sum(high for _, high in bounds)


def solve(tree):
    """Find exact feasible intervals for a tree of sums of nonnegative integers."""
    seen_cords = set()

    def collect(item):
        if item['ref']:
            key = (item['ref']['record'], item['ref']['cord_id'])
            if key in seen_cords:
                raise ValueError(f'Cord appears more than once in this calculation: {key}')
            seen_cords.add(key)
        parts = [collect(child) for child in item['children']]
        stated = item['stated']
        if stated is not None and (type(stated) is not int or stated < 0):
            raise ValueError('Stated quantities must be nonnegative integers')
        if parts:
            known = sum(part['observed_subtotal'] for part in parts)
            observed = sum(part['observed_leaves'] for part in parts)
            missing = sum(part['missing_leaves'] for part in parts)
        else:
            known = stated if stated is not None else 0
            observed = int(stated is not None)
            missing = 1 - observed
        direct = [part['local_range'] for part in parts]
        subtotal_range = [sum(lo for lo, _ in direct), upper_sum(direct)] if all(
            bound is not None for bound in direct) else None
        # A complete leaf-derived total is available even when a nested claim fails.
        comparison = subtotal_range if missing else [known, known]
        conflict = bool(parts and stated is not None and comparison is not None
                        and (stated < comparison[0] or comparison[1] is not None and stated > comparison[1]))
        if conflict or subtotal_range is None:
            local = None
        elif stated is not None:
            local = [stated, stated]
        else:
            local = subtotal_range if parts else [0, None]
        return dict(item, children=parts, observed_subtotal=known, observed_leaves=observed, missing_leaves=missing,
                    local_range=local, subtotal_range=subtotal_range if parts else None,
                    feasible_range=None, conflict=conflict)

    def constrain(item, feasible):
        item['feasible_range'] = feasible
        parts = item['children']
        if not parts:
            return
        low, high = feasible
        limits = [part['local_range'] for part in parts]
        lower_total = sum(lo for lo, _ in limits)
        finite_total = sum(hi for _, hi in limits if hi is not None)
        unbounded = sum(hi is None for _, hi in limits)
        for child, (lo, hi) in zip(parts, limits):
            other_hi = None if unbounded > int(hi is None) else finite_total - (hi or 0)
            child_low = lo if other_hi is None else max(lo, low - other_hi)
            leftover_max = None if high is None else high - (lower_total - lo)
            child_high = hi if leftover_max is None else leftover_max if hi is None else min(hi, leftover_max)
            constrain(child, [child_low, child_high])

    result = collect(tree)
    if result['local_range'] is not None:
        constrain(result, result['local_range'])
    return result


def pendants(record):
    cords = [c for c in record['cords'] if c['okr_level'] == 1]
    lookup = {cord['recorded_order']: cord for cord in cords}
    if len(lookup) != len(cords):
        raise ValueError(f'Tied cord positions in {record["key"]}')
    return lookup


def cord_node(record, lookup, order, children=()):
    cord = lookup[order]
    return node(f'{record["alias"] or record["quipu_id"]} #{order}', children, stated=cord['total_value'],
                kind='summary_cord' if children else 'cord',
                ref=dict(record=record['key'], cord_id=cord['cord_id']))


def huanuco_tree(record, proposal=False):
    lookup = pendants(record)
    labels = [('Builders and farmers', 1, 2), ('Yanaconas', 3, 4), ('Mitmas', 5, 6),
              ('Extractors', 7, 10), ('Weavers', 11, 12), ('Herders', 13, 13),
              ('Producers', 14, 17), ('Hunters', 18, 18), ('Artisans', 19, 21)]
    groups = [node(label, [cord_node(record, lookup, order) for order in range(first, last + 1)])
              for label, first, last in labels]

    def section(label, children, target):
        return node(label, children, stated=target if proposal else None,
                    kind='model_target' if proposal else None)

    state_services = section('State work subtotal', groups[:3], 1500)
    local_services = section('Local work subtotal', groups[3:], 1500)
    state = section('State block', [state_services, cord_node(record, lookup, 25)], 2000)
    local = section('Local block', [local_services, cord_node(record, lookup, 26)], 2000)
    return section('Total of the compared blocks', [state, local], 4000)


def pachacamac_tree(record, marker_order):
    lookup = pendants(record)
    reconciliation = reconcile_as156(record, marker_order)
    sections = []
    for section in reconciliation['sections']:
        columns = []
        for col in section['columns']:
            details = [cord_node(record, lookup, order) for order in col['detail_orders']]
            columns.append(cord_node(record, lookup, col['header_order'], details))
        sections.append(node(section['label'], columns))
    return node('Combined detail', sections)


def puruchuco_rows(records):
    by_alias = {record['alias']: record for record in records.values()}
    lower, upper = by_alias['UR068'], by_alias['UR067']
    sums, totals = pendants(lower), pendants(upper)
    rows = []
    # Published alignment of three 20-cord subdivisions and the 20-cord upper section.
    for i in range(20):
        parts = [cord_node(lower, sums, first + i) for first in (14, 34, 54)]
        rows.append(solve(cord_node(upper, totals, 13 + i, parts)))
    return rows


def run():
    raw = (OUTPUT / 'visual-search.json').read_bytes()
    data = json.loads(raw)
    digest = hashlib.sha256(raw).hexdigest()
    audit = json.loads((OUTPUT / 'pair-audit.json').read_bytes())
    if audit['input_sha256'] != digest:
        raise ValueError('Refresh the pair audit with python analysis/audit_pair_matches.py')
    records = data['records']
    reference = records[data['reference_record']]
    family = next(f for f in audit['families'] if f['record'] == PACHACAMAC and 'reconciliation' in f)

    reconstruction = solve(huanuco_tree(reference))
    proposal = solve(huanuco_tree(reference, proposal=True))
    pachacamac = solve(pachacamac_tree(records[PACHACAMAC], family['marker']['order']))
    puruchuco = puruchuco_rows(records)
    assert reconstruction['observed_subtotal'] == 3880 and proposal['conflict']
    assert puruchuco[12]['feasible_range'] == [156, 156] and puruchuco[16]['conflict']
    complete = [row for row in puruchuco if row['stated'] is not None and row['missing_leaves'] == 0]
    scenarios = [
        dict(label='Huánuco · recorded reconstruction', tree=reconstruction, source=HUANUCO_SOURCE, path=[],
             note='Compares the two reference blocks. Pendants #22–24 and subsidiaries #3.1 and #4.1 are outside these sums.'),
        dict(label='Huánuco · 4,000 model test', tree=proposal, source=HUANUCO_SOURCE, path=[],
             note='The model assumes two blocks of 2,000. The compared pendants are all recorded. The difference of 120 is a discrepancy.'),
        dict(label='Pachacamac · recorded totals and missing details', tree=pachacamac, source=AS156_SOURCE, path=[0, 1],
             note='Conditional on the Aschers’ alignment of summary cords with detail columns and on nonnegative integer values.'),
        dict(label='Puruchuco · exact agreement', tree=puruchuco[12], source=PURUCHUCO_SOURCE, path=[],
             note='The published alignment relates three subdivisions of UR068 to UR067, two distinct quipus.'),
        dict(label='Puruchuco · discrepancy', tree=puruchuco[16], source=PURUCHUCO_SOURCE, path=[],
             note='The same published alignment also contains differences between its two levels.'),
    ]
    report = dict(schema_version=1, input_sha256=digest, revision=data['parameters']['revision'],
                  scenarios=scenarios, puruchuco=dict(pairs=puruchuco, complete=len(complete),
                                                      exact=sum(not row['conflict'] for row in complete)))
    write_json(OUTPUT / 'nested-totals.json', report, pretty=True)
    print('Huánuco', reconstruction['observed_subtotal'], 'model target', proposal['stated'])
    print('Pachacamac', pachacamac['observed_subtotal'], 'details range', pachacamac['feasible_range'])
    print('Puruchuco', len(puruchuco), 'aligned positions,', len(complete), 'fully recorded,',
          report['puruchuco']['exact'], 'exact')


if __name__ == '__main__':
    run()
