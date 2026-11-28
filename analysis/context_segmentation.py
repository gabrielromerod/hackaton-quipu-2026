"""Test whether repeated sequences and cord context improve exact catalog boundaries."""

import argparse
import hashlib
import json
from collections import Counter, defaultdict
from functools import lru_cache
from itertools import combinations
from math import log1p
from statistics import median

from documentary_patterns import ordered
from reconstruction.colors import TOKEN
from refine_segmentation import (SEED, best_threshold, choose_sequence, contiguous_edge_spans,
                                 decisions, feature_vector, full_rows, known_scores, length_prior,
                                 source_attributes)
from retrieval import color
from run import OUTPUT, write_json
from segmentation import metrics, observed_measure, paired_f1_interval, segments, split_bucket


@lru_cache(maxsize=256)
def components(expression):
    return frozenset(TOKEN.findall(expression)) if expression else frozenset()


def span_context(cords, branches):
    hues = [color(cord) for cord in cords]
    lengths = [observed_measure(cord, 'length_cm') for cord in cords]
    numbers = [cord['total_value'] for cord in cords]
    forks = [branches[cord['cord_id']] for cord in cords]
    colors = list(map(components, hues))
    known_lengths = [value for value in lengths if value is not None]
    scale = median(known_lengths) if known_lengths else 1
    changes = [None if a is None or b is None else a != b for a, b in zip(hues, hues[1:])]
    phases = {}
    for period in range(2, 13):
        # Include observed equal-color edges when estimating a phase's cut rate.
        groups = [[c for c in changes[phase::period] if c is not None] for phase in range(period)]
        rates = [sum(group) / len(group) if len(group) >= 3 else None for group in groups]
        available = [rate for rate in rates if rate is not None]
        phases[period] = rates, max(available) - min(available) if available else 0

    for i, change in enumerate(changes):
        start = i + 1
        left_color, right_color = colors[i:i + 2]
        union = left_color | right_color
        overlap = len(left_color & right_color) / len(union) if left_color and right_color else None
        signals = [overlap, len(left_color), len(right_color)]
        for signal, convert in ((lengths, lambda value: log1p(value / scale)), (numbers, log1p), (forks, log1p)):
            values = [None if value is None else convert(value) for value in signal[max(0, start - 8):start + 8]]
            mid = min(8, start)
            for width in (2, 4, 8):
                left = [x for x in values[max(0, mid - width):mid] if x is not None]
                right = [x for x in values[mid:mid + width] if x is not None]
                signals.extend((len(left) / width, len(right) / width, median(right) - median(left) if left and right else None))

        for period, (rates, amplitude) in phases.items():
            signals.extend((rates[i % period], amplitude))
            # Compare entire candidate blocks across this cut and adjacent offsets.
            for offset in (-1, 0, 1):
                pivot = start + offset
                if pivot < period or pivot + period > len(hues):
                    signals.append(None)
                    continue
                pairs = [(a, b) for a, b in zip(hues[pivot - period:pivot], hues[pivot:pivot + period]) if a and b]
                signals.append(sum(a == b for a, b in pairs) / period if pairs else None)

        for width in (2, 4, 8):
            left = Counter(hue for hue in hues[max(0, start - width):start] if hue)
            right = Counter(hue for hue in hues[start:start + width] if hue)
            signals.extend((len(left), len(right), (left & right).total() / width if left and right else None))
        signals.extend((
            next((gap for gap in range(1, min(i + 1, 16)) if changes[i - gap]), 16),
            next((gap for gap in range(1, min(len(changes) - i, 16)) if changes[i + gap]), 16),
            change is None,
        ))
        yield signals


def contextual_rows(record, fibers, knots):
    rows = full_rows(record, fibers, knots)
    by_id = {cord['cord_id']: cord for cord in ordered(record)}
    branches = Counter(cord['parent_cord_id'] for cord in record['cords'] if cord['okr_level'] == 2)
    for begin, end in contiguous_edge_spans(rows):
        span = rows[begin:end]
        cords = [by_id[span[0]['left']], *(by_id[row['right']] for row in span)]
        for row, context in zip(span, span_context(cords, branches), strict=True):
            row['context'] = context
    return rows


