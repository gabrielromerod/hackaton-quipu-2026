"""Evaluate richer cord features and sequence decoding in grouped outer folds."""

import hashlib
import json
from collections import Counter, defaultdict
from contextlib import closing
from math import isfinite, log, log1p

from documentary_patterns import ordered
from retrieval import color
from run import OUTPUT, SOURCE, connect, write_json
from segmentation import contrast, delta, metrics, record_examples, segments, split_bucket


SEED = 2137
LENGTH_CAP = 25
THRESHOLDS = tuple(x / 100 for x in range(4, 90, 2))
TRUST_TARGET = 0.60
NAMES = ('color_change', 'linear', 'trees_core', 'trees_extended', 'sequence', 'review')


def numeric(value):
    try:
        value = float(value)
    except (TypeError, ValueError):
        return None
    return value if isfinite(value) and value > 0 else None


def categorical(value):
    code = str(value).strip().upper() if value is not None else ''
    return code if code and code not in ('?', 'U', 'UNKNOWN', '0') else None


def source_attributes():
    fibers, knots = {}, defaultdict(Counter)
    ambiguous = set()
    with closing(connect(SOURCE / 'large/quipus.sqlite')) as db:
        for source in ('okr', 'as1_as9'):
            prefix = f'{source}:cord:'
            sql = f"""SELECT q.quipu_id, q.record_index, c.cord_id, s.ATTACHMENT_TYPE,
                             s.TWIST, s.FIBER, s.TERMINATION, s.THICKNESS, s.TWIST_ANGLE
                      FROM source_record q
                      JOIN {source}_cord s ON q.okr_quipu_id=s.KHIPU_ID AND q.quipu_id=s.quipu_id
                      JOIN cord c ON c.quipu_id=q.quipu_id AND c.record_index=q.record_index
                                 AND c.cord_id=(? || s.CORD_ID)
                      WHERE q.source=? AND c.okr_level=1"""
            for qu, slot, cid, *fields in db.execute(sql, (prefix, source)):
                key = (f'{qu}:{slot}', cid)
                values = tuple(map(categorical, fields[:4])) + tuple(map(numeric, fields[4:]))
                if key in fibers and fibers[key] != values:
                    ambiguous.add(key)
                fibers[key] = values
            sql = f"""SELECT a.quipu_id, a.cord_id, k.TYPE_CODE, k.DIRECTION, COUNT(*)
                      FROM accepted_knot a
                      JOIN {source}_knot k ON k.quipu_id=a.quipu_id AND k.KNOT_ID=a.okr_knot_id
                                          AND a.cord_id=(? || k.CORD_ID)
                      JOIN cord c ON c.cord_id=a.cord_id AND c.quipu_id=a.quipu_id
                      WHERE c.okr_level=1
                      GROUP BY a.quipu_id, a.cord_id, k.TYPE_CODE, k.DIRECTION"""
            for qu, cid, shape, direction, count in db.execute(sql, (prefix,)):
                k = knots[qu, cid]
                k['total'] += count
                if categorical(shape):
                    k['shape', categorical(shape)] += count
                if categorical(direction):
                    k['direction', categorical(direction)] += count
    for key in ambiguous:
        fibers.pop(key, None)
    return fibers, knots


def contiguous_edge_spans(rows):
    """Split model input edges at a gap or tied ordinal."""
    begin = 0
    for i in range(1, len(rows)):
        if rows[i - 1]['right'] != rows[i]['left']:
            yield begin, i
            begin = i
    if rows:
        yield begin, len(rows)


def phase_signals(changes):
    profiles = []
    for width in range(2, 11):
        count, total = [0] * width, [0] * width
        for i, value in enumerate(changes):
            if value:
                count[i % width] += 1
                total[i % width] += value
        profiles.append([total[i] / count[i] if count[i] >= 3 else 0 for i in range(width)])
    return profiles


