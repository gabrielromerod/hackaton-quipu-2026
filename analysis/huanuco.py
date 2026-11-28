"""Source-backed reference and explicit Huánuco comparison rules."""

from collections import Counter


REFERENCE_URL = 'https://hackatonquipu.com/bases#ficha-huanuco'
PAIR_TOLERANCES = (0.02, 0.04, 0.06)
PAIR_TOLERANCE = 0.04
PAIR_MIN_TOTAL = 20
PAIR_TARGETS = {'state': 800 / 1500, 'local': 800 / 1380}
PAIR_BAND = (min(PAIR_TARGETS.values()) - PAIR_TOLERANCE,
             max(PAIR_TARGETS.values()) + PAIR_TOLERANCE)
FULL_TARGETS = {
    'recorded': (800, 700, 800, 580, 500, 500),
    'hypothesis': (800, 700, 800, 700, 500, 500),
}
FULL_TOLERANCE = 0.035
FULL_BALANCE_TOLERANCE = 0.04


def reference_record():
    # Official cord and spacing CSVs, also transcribed on the event's model page.
    groups = [
        (2, [(400, 'W'), (400, 'W:KB')]),
        (4, [(150, 'KB'), (150, 'KB'), (200, 'W'), (200, 'W')]),
        (2, [(120, 'AB'), (60, 'AB'), (120, 'AB'), (60, 'AB'), (400, 'W'), (40, 'W')]),
        (3, [(240, 'AB'), (40, 'W'), (40, 'W'), (40, 'W'), (60, 'W'),
             (40, 'AB'), (40, 'W'), (40, 'W'), (40, 'W')]),
        (6, [(68, 'BL'), (40, 'GG'), (40, 'GG')]),
        (2, [(500, 'W')]),
        (None, [(500, 'W:KB')]),
    ]
    cords = []

    def cord(number, order, value, color, group=None, spacing=None, parent=None):
        return dict(cord_id=f'huanuco:cord:{number}', recorded_order=order,
                    total_value=value, color_pattern=color, value_status='available',
                    color_status='complete', okr_level=2 if parent else 1,
                    parent_cord_id=parent, okr_classification=None, okr_group_id=None,
                    group_spacing_cm=spacing, model_group=group)

    for group, (spacing, contents) in enumerate(groups, 1):
        for value, color in contents:
            order = len(cords) + 1
            cords.append(cord(order, order, value, color, group, spacing))
    cords.extend([cord('3.1', 1, 10, 'BL', parent='huanuco:cord:3'),
                  cord('4.1', 1, 20, 'BL', parent='huanuco:cord:4')])
    return dict(quipu_id='QU1001', okr_id=None, record_index=1, alias='Huánuco reproduction',
                museum=None, provenance='Huánuco (modern reference)', image_url=None,
                source='event-reference', cords=cords)


def ordered_groups(cords):
    """Keep contiguous runs; unknown IDs split runs without creating a group."""
    pendants = sorted((c for c in cords if c['okr_level'] == 1),
                      key=lambda c: (c['recorded_order'], c['cord_id']))
    order_counts = Counter(c['recorded_order'] for c in pendants)
    runs = []
    for cord in pendants:
        group_id = cord.get('model_group') or cord['okr_group_id']
        group_id = group_id if group_id is not None and group_id > 0 else None
        if not runs or group_id != runs[-1]['source_group_id']:
            runs.append(dict(source_group_id=group_id, cords=[]))
        runs[-1]['cords'].append(cord)
    id_counts = Counter(g['source_group_id'] for g in runs)
    for index, group in enumerate(runs):
        members = group['cords']
        group_id = group['source_group_id']
        orders = [c['recorded_order'] for c in members]
        values = [c['total_value'] for c in members if c['total_value'] is not None]
        spacings = {c['group_spacing_cm'] for c in members if c['group_spacing_cm'] is not None}
        colors = [c['color_pattern'] for c in members if c['color_status'] == 'complete']
        issues = []
        if group_id is None:
            issues.append('missing_group')
        elif id_counts[group_id] > 1:
            issues.append('fragmented_group')
        if any(order_counts[o] > 1 for o in orders):
            issues.append('tied_order')
        if any(b != a + 1 for a, b in zip(orders, orders[1:])):
            issues.append('order_gap_inside_group')
        group.update(index=index, number=index + 1, first_order=orders[0], last_order=orders[-1],
                     cord_ids=[c['cord_id'] for c in members], size=len(members), issues=issues,
                     known_values=len(values), observed_sum=sum(values) if values else None,
                     total=sum(values) if len(values) == len(members) else None,
                     complete_colors=len(colors), color_diversity=len(set(colors)),
                     spacing_status=('unavailable' if group_id is None or not spacings else
                                     'conflict' if len(spacings) > 1 else 'available'),
                     spacing_cm=next(iter(spacings)) if group_id is not None and len(spacings) == 1 else None)
        if members[0].get('model_group'):
            group['spacing_status'] = 'illustrative' if spacings else 'not_applicable'
    return runs