def prepare(records, use_context=False, *, include_unlabeled=False):
    import numpy as np

    fibers, knots = source_attributes()
    bundles = {}
    for key, record in records.items():
        if record['okr_id']:
            rows = (contextual_rows if use_context else full_rows)(record, fibers, knots)
            if rows and (include_unlabeled or any(row['label'] is not None for row in rows)):
                bundles[key] = rows
    fold_of = {key: split_bucket(records[key]['quipu_id'], SEED) % 5 for key in bundles}
    base_width = len(feature_vector(next(iter(bundles.values()))[0], True))
    features = {key: np.asarray([feature_vector(row, True) + row.get('context', []) for row in rows], dtype=float)
                for key, rows in bundles.items()}
    return bundles, fold_of, base_width, features


def search(raw, records):
    import numpy as np
    import sklearn
    from sklearn.ensemble import ExtraTreesClassifier, HistGradientBoostingClassifier
    from threadpoolctl import threadpool_limits

    bundles, fold_of, base_width, features = prepare(records, use_context=True)
    methods = ('baseline', 'context', 'extra_trees', 'blend', 'blend_sequence', 'review')
    report_folds, rendered = [], {}
    pooled = {name: ([], []) for name in methods}
    units = defaultdict(lambda: [[0, 0, 0], [0, 0, 0]])

    with threadpool_limits(limits=3):
        for fold in range(5):
            validation_fold = (fold + 1) % 5
            training = [key for key, subject in fold_of.items() if subject not in (fold, validation_fold)]
            validation = {key: rows for key, rows in bundles.items() if fold_of[key] == validation_fold}
            test = {key: rows for key, rows in bundles.items() if fold_of[key] == fold}
            train_rows = np.concatenate([features[key][[row['label'] is not None for row in bundles[key]]] for key in training])
            train_labels = [row['label'] for key in training for row in bundles[key] if row['label'] is not None]
            holdout = np.concatenate([features[key] for key in (*validation, *test)])
            ranges = np.cumsum([0, *(len(bundles[key]) for key in (*validation, *test))])
            predictions = {}
            for name in ('baseline', 'context', 'extra_trees'):
                width = base_width if name == 'baseline' else holdout.shape[1]
                if name == 'extra_trees':
                    model = ExtraTreesClassifier(n_estimators=180, min_samples_leaf=12, max_features=.65,
                                                 n_jobs=3, random_state=SEED)
                else:
                    model = HistGradientBoostingClassifier(max_iter=170, learning_rate=.07, max_leaf_nodes=18,
                                                           min_samples_leaf=35, l2_regularization=.7,
                                                           early_stopping=False, random_state=SEED)
                model.fit(train_rows[:, :width], train_labels)
                scores = model.predict_proba(holdout[:, :width])[:, 1]
                predictions[name] = {key: scores[ranges[i]:ranges[i + 1]] for i, key in enumerate((*validation, *test))}

            thresholds = {name: best_threshold(validation, scores) for name, scores in predictions.items()}
            baseline_prior = length_prior(records[key] for key in training)
            baseline_cutoff, baseline_weight = choose_sequence(validation, predictions['baseline'],
                                                               thresholds['baseline'], baseline_prior)
            candidates = []
            for weights in ((.2, .6, .2), (0, .75, .25), (0, .5, .5), (0, .25, .75), (0, 1, 0), (0, 0, 1)):
                scores = {key: sum(weight * predictions[name][key] for name, weight in zip(methods, weights))
                          for key in (*validation, *test)}
                threshold = best_threshold(validation, scores)
                predicted, labels = zip(*known_scores(validation, scores))
                candidates.append((metrics(predicted, labels, threshold)['f1'], weights, threshold, scores))
            _, weights, threshold, predictions['blend'] = max(candidates, key=lambda candidate: candidate[0])
            thresholds['blend'] = threshold
            seq_cutoff, seq_weight = choose_sequence(validation, predictions['blend'], threshold, baseline_prior)
            thresholds['review'] = best_threshold(validation, predictions['blend'], review=True)
            predictions['review'] = predictions['blend']
            predictions['blend_sequence'] = {
                key: decisions(rows, predictions['blend'][key], seq_cutoff, seq_weight, baseline_prior)
                for key, rows in test.items()
            }
            predictions['baseline'] = {
                key: decisions(rows, predictions['baseline'][key], baseline_cutoff, baseline_weight, baseline_prior)
                for key, rows in test.items()
            }
            thresholds.update(baseline=.5, blend_sequence=.5)
            fold_metrics = {}
            for name in methods:
                scores, labels = zip(*known_scores(test, predictions[name]))
                fold_metrics[name] = metrics(scores, labels, thresholds[name])
                pooled[name][0].extend(score >= thresholds[name] for score in scores)
                pooled[name][1].extend(labels)
            for key, rows in test.items():
                rendered[key] = {name: segments(records[key], rows, predictions[name][key], thresholds[name])
                                 for name in ('blend_sequence', 'review')}
                unit = units[records[key]['quipu_id']]
                for index, name in enumerate(('blend_sequence', 'baseline')):
                    pred, true = zip(*known_scores({key: rows}, predictions[name]))
                    checked = metrics(pred, true, .5)
                    for i, kind in enumerate(('tp', 'fp', 'fn')):
                        unit[index][i] += checked[kind]
            report_folds.append(dict(fold=fold, blend_weights=weights, thresholds=thresholds,
                                     sequence=dict(threshold=seq_cutoff, length_weight=seq_weight), metrics=fold_metrics))
            print('Fold', fold, {name: round(m['f1'], 4) for name, m in fold_metrics.items()}, weights, flush=True)

    result = {name: metrics(scores, labels, .5) for name, (scores, labels) in pooled.items()}
    print(result, flush=True)
    interval = paired_f1_interval(units, SEED)
    print('Paired F1 interval', interval, flush=True)
    return dict(schema_version=1, input_sha256=hashlib.sha256(raw).hexdigest(), seed=SEED,
                versions=dict(numpy=np.__version__, sklearn=sklearn.__version__), test_records=len(bundles),
                edges=len(pooled['baseline'][1]), folds=report_folds, methods=result, paired_f1_interval=interval,
                records=rendered)