def full_rows(record, fibers, knots):
    rows = list(record_examples(record))
    by_id = {c['cord_id']: c for c in ordered(record)}
    for start, end in contiguous_edge_spans(rows):
        span = rows[start:end]
        changes = [row['change'] for row in span]
        phases = phase_signals(changes)
        ordered_cords = [by_id[span[0]['left']], *(by_id[row['right']] for row in span)]
        hues = list(map(color, ordered_cords))
        global_colors = Counter(h for h in hues if h)
        for j, row in enumerate(span):
            a, b = row['left'], row['right']
            left = fibers.get((record['key'], a), (None,) * 6)
            right = fibers.get((record['key'], b), (None,) * 6)
            k1 = knots.get((record['quipu_id'], a), {})
            k2 = knots.get((record['quipu_id'], b), {})
            t1, t2 = k1.get('total', 0), k2.get('total', 0)
            senses = tuple(k.get(('direction', way), 0) / (k.get('total') or 1)
                           for k in (k1, k2) for way in ('S', 'Z'))
            palette = color(by_id[a]), color(by_id[b])
            hue_context = [contrast(hues[j + 1 - w], hues[j + w]) if j + 1 >= w and j + w < len(hues) else 0
                           for w in range(2, 7)]
            material = tuple(contrast(x, y) for x, y in zip(left[:4], right[:4]))
            attachment = tuple(int(code == expected) for code in (left[0], right[0]) for expected in ('R', 'V', 'H'))
            curl = tuple(int(code == expected) for code in (left[1], right[1]) for expected in ('S', 'Z'))
            physical_extra = (
                *material, *attachment, *curl, *delta(left[4], right[4]), *delta(left[5], right[5]),
                log1p(t1), log1p(t2), *delta(t1 if t1 else None, t2 if t2 else None), *senses,
                *(int(bool(knots.get(('shape', kind)))) for knots in (k1, k2) for kind in ('L', 'S', 'E')),
            )
            row['physical_extra_count'] = len(physical_extra)
            row['extra'] = (
                *physical_extra,
                j / len(span), (len(span) - j - 1) / len(span),
                *(profile[j % len(profile)] for profile in phases),
                *(global_colors[h] / len(hues) for h in palette),
                *hue_context,
            )
    return rows


def length_prior(records):
    widths = Counter(min(g['size'], LENGTH_CAP) for record in records for g in record['groups'] if not g['issues'])
    count = widths.total() + 3 * LENGTH_CAP
    return [0.0, *(log((widths[n] + 3) / count) for n in range(1, LENGTH_CAP + 1))]


def logit(score):
    p = min(1 - 1e-8, max(1e-8, score))
    return log(p / (1 - p))


def decode(scores, threshold, weight, prior):
    """Optimize cut scores plus a saturated length prior over one contiguous span."""
    if not weight:
        return [int(score >= threshold) for score in scores]
    n = len(scores) + 1
    offset = logit(threshold)
    edge = [0.0, *(logit(score) - offset for score in scores)]
    d = [0.0] * (n + 1)
    back = [0] * (n + 1)
    costs = [weight * value for value in prior]
    tail = None
    for end in range(1, n + 1):
        if end >= LENGTH_CAP:
            enter = end - LENGTH_CAP
            option = (d[enter] + edge[enter] + costs[LENGTH_CAP], -enter)
            tail = option if tail is None else max(tail, option)
        best = max((d[start] + edge[start] + costs[end - start], -start)
                   for start in range(max(0, end - LENGTH_CAP + 1), end))
        if tail is not None:
            best = max(best, tail)
        d[end], back[end] = best[0], -best[1]
    result = [0] * (n - 1)
    i = back[n]
    while i:
        result[i - 1] = 1
        i = back[i]
    return result


def decisions(rows, scores, threshold, weight, prior):
    return [x for a, b in contiguous_edge_spans(rows) for x in decode(scores[a:b], threshold, weight, prior)]


def known_scores(bundles, scores):
    for key, rows in bundles.items():
        for row, score in zip(rows, scores[key]):
            if row['label'] is not None:
                yield score, row['label']


def best_threshold(bundles, scores, review=False):
    observed = list(known_scores(bundles, scores))
    probabilities, labels = zip(*observed)
    if not review:
        return max(THRESHOLDS, key=lambda t: (metrics(probabilities, labels, t)['f1'], t))
    choices = [(t, metrics(probabilities, labels, t)) for t in THRESHOLDS]
    valid = [(t, m) for t, m in choices if m['precision'] >= TRUST_TARGET and m['tp'] >= 15]
    return max(valid, key=lambda option: (option[1]['recall'], option[0]))[0] if valid else 1.0


def choose_sequence(bundles, scores, threshold, prior):
    selection = (threshold, 0.0)
    candidates = [(threshold, 0.0), *((round(t, 4), w) for t in (threshold - .05, threshold, threshold + .05)
                                    if .03 < t < .9 for w in (0.12, 0.35, 0.65))]
    best = -1.0
    for t, weight in candidates:
        guesses = {key: decisions(rows, scores[key], t, weight, prior) for key, rows in bundles.items()}
        pred, true = zip(*known_scores(bundles, guesses))
        f1 = metrics(pred, true, .5)['f1']
        if f1 > best:
            best, selection = f1, (t, weight)
    return selection


def feature_vector(row, extended):
    core = [x for view in row['features'] for x in view]
    return [*core, *row['extra']] if extended else core