def adjacent(left, right):
    return left['last_order'] + 1 == right['first_order']


def templates(groups):
    """Return positional windows before inspecting values or colors."""
    pairs = [(i, i + 1) for i in range(len(groups) - 1)
             if all(not g['issues'] and g['size'] >= 2 for g in groups[i:i + 2])
             and adjacent(*groups[i:i + 2])]
    full = []
    for i in range(len(groups) - 5):
        for gap in (0, 1):
            window = groups[i:i + 6 + gap]
            if len(window) != 6 + gap or any(g['issues'] for g in window):
                continue
            if any(not adjacent(a, b) for a, b in zip(window, window[1:])):
                continue
            if any(g['size'] < 2 for g in window[:4]) or any(g['size'] != 1 for g in window[-2:]):
                continue
            full.append((i, i + 1, i + 2, i + 3, i + 4 + gap, i + 5 + gap))
    return pairs, full


def pair_error(left, right):
    if left is None or right is None or left <= 0 or right <= 0 or left + right < PAIR_MIN_TOTAL:
        return None
    share = left / (left + right)
    return min(abs(share - target) for target in PAIR_TARGETS.values())


def full_error(values):
    if any(v is None or v <= 0 for v in values):
        return None
    total = sum(values)
    shares = [v / total for v in values]
    state_share = sum(shares[i] for i in (0, 1, 4))
    profiles = {}
    for name, target in FULL_TARGETS.items():
        target_total = sum(target)
        group_error = max(abs(s - t / target_total) for s, t in zip(shares, target))
        balance_error = abs(state_share - sum(target[i] for i in (0, 1, 4)) / target_total)
        profiles[name] = (group_error, balance_error)
    return profiles


def pair_evidence(groups, pairs):
    evidence = []
    for left, right in pairs:
        a, b = groups[left], groups[right]
        values = (a['total'], b['total'])
        error = pair_error(*values)
        share = values[0] / sum(values) if error is not None else None
        bound = None
        if None in values:
            observed = (a['observed_sum'] or 0, b['observed_sum'] or 0)
            if sum(observed) and values.count(None) == 1:
                share_at_floor = observed[0] / sum(observed)
                bound = {'minimum': share_at_floor, 'maximum': 1} if values[0] is None else {
                    'minimum': 0, 'maximum': share_at_floor}
            status = ('ruled_out_incomplete' if bound and
                      (bound['minimum'] > PAIR_BAND[1] or bound['maximum'] < PAIR_BAND[0]) else 'incomplete')
        elif error is None:
            status = 'below_minimum'
        else:
            status = 'match' if error <= PAIR_TOLERANCE else 'outside_tolerance'
        boundary = (a['cords'][-1], b['cords'][0])
        color_change = (boundary[0]['color_pattern'] != boundary[1]['color_pattern']
                        if all(c['color_status'] == 'complete' for c in boundary) else None)
        evidence.append(dict(groups=[left, right], status=status, totals=values,
                             first_share=share, error=error, share_bound=bound, boundary_color_change=color_change,
                             profiles=[name for name, target in PAIR_TARGETS.items()
                                       if share is not None and abs(share - target) <= PAIR_TOLERANCE]))
    return evidence


def full_evidence(groups, windows):
    evidence = []
    for window in windows:
        values = [groups[i]['total'] for i in window]
        profiles = full_error(values)
        matches = [name for name, (error, balance) in (profiles or {}).items()
                   if error <= FULL_TOLERANCE and balance <= FULL_BALANCE_TOLERANCE]
        evidence.append(dict(groups=window, totals=values, profile_errors=profiles,
                             state_total=sum(values[i] for i in (0, 1, 4)) if profiles else None,
                             local_total=sum(values[i] for i in (2, 3, 5)) if profiles else None,
                             status='match' if matches else 'outside_tolerance' if profiles else 'incomplete',
                             profiles=matches))
    return evidence