def highlight_peaks(rows, scores, weight):
    """Adjust scores by adjacent cut scores within each contiguous span."""
    if not weight:
        return scores
    result = list(scores)
    for begin, end in contiguous_edge_spans(rows):
        for i in range(begin, end):
            adjacent = [*scores[max(i - 1, begin):i], *scores[i + 1:min(i + 2, end)]]
            if adjacent:
                value = scores[i] + weight * (scores[i] - sum(adjacent) / len(adjacent))
                result[i] = min(1.0, max(0.0, value))
    return result


def cross_calibrate(raw, records):
    import numpy as np
    import sklearn
    from sklearn.ensemble import HistGradientBoostingClassifier
    from threadpoolctl import threadpool_limits

    bundles, fold_of, base_width, features = prepare(records)
    # Fit once per excluded pair. Either member can serve as outer test or inner calibration.
    folds = [{key: rows for key, rows in bundles.items() if fold_of[key] == i} for i in range(5)]
    predictions = {}
    baseline_units = defaultdict(lambda: [[0, 0, 0], [0, 0, 0]])
    methods = ('baseline', 'ensemble', 'ensemble_peaks', 'review')
    totals = {name: ([], []) for name in methods}
    report_folds, rendered = [], {}
    with threadpool_limits(limits=3):
        for omitted in combinations(range(5), 2):
            keys = [key for key in bundles if fold_of[key] not in omitted]
            train = np.concatenate([features[key][[r['label'] is not None for r in bundles[key]], :base_width]
                                    for key in keys])
            labels = [row['label'] for key in keys for row in bundles[key] if row['label'] is not None]
            model = HistGradientBoostingClassifier(max_iter=170, learning_rate=.07, max_leaf_nodes=18,
                                                   min_samples_leaf=35, l2_regularization=.7,
                                                   early_stopping=False, random_state=SEED)
            model.fit(train, labels)
            omitted_keys = [key for key in bundles if fold_of[key] in omitted]
            out = model.predict_proba(np.concatenate([features[key][:, :base_width] for key in omitted_keys]))[:, 1]
            stops = np.cumsum([0, *(len(bundles[key]) for key in omitted_keys)])
            predictions[omitted] = {key: out[stops[i]:stops[i + 1]] for i, key in enumerate(omitted_keys)}
            print('Fitted excluding', omitted, flush=True)

    for test, test_rows in enumerate(folds):
        inner = [i for i in range(5) if i != test]
        validation = {key: rows for i in inner for key, rows in folds[i].items()}
        inner_predictions = [predictions[tuple(sorted((test, val)))] for val in inner]
        validation_scores = {key: model[key] for i, model in zip(inner, inner_predictions) for key in folds[i]}
        ensemble = {key: np.mean([model[key] for model in inner_predictions], axis=0) for key in test_rows}
        base_val = (test + 1) % 5
        base = predictions[tuple(sorted((test, base_val)))]
        prior = length_prior(record for key, record in records.items()
                             if key in fold_of and fold_of[key] not in (test, base_val))
        baseline_cutoff = best_threshold(folds[base_val], base)
        baseline_cutoff, baseline_weight = choose_sequence(folds[base_val], base, baseline_cutoff, prior)
        baseline = {key: decisions(rows, base[key], baseline_cutoff, baseline_weight, prior)
                    for key, rows in test_rows.items()}

        cutoff = best_threshold(validation, validation_scores)
        candidates = []
        for weight in (0, .12, .25, .5):
            scored = {key: highlight_peaks(rows, validation_scores[key], weight) for key, rows in validation.items()}
            threshold = best_threshold(validation, scored)
            scores, labels = zip(*known_scores(validation, scored))
            candidates.append((metrics(scores, labels, threshold)['f1'], weight, threshold, scored))
        _, weight, adjusted_cutoff, adjusted_validation = max(candidates, key=lambda option: option[0])
        review_cutoff = best_threshold(validation, adjusted_validation, review=True)
        adjusted = {key: highlight_peaks(rows, ensemble[key], weight) for key, rows in test_rows.items()}
        model_scores = dict(baseline=baseline, ensemble=ensemble, ensemble_peaks=adjusted, review=adjusted)
        cutoffs = dict(baseline=.5, ensemble=cutoff, ensemble_peaks=adjusted_cutoff, review=review_cutoff)
        fold_result = {}
        for name in methods:
            scores, labels = zip(*known_scores(test_rows, model_scores[name]))
            fold_result[name] = metrics(scores, labels, cutoffs[name])
            totals[name][0].extend(score >= cutoffs[name] for score in scores)
            totals[name][1].extend(labels)
        for key, rows in test_rows.items():
            rendered[key] = {name: segments(records[key], rows, model_scores[name][key], cutoffs[name])
                             for name in ('ensemble_peaks', 'review')}
            unit = baseline_units[records[key]['quipu_id']]
            for index, name in enumerate(('ensemble_peaks', 'baseline')):
                scores, labels = zip(*known_scores({key: rows}, model_scores[name]))
                stats = metrics(scores, labels, cutoffs[name])
                for i, kind in enumerate(('tp', 'fp', 'fn')):
                    unit[index][i] += stats[kind]
        report_folds.append(dict(fold=test, peak_weight=weight, thresholds=cutoffs, metrics=fold_result))
        print('Fold', test, {name: round(m['f1'], 4) for name, m in fold_result.items()}, weight, flush=True)

    result = {name: metrics(scores, labels, .5) for name, (scores, labels) in totals.items()}
    interval = paired_f1_interval(baseline_units, SEED)
    print(result, flush=True)
    print('Paired F1 interval', interval, flush=True)
    return dict(schema_version=1, input_sha256=hashlib.sha256(raw).hexdigest(), seed=SEED,
                versions=dict(numpy=np.__version__, sklearn=sklearn.__version__), test_records=len(bundles),
                edges=len(totals['baseline'][1]), folds=report_folds, methods=result, paired_f1_interval=interval,
                records=rendered)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cross-calibrate', action='store_true')
    options = parser.parse_args()
    raw = (OUTPUT / 'visual-search.json').read_bytes()
    source = json.loads(raw)
    experiment = cross_calibrate if options.cross_calibrate else search
    report = experiment(raw, source['records'])
    report['revision'] = source['parameters']['revision']
    filename = 'cross-calibrated-segmentation.json' if options.cross_calibrate else 'context-segmentation.json'
    write_json(OUTPUT / filename, report)
