"""Evaluate stacked cord-boundary experts with nested, QU-grouped predictions."""

import argparse
import hashlib
import json
from collections import defaultdict
from itertools import combinations

from context_segmentation import prepare
from refine_segmentation import SEED, best_threshold, contiguous_edge_spans, known_scores
from run import OUTPUT, write_json
from segmentation import metrics, paired_f1_interval


EXPERTS = ('color', 'numbers', 'physical', 'order', 'joint', 'wider_context')
BASE_METHODS = ('joint_expert', 'expert_mean', 'stack_scores', 'stack_features', 'stack_blend')
TIER_METHODS = ('stack_scores', 'stack_features', 'stack_blend', 'joint_expert')


def expert_columns(row, base_width, total_width):
    size = 0
    columns = {}
    for name, channel in zip(EXPERTS[:4], row['features'], strict=True):
        columns[name] = slice(size, size + len(channel))
        size += len(channel)
    # The raw thread and knot features precede the positional entries in full_rows.
    columns['physical'] = [*range(columns['physical'].start, columns['physical'].stop),
                           *range(size, size + row['physical_extra_count'])]
    columns['joint'] = slice(0, base_width)
    columns['wider_context'] = slice(0, total_width)
    return columns


def nested_plan(test, calibration, count=5):
    development = tuple(fold for fold in range(count) if fold not in (test, calibration))
    return {inner_test: tuple(fold for fold in development if fold != inner_test) for inner_test in development}


def boundary_embedding(rows, scores):
    """Encode the experts' scores and local context using only this cord sequence."""
    import numpy as np
    from scipy.stats import rankdata

    result = np.empty((len(scores), 6 * scores.shape[1] + 2), dtype=np.float32)
    for a, b in contiguous_edge_spans(rows):
        span = scores[a:b]
        width = len(span)
        neighbor = np.full_like(span, np.nan)
        previous = np.concatenate((neighbor[:1], span[:-1]))
        following = np.concatenate((span[1:], neighbor[:1]))
        midpoint = np.broadcast_to(np.median(span, axis=0), span.shape)
        ranks = rankdata(span, axis=0, method='average') / width
        dispersion = span.std(axis=1, keepdims=True)
        result[a:b] = np.column_stack((span, previous, following, ranks, midpoint, span - midpoint,
                                      dispersion, np.full(width, np.log1p(width))))
    return result


def train_experts(features, bundles, folds, base_width):
    import numpy as np
    from sklearn.ensemble import HistGradientBoostingClassifier

    sample = next(iter(bundles.values()))[0]
    columns = expert_columns(sample, base_width, next(iter(features.values())).shape[1])
    predictions = {}
    for fit in combinations(range(len(folds)), 2):
        train_keys = [key for i in fit for key in folds[i]]
        holdout_keys = [key for i, fold in enumerate(folds) if i not in fit for key in fold]
        train = np.concatenate([features[key][[row['label'] is not None for row in bundles[key]]]
                                for key in train_keys])
        truth = [row['label'] for key in train_keys for row in bundles[key] if row['label'] is not None]
        held_out = np.concatenate([features[key] for key in holdout_keys])
        scores = []
        for name in EXPERTS:
            wide = name in ('joint', 'wider_context')
            model = HistGradientBoostingClassifier(max_iter=170 if wide else 110, learning_rate=.07,
                                                   max_leaf_nodes=18 if wide else 12, min_samples_leaf=35,
                                                   l2_regularization=.7, early_stopping=False, random_state=SEED)
            model.fit(train[:, columns[name]], truth)
            scores.append(model.predict_proba(held_out[:, columns[name]])[:, 1])
        matrix = np.column_stack(scores)
        stops = np.cumsum([0, *(len(bundles[key]) for key in holdout_keys)])
        predictions[fit] = {key: boundary_embedding(bundles[key], matrix[stops[i]:stops[i + 1]])
                            for i, key in enumerate(holdout_keys)}
        print('Experts trained on folds', fit, flush=True)
    return predictions


def make_meta_model(backend):
    if backend == 'xgboost':
        from xgboost import XGBClassifier

        return XGBClassifier(n_estimators=145, max_depth=3, learning_rate=.05, min_child_weight=20,
                             colsample_bytree=.8, reg_lambda=5, tree_method='hist', max_bin=128, n_jobs=3,
                             eval_metric='logloss', random_state=SEED)
    from sklearn.ensemble import HistGradientBoostingClassifier

    return HistGradientBoostingClassifier(max_iter=145, max_leaf_nodes=9, learning_rate=.05,
                                          min_samples_leaf=60, l2_regularization=2, early_stopping=False,
                                          random_state=SEED)