def run():
    import numpy as np
    import sklearn
    from sklearn.ensemble import HistGradientBoostingClassifier
    from sklearn.linear_model import LogisticRegression
    from threadpoolctl import threadpool_limits

    raw = (OUTPUT / 'visual-search.json').read_bytes()
    source = json.loads(raw)
    fibers, knots = source_attributes()
    records = source['records']
    bundles = {}
    for key, record in records.items():
        if record['okr_id']:
            rows = full_rows(record, fibers, knots)
            if any(row['label'] is not None for row in rows):
                bundles[key] = rows
    fold_of = {key: split_bucket(records[key]['quipu_id'], SEED) % 5 for key in bundles}
    features = {key: np.asarray([feature_vector(row, True) for row in rows], dtype=float) for key, rows in bundles.items()}
    n_core = len(feature_vector(next(iter(bundles.values()))[0], False))
    trials, rendered = [], {}
    totals = {name: ([], []) for name in NAMES}

    with threadpool_limits(limits=3):
        for test_index in range(5):
            val_index = (test_index + 1) % 5
            training = [key for key, fold in fold_of.items() if fold not in (test_index, val_index)]
            validation = {key: bundles[key] for key, fold in fold_of.items() if fold == val_index}
            test = {key: bundles[key] for key, fold in fold_of.items() if fold == test_index}
            x_train = np.concatenate([features[key][[row['label'] is not None for row in bundles[key]]] for key in training])
            y_train = [row['label'] for key in training for row in bundles[key] if row['label'] is not None]
            prior = length_prior(records[key] for key in training)
            val_scores, test_scores, cutoffs = {}, {}, {}
            x_all = np.concatenate([features[key] for key in (*validation, *test)])
            for name in NAMES[:4]:
                if name == 'color_change':
                    model_scores = [int(row['change'] == 1) for key in (*validation, *test) for row in bundles[key]]
                else:
                    width = x_train.shape[1] if name == 'trees_extended' else n_core
                    if name == 'linear':
                        model = LogisticRegression(C=0.3, max_iter=650, random_state=SEED)
                    else:
                        model = HistGradientBoostingClassifier(max_iter=170, learning_rate=.07, max_leaf_nodes=18,
                                                               min_samples_leaf=35, l2_regularization=.7,
                                                               early_stopping=False, random_state=SEED)
                    model.fit(x_train[:, :width], y_train)
                    model_scores = model.predict_proba(x_all[:, :width])[:, 1]
                ranges = {}
                offset = 0
                for key in (*validation, *test):
                    stop = offset + len(bundles[key])
                    ranges[key] = model_scores[offset:stop]
                    offset = stop
                val_scores[name] = {key: ranges[key] for key in validation}
                test_scores[name] = {key: ranges[key] for key in test}
                cutoffs[name] = .5 if name == 'color_change' else best_threshold(validation, val_scores[name])
            threshold, weight = choose_sequence(validation, val_scores['trees_extended'], cutoffs['trees_extended'], prior)
            cutoffs['sequence'] = .5
            cutoffs['review'] = best_threshold(validation, val_scores['trees_extended'], review=True)
            test_scores['sequence'] = {
                key: decisions(rows, test_scores['trees_extended'][key], threshold, weight, prior) for key, rows in test.items()
            }
            test_scores['review'] = test_scores['trees_extended']
            fold_scores = {}
            for name in NAMES:
                pred, truth = zip(*known_scores(test, test_scores[name]))
                fold_scores[name] = metrics(pred, truth, cutoffs[name])
                pool, labels = totals[name]
                pool.extend(score >= cutoffs[name] for score in pred)
                labels.extend(truth)
            trials.append(dict(fold=test_index, sequence=dict(threshold=threshold, length_weight=weight),
                               thresholds=cutoffs, metrics=fold_scores))
            print('Fold', test_index, 'F1', {name: round(m['f1'], 4) for name, m in fold_scores.items()}, flush=True)
            for key, rows in test.items():
                rendered[key] = {
                    name: segments(records[key], rows, test_scores[name][key], cutoffs[name])
                    for name in ('sequence', 'review')
                }
    report = dict(schema_version=1, input_sha256=hashlib.sha256(raw).hexdigest(), seed=SEED,
                  revision=source['parameters']['revision'], versions=dict(numpy=np.__version__, sklearn=sklearn.__version__),
                  test_records=len(bundles), edges=len(totals['linear'][1]), folds=trials, review_target=TRUST_TARGET,
                  methods={name: metrics(scores, labels, .5) for name, (scores, labels) in totals.items()},
                  records=rendered)
    write_json(OUTPUT / 'refined-segmentation.json', report)
    print(report['methods'], flush=True)


if __name__ == '__main__':
    run()