def stack_split(test, calibration, folds, features, base_width, expert_predictions, backend):
    import numpy as np

    training = nested_plan(test, calibration, len(folds))
    training_records = [(key, fit, rows) for side, fit in training.items() for key, rows in folds[side].items()]
    train_emb = np.concatenate([expert_predictions[fit][key] for key, fit, _ in training_records])
    base_features = np.concatenate([features[key][:, :base_width] for key, _, _ in training_records])
    labels = [row['label'] for _, _, rows in training_records for row in rows]
    known = [label is not None for label in labels]
    y_train = [label for label in labels if label is not None]
    meta, meta_context = make_meta_model(backend), make_meta_model(backend)
    meta.fit(train_emb[known], y_train)
    meta_context.fit(np.column_stack((train_emb, base_features))[known], y_train)

    keys = [*folds[calibration], *folds[test]]
    known_features = np.concatenate([features[key][:, :base_width] for key in keys])
    stops = np.cumsum([0, *(len(features[key]) for key in keys)])
    source_embeddings = [np.concatenate([expert_predictions[fit][key] for key in keys])
                         for fit in training.values()]
    joint = np.mean([x[:, EXPERTS.index('joint')] for x in source_embeddings], axis=0)
    expert_mean = np.mean([x[:, :len(EXPERTS)].mean(axis=1) for x in source_embeddings], axis=0)
    stack = np.mean([meta.predict_proba(x)[:, 1] for x in source_embeddings], axis=0)
    context = np.mean([meta_context.predict_proba(np.column_stack((x, known_features)))[:, 1]
                       for x in source_embeddings], axis=0)
    arrays = (joint, expert_mean, stack, context, (joint + context) / 2)
    scores = {name: {key: array[stops[i]:stops[i + 1]] for i, key in enumerate(keys)}
              for name, array in zip(BASE_METHODS, arrays, strict=True)}
    return scores


def summary_curves(pooled):
    """Describe the tradeoff on held-out scores without selecting operating points for deployment."""
    from sklearn.metrics import precision_recall_curve

    result = {}
    for name, (scores, labels) in pooled.items():
        precision, recall, _ = precision_recall_curve(labels, scores)
        result[name] = dict(max_recall_at_60_precision=float(max(recall[precision >= .60], default=0)),
                            max_precision_at_52_81_recall=float(max(precision[recall >= 3080 / 5832], default=0)))
    return result


def gate_tiers(scores, review_name, review_cutoff, candidate_name):
    """Give high-confidence proposals priority when admitting additional candidates."""
    review = scores[review_name]
    candidates = scores[candidate_name]
    return {key: [1.0 if high >= review_cutoff else wider
                  for high, wider in zip(review[key], values, strict=True)]
            for key, values in candidates.items()}


def choose_tiers(validation, scores):
    reviews = []
    for name in TIER_METHODS:
        cutoff = best_threshold(validation, scores[name], review=True)
        pred, truth = zip(*known_scores(validation, scores[name]))
        stats = metrics(pred, truth, cutoff)
        reviews.append((stats['recall'], stats['precision'], name, cutoff))
    _, _, review_name, review_cutoff = max(reviews)

    candidates = []
    for name in TIER_METHODS:
        proposed = gate_tiers(scores, review_name, review_cutoff, name)
        cutoff = best_threshold(validation, proposed)
        pred, truth = zip(*known_scores(validation, proposed))
        candidates.append((metrics(pred, truth, cutoff)['f1'], name, cutoff))
    _, candidate_name, candidate_cutoff = max(candidates)
    return dict(review_expert=review_name, review_threshold=review_cutoff,
                candidate_expert=candidate_name, candidate_threshold=candidate_cutoff)


def benchmark(raw, records, baseline, backend):
    import numpy as np
    import sklearn
    from threadpoolctl import threadpool_limits

    bundles, fold_of, base_width, features = prepare(records, use_context=True)
    folds = [{key: rows for key, rows in bundles.items() if fold_of[key] == fold} for fold in range(5)]
    methods = (*BASE_METHODS, 'stack_review', 'tiered', 'tiered_review')
    pooled = {name: ([], []) for name in methods}
    raw_scores = {name: ([], []) for name in (*BASE_METHODS, 'tiered')}
    trials = []
    paired = {name: defaultdict(lambda: [[0, 0, 0], [0, 0, 0]]) for name in ('stack_blend', 'tiered')}
    tiers = defaultdict(lambda: [0, 0])

    with threadpool_limits(limits=3):
        expert_predictions = train_experts(features, bundles, folds, base_width)
        for test, test_rows in enumerate(folds):
            validation = {key: rows for i, fold in enumerate(folds) if i != test for key, rows in fold.items()}
            val_scores = {name: {} for name in BASE_METHODS}
            test_versions = {name: defaultdict(list) for name in BASE_METHODS}
            for calibration, calibration_rows in enumerate(folds):
                if calibration == test:
                    continue
                fit = stack_split(test, calibration, folds, features, base_width, expert_predictions, backend)
                for name, scores in fit.items():
                    val_scores[name].update((key, scores[key]) for key in calibration_rows)
                    for key in test_rows:
                        test_versions[name][key].append(scores[key])

            scores = {name: {key: np.mean(versions, axis=0) for key, versions in test_versions[name].items()}
                      for name in BASE_METHODS}
            thresholds = {name: best_threshold(validation, vals) for name, vals in val_scores.items()}
            thresholds['stack_review'] = best_threshold(validation, val_scores['stack_blend'], review=True)
            scores['stack_review'] = scores['stack_blend']
            tier_plan = choose_tiers(validation, val_scores)
            scores['tiered'] = gate_tiers(scores, tier_plan['review_expert'], tier_plan['review_threshold'],
                                        tier_plan['candidate_expert'])
            scores['tiered_review'] = scores[tier_plan['review_expert']]
            thresholds['tiered'], thresholds['tiered_review'] = tier_plan['candidate_threshold'], tier_plan['review_threshold']
            fold_result = {}
            for name in methods:
                pred, truth = zip(*known_scores(test_rows, scores[name]))
                fold_result[name] = metrics(pred, truth, thresholds[name])
                pooled[name][0].extend(score >= thresholds[name] for score in pred)
                pooled[name][1].extend(truth)
                if name in raw_scores:
                    raw_scores[name][0].extend(pred)
                    raw_scores[name][1].extend(truth)

            for key, rows in test_rows.items():
                reference_cuts = {cut['right'] for cut in baseline['records'][key]['ensemble_peaks']['cuts']}
                units = {name: bins[records[key]['quipu_id']] for name, bins in paired.items()}
                for i, row in enumerate(rows):
                    truth = row['label']
                    if truth is not None:
                        high = scores['tiered_review'][key][i] >= thresholds['tiered_review']
                        accepted = scores['tiered'][key][i] >= thresholds['tiered']
                        tier = 'high' if high else 'general' if accepted else 'below'
                        tiers[tier][0] += truth
                        tiers[tier][1] += 1
                        for name, unit in units.items():
                            model_accepts = scores[name][key][i] >= thresholds[name]
                            for counts, selected in zip(unit, (model_accepts, row['right'] in reference_cuts)):
                                if selected:
                                    counts[0 if truth else 1] += 1
                                elif truth:
                                    counts[2] += 1
            trials.append(dict(fold=test, thresholds=thresholds, tier_plan=tier_plan, metrics=fold_result))
            print('Outer test fold', test, {name: round(score['f1'], 4) for name, score in fold_result.items()}, flush=True)

    methods_result = {name: metrics(scores, labels, .5) for name, (scores, labels) in pooled.items()}
    intervals = {name: paired_f1_interval(units, SEED) for name, units in paired.items()}
    versions = dict(numpy=np.__version__, sklearn=sklearn.__version__)
    if backend == 'xgboost':
        import xgboost

        versions['xgboost'] = xgboost.__version__
    return dict(input_sha256=hashlib.sha256(raw).hexdigest(), seed=SEED, backend=backend, versions=versions,
                experts=EXPERTS, folds=trials, test_records=len(bundles), edges=len(pooled['stack_blend'][1]),
                methods=methods_result, tiers=dict(tiers), reference=baseline['methods']['ensemble_peaks'],
                paired_f1_intervals=intervals, retrospective_frontier=summary_curves(raw_scores))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--meta', choices=('xgboost', 'hist'), default='xgboost')
    args = parser.parse_args()
    raw = (OUTPUT / 'visual-search.json').read_bytes()
    source = json.loads(raw)
    baseline = json.loads((OUTPUT / 'cross-calibrated-segmentation.json').read_bytes())
    if baseline['input_sha256'] != hashlib.sha256(raw).hexdigest() or baseline['seed'] != SEED:
        raise ValueError('Refresh the benchmark with python analysis/context_segmentation.py --cross-calibrate')
    report = benchmark(raw, source['records'], baseline, args.meta)
    report['revision'] = source['parameters']['revision']
    write_json(OUTPUT / 'stacked-segmentation.json', report)
    print(report['methods'], flush=True)
    print('Retrospective frontier', report['retrospective_frontier'], flush=True)
    print('Paired deltas against previous ensemble', report['paired_f1_intervals'], flush=True)


if __name__ == '__main__':
    main()
