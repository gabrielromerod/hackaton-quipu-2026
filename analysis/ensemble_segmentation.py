"""Compare specialized cord experts and learned mixtures in held-out QU folds."""

import hashlib
import json
from collections import Counter, defaultdict
from contextlib import closing
from itertools import combinations
from math import log1p
from statistics import mean, median

from context_segmentation import components, highlight_peaks, prepare
from documentary_patterns import ordered
from refine_segmentation import SEED, THRESHOLDS, best_threshold, contiguous_edge_spans, known_scores, numeric
from retrieval import color
from run import OUTPUT, SOURCE, connect, write_json
from segmentation import metrics, observed_measure, paired_f1_interval, segments
from stack_segmentation import EXPERTS, boundary_embedding, expert_columns, make_meta_model, nested_plan, stack_split


SPECIALISTS = ('subtotals', 'branches', 'knot_layout', 'rhythm', 'record_profile', 'template_neighbors',
               'structure_xgb', 'archive_xgb')
LIBRARY = (*EXPERTS, *SPECIALISTS)
MEMBERS = ('six_experts', 'mean', 'weighted', 'stack', 'structure_xgb', 'archive_xgb')


def knot_locations():
    """Read positions along a cord from accepted knots and their source clusters."""
    locations = defaultdict(set)
    with closing(connect(SOURCE / 'large/quipus.sqlite')) as db:
        for source in ('okr', 'as1_as9'):
            sql = f'''SELECT a.cord_id, k.CLUSTER_ID, kc.START_POS
                      FROM accepted_knot a
                      JOIN cord c ON a.cord_id=c.cord_id AND a.quipu_id=c.quipu_id AND c.okr_level=1
                      JOIN {source}_knot k ON k.quipu_id=a.quipu_id AND k.KNOT_ID=a.okr_knot_id
                                          AND a.cord_id=(? || k.CORD_ID)
                      JOIN {source}_knot_cluster kc ON kc.quipu_id=k.quipu_id AND kc.CORD_ID=k.CORD_ID
                                                  AND kc.CLUSTER_ID=k.CLUSTER_ID'''
            for cord_id, cluster, position in db.execute(sql, (f'{source}:cord:',)):
                locations[cord_id, cluster].add(numeric(position))
    positions = defaultdict(list)
    for (cord_id, _), measurements in locations.items():
        if len(measurements) == 1 and None not in measurements:
            positions[cord_id].append(next(iter(measurements)))
    return {cord_id: sorted(values) for cord_id, values in positions.items()}


def branch_profile(parent, children):
    queue = list(children[parent['cord_id']])
    descendants = []
    while queue:
        cord = queue.pop()
        descendants.append(cord)
        queue.extend(children[cord['cord_id']])
    direct = children[parent['cord_id']]
    values = [cord['total_value'] for cord in direct if cord['total_value'] is not None]
    same_color = [color(cord) == color(parent) for cord in direct if color(parent) and color(cord)]
    total = log1p(sum(values)) if direct and len(values) == len(direct) else None
    return (len(direct), len(descendants), max((c['okr_level'] - 1 for c in descendants), default=0),
            len(values) / len(direct) if direct else None, total,
            sum(same_color) / len(same_color) if same_color else None)


def knot_profile(cord, positions):
    length = observed_measure(cord, 'length_cm')
    if not positions:
        return (0, None, None, None, None, None)
    return (len(positions), log1p(positions[0]), log1p(positions[-1]),
            log1p(positions[-1] - positions[0]), positions[0] / length if length else None,
            positions[-1] / length if length else None)


def contrast_features(left, right):
    return (*left, *right, *(abs(a - b) if a is not None and b is not None else None
                             for a, b in zip(left, right, strict=True)))


def unsupervised_profile(cords):
    colors = [color(cord) for cord in cords]
    values = [cord['total_value'] for cord in cords if cord['total_value'] is not None]
    lengths = [x for cord in cords if (x := observed_measure(cord, 'length_cm')) is not None]
    frequencies = Counter(hue for hue in colors if hue)
    valid_neighbors = [a == b for a, b in zip(colors, colors[1:]) if a and b]
    return (log1p(len(cords)), len(frequencies) / len(cords), frequencies.total() / len(cords),
            max(frequencies.values(), default=0) / len(cords),
            sum(valid_neighbors) / len(valid_neighbors) if valid_neighbors else None,
            len(values) / len(cords), median(values) if values else None,
            len(lengths) / len(cords), median(lengths) if lengths else None)


def specialist_blocks(record, rows, locations):
    cords = ordered(record)
    by_id = {cord['cord_id']: cord for cord in cords}
    children = defaultdict(list)
    for cord in record['cords']:
        if cord['parent_cord_id'] and cord['okr_level'] > 1:
            children[cord['parent_cord_id']].append(cord)
    branches = {key: branch_profile(cord, children) for key, cord in by_id.items()}
    knot_shapes = {key: knot_profile(cord, locations.get(key, ())) for key, cord in by_id.items()}
    profile = unsupervised_profile(cords)
    for begin, end in contiguous_edge_spans(rows):
        span = rows[begin:end]
        ordered_cords = [by_id[span[0]['left']], *(by_id[row['right']] for row in span)]
        numbers = [cord['total_value'] for cord in ordered_cords]
        hues = [color(cord) for cord in ordered_cords]
        for pivot, row in enumerate(span, 1):
            totals = []
            for width in (1, 2, 3, 4, 6):
                a, b = numbers[max(0, pivot - width):pivot], numbers[pivot:pivot + width]
                left = log1p(sum(a)) if len(a) == width and None not in a else None
                right = log1p(sum(b)) if len(b) == width and None not in b else None
                totals.extend(contrast_features((left,), (right,)))
            a, b = row['left'], row['right']
            rhythm = []
            for width in range(2, 11):
                left = hues[max(0, pivot - width):pivot]
                right = hues[pivot:pivot + width]
                if len(left) == width and len(right) == width and None not in (*left, *right):
                    rhythm.extend((sum(x == y for x, y in zip(left, right)) / width,
                                   int(tuple(left) == tuple(right) and len(set(left)) > 1)))
                else:
                    rhythm.extend((None, None))
            tones = [components(hues[i]) for i in (pivot - 1, pivot)]
            shared = len(tones[0] & tones[1]) / len(tones[0] | tones[1]) if all(tones) else None
            yield (totals, contrast_features(branches[a], branches[b]), contrast_features(knot_shapes[a], knot_shapes[b]),
                   (*rhythm, shared), profile)


def feature_library(records, bundles, features, base_width):
    import numpy as np

    locations = knot_locations()
    first = next(iter(bundles))
    old_width = features[first].shape[1]
    columns = expert_columns(bundles[first][0], base_width, old_width)
    # Geometric distance uses a smaller view of stable edge and record descriptors.
    fixed = next(specialist_blocks(records[first], bundles[first], locations))
    start = old_width
    for name, block in zip(SPECIALISTS[:5], fixed, strict=True):
        columns[name] = slice(start, start + len(block))
        start += len(block)
    expanded = {}
    for key, rows in bundles.items():
        extra = [[value for block in blocks for value in block]
                 for blocks in specialist_blocks(records[key], rows, locations)]
        expanded[key] = np.column_stack((features[key], np.asarray(extra, dtype=float)))
    for name in ('rhythm', 'record_profile'):
        domain = columns[name]
        columns[name] = [*range(columns['color'].start, columns['color'].stop),
                         *range(columns['order'].start, columns['order'].stop), *range(domain.start, domain.stop)]
    profile = columns['record_profile'][-len(fixed[-1]):]
    columns['template_neighbors'] = [*range(columns['order'].start), *profile]
    columns['structure_xgb'] = columns['archive_xgb'] = slice(0, start)
    return expanded, columns, len(locations)


def archive_indicators(records, train_keys, test_keys):
    import numpy as np
    from sklearn.preprocessing import OneHotEncoder

    keys = (*train_keys, *test_keys)
    attrs = [(records[key]['provenance'] or '', records[key]['museum'] or '') for key in keys]
    encoder = OneHotEncoder(min_frequency=4, handle_unknown='ignore', sparse_output=False, dtype=np.float32)
    encoder.fit(attrs[:len(train_keys)])
    data = encoder.transform(attrs)
    return dict(zip(keys, data, strict=True))


def make_specialist(name):
    from sklearn.ensemble import HistGradientBoostingClassifier

    if name in ('structure_xgb', 'archive_xgb'):
        from xgboost import XGBClassifier

        return XGBClassifier(n_estimators=185, max_depth=4, learning_rate=.06, min_child_weight=15,
                             colsample_bytree=.75, reg_lambda=4, tree_method='hist', max_bin=128,
                             n_jobs=3, eval_metric='logloss', random_state=SEED)
    wide = name in ('joint', 'wider_context')
    return HistGradientBoostingClassifier(max_iter=170 if wide else 110, learning_rate=.07,
                                         max_leaf_nodes=18 if wide else 12, min_samples_leaf=35,
                                         l2_regularization=.7, early_stopping=False, random_state=SEED)


def fit_library(records, bundles, folds, unlabeled_folds, features, columns):
    import numpy as np
    from sklearn.impute import SimpleImputer
    from sklearn.neighbors import KNeighborsClassifier
    from sklearn.pipeline import make_pipeline
    from sklearn.preprocessing import StandardScaler

    predictions, six_predictions = {}, {}
    for fit in combinations(range(len(folds)), 2):
        train_keys = [key for i in fit for key in folds[i]]
        holdout_keys = [key for i, fold in enumerate(folds) if i not in fit for key in fold]
        holdout_keys.extend(key for i, fold in enumerate(unlabeled_folds) if i not in fit for key in fold)
        observed = {key: [row['label'] is not None for row in bundles[key]] for key in train_keys}
        train = np.concatenate([features[key][observed[key]] for key in train_keys])
        truth = np.asarray([row['label'] for key in train_keys for row in bundles[key] if row['label'] is not None])
        holdout = np.concatenate([features[key] for key in holdout_keys])
        scores = []
        for name in LIBRARY:
            x, y = train[:, columns[name]], holdout[:, columns[name]]
            if name == 'archive_xgb':
                encoding = archive_indicators(records, train_keys, holdout_keys)
                archive_train = np.repeat([encoding[key] for key in train_keys],
                                          [sum(observed[key]) for key in train_keys], axis=0)
                archive_holdout = np.repeat([encoding[key] for key in holdout_keys],
                                            [len(bundles[key]) for key in holdout_keys], axis=0)
                x, y = np.column_stack((x, archive_train)), np.column_stack((y, archive_holdout))
            if name == 'template_neighbors':
                model = make_pipeline(SimpleImputer(strategy='median', add_indicator=True), StandardScaler(),
                                      KNeighborsClassifier(n_neighbors=65, weights='distance', n_jobs=3))
            else:
                model = make_specialist(name)
            model.fit(x, truth)
            scores.append(model.predict_proba(y)[:, 1])
        matrix = np.column_stack(scores)
        stops = np.cumsum([0, *(len(bundles[key]) for key in holdout_keys)])
        flat = {key: matrix[stops[i]:stops[i + 1]] for i, key in enumerate(holdout_keys)}
        predictions[fit] = {key: boundary_embedding(bundles[key], scores) for key, scores in flat.items()}
        six_predictions[fit] = {key: boundary_embedding(bundles[key], scores[:, :len(EXPERTS)]) for key, scores in flat.items()}
        print('Fitted', len(LIBRARY), 'experts on folds', fit, flush=True)
    return predictions, six_predictions


def learned_weights(scores, labels):
    """Fit a probability mixture with nonnegative weights that add to one."""
    import numpy as np
    from scipy.optimize import minimize

    scores = np.asarray(scores, dtype=float).clip(1e-6, 1 - 1e-6)
    labels = np.asarray(labels, dtype=float)
    width = scores.shape[1]
    equal = np.full(width, 1 / width)

    def loss(weights):
        pred = (scores @ weights).clip(1e-6, 1 - 1e-6)
        error = -(labels * np.log(pred) + (1 - labels) * np.log1p(-pred)).mean()
        grad = scores.T @ ((pred - labels) / (pred * (1 - pred))) / len(labels)
        return error + .01 * ((weights - equal) ** 2).sum(), grad + .02 * (weights - equal)

    constraint = {'type': 'eq', 'fun': lambda w: w.sum() - 1, 'jac': lambda w: np.ones_like(w)}
    fit = minimize(loss, equal, method='SLSQP', jac=True, constraints=constraint, bounds=[(0, 1)] * width,
                   options={'ftol': 1e-9, 'maxiter': 100})
    if not fit.success:
        raise ValueError(f'Ensemble weight fitting failed: {fit.message}')
    return fit.x.clip(0, 1) / fit.x.clip(0, 1).sum()


def rotation_scores(test, calibration, folds, unlabeled, old_features, features, base_width, predictions, six_predictions):
    import numpy as np

    plan = nested_plan(test, calibration, len(folds))
    paths = [(key, fit, rows) for side, fit in plan.items() for key, rows in folds[side].items()]
    embed = np.concatenate([predictions[fit][key] for key, fit, _ in paths])
    observable = np.concatenate([features[key] for key, _, _ in paths])
    labels = [row['label'] for _, _, rows in paths for row in rows]
    keep = [label is not None for label in labels]
    truth = [label for label in labels if label is not None]
    weights = learned_weights(embed[keep, :len(LIBRARY)], truth)
    meta = make_meta_model('xgboost')
    meta.fit(np.column_stack((embed, observable))[keep], truth)
    reference = stack_split(test, calibration, folds, old_features, base_width, six_predictions, 'xgboost')['stack_blend']
    keys = [*folds[calibration], *folds[test]]
    features_out = np.concatenate([features[key] for key in keys])
    scores = [np.concatenate([predictions[fit][key] for key in keys]) for fit in plan.values()]
    expert_mean = np.mean([part[:, :len(LIBRARY)] for part in scores], axis=0)
    stack = np.mean([meta.predict_proba(np.column_stack((part, features_out)))[:, 1] for part in scores], axis=0)
    stops = np.cumsum([0, *(len(features[key]) for key in keys)])
    arrays = (expert_mean.mean(axis=1), expert_mean @ weights, stack,
              expert_mean[:, LIBRARY.index('structure_xgb')], expert_mean[:, LIBRARY.index('archive_xgb')])
    result = {name: {key: array[stops[i]:stops[i + 1]] for i, key in enumerate(keys)}
              for name, array in zip(MEMBERS[1:], arrays, strict=True)}
    for key in unlabeled:
        expert_values = np.mean([predictions[fit][key][:, :len(LIBRARY)] for fit in plan.values()], axis=0)
        result['weighted'][key] = expert_values @ weights
    return {'six_experts': reference, **result}, weights.tolist()


def calibration_cutoff(scores, labels):
    import numpy as np

    order = np.argsort(scores)
    labels = np.asarray(labels)[order]
    tail = np.r_[np.cumsum(labels[::-1])[::-1], 0]
    positions = np.searchsorted(np.asarray(scores)[order], THRESHOLDS)
    f1 = 2 * tail[positions] / np.maximum(1, len(labels) - positions + int(labels.sum()))
    index = len(f1) - 1 - np.argmax(f1[::-1])
    return float(f1[index]), THRESHOLDS[index]


def choose_mix(validation, scores):
    import numpy as np

    names = ('six_experts', 'weighted', 'stack', 'structure_xgb', 'archive_xgb')
    options = [((name, 1.0),) for name in names]
    options += [((a, weight), (b, 1 - weight)) for a, b in combinations(names, 2) for weight in (.25, .5, .75)]
    matrices = {name: np.asarray([p for p, _ in known_scores(validation, scores[name])]) for name in names}
    _, labels = zip(*known_scores(validation, scores[names[0]]))
    results = [(*calibration_cutoff(sum(matrices[name] * weight for name, weight in recipe), labels), recipe)
               for recipe in options]
    return max(results, key=lambda option: option[0])[1:]


def mix(scores, recipe, keys):
    return {key: sum(scores[name][key] * weight for name, weight in recipe) for key in keys}


def tune_local_adjustment(validation, scores):
    candidates = []
    for weight in (0, .12, .25, .5):
        adjusted = {key: highlight_peaks(rows, scores[key], weight) for key, rows in validation.items()}
        values, labels = zip(*known_scores(validation, adjusted))
        f1, threshold = calibration_cutoff(values, labels)
        candidates.append((f1, weight, threshold))
    _, weight, threshold = max(candidates, key=lambda option: option[0])
    return weight, threshold


def compare(raw, records):
    import numpy as np
    import sklearn
    import xgboost
    from threadpoolctl import threadpool_limits

    bundles, fold_of, base_width, old_features = prepare(records, use_context=True, include_unlabeled=True)
    labeled = {key: rows for key, rows in bundles.items() if any(row['label'] is not None for row in rows)}
    folds = [{key: rows for key, rows in labeled.items() if fold_of[key] == index} for index in range(5)]
    unlabeled_folds = [{key: rows for key, rows in bundles.items() if key not in labeled and fold_of[key] == index}
                       for index in range(5)]
    features, columns, positions_covered = feature_library(records, bundles, old_features, base_width)
    methods = (*MEMBERS, 'selected_mix', 'review', 'weighted_peaks', 'weighted_review')
    pooled = {name: ([], []) for name in methods}
    paired = {name: defaultdict(lambda: [[0, 0, 0], [0, 0, 0]])
              for name in ('weighted', 'weighted_peaks', 'selected_mix')}
    fold_results, weights_per_rotation, overlays = [], [], {}
    with threadpool_limits(limits=3):
        predictions, six_predictions = fit_library(records, bundles, folds, unlabeled_folds, features, columns)
        for test, test_rows in enumerate(folds):
            unlabeled = unlabeled_folds[test]
            validation = {key: rows for i, fold in enumerate(folds) if i != test for key, rows in fold.items()}
            val_scores = {name: {} for name in MEMBERS}
            runs = {name: defaultdict(list) for name in MEMBERS}
            for calibration, validation_fold in enumerate(folds):
                if test == calibration:
                    continue
                scores, weights = rotation_scores(test, calibration, folds, unlabeled, old_features, features, base_width,
                                                 predictions, six_predictions)
                weights_per_rotation.append(dict(test=test, calibration=calibration, weights=dict(zip(LIBRARY, weights))))
                for name, predictions_by_key in scores.items():
                    val_scores[name].update((key, predictions_by_key[key]) for key in validation_fold)
                    for key in test_rows:
                        runs[name][key].append(predictions_by_key[key])
                for key in unlabeled:
                    runs['weighted'][key].append(scores['weighted'][key])
            test_scores = {name: {key: np.mean(values, axis=0) for key, values in results.items()}
                           for name, results in runs.items()}
            thresholds = {name: best_threshold(validation, val_scores[name]) for name in MEMBERS}
            thresholds['selected_mix'], recipe = choose_mix(validation, val_scores)
            test_scores['selected_mix'] = mix(test_scores, recipe, test_rows)
            thresholds['review'] = best_threshold(validation, mix(val_scores, recipe, validation), review=True)
            test_scores['review'] = test_scores['selected_mix']
            thresholds['weighted_review'] = best_threshold(validation, val_scores['weighted'], review=True)
            test_scores['weighted_review'] = test_scores['weighted']
            peak_weight, thresholds['weighted_peaks'] = tune_local_adjustment(validation, val_scores['weighted'])
            test_scores['weighted_peaks'] = {key: highlight_peaks(rows, test_scores['weighted'][key], peak_weight)
                                             for key, rows in test_rows.items()}
            fold_metrics = {}
            for name in methods:
                pred, truth = zip(*known_scores(test_rows, test_scores[name]))
                fold_metrics[name] = metrics(pred, truth, thresholds[name])
                pooled[name][0].extend(score >= thresholds[name] for score in pred)
                pooled[name][1].extend(truth)
            for key, rows in {**test_rows, **unlabeled}.items():
                overlays[key] = {mode: segments(records[key], rows, test_scores['weighted'][key], thresholds[mode],
                                                include_pair_evidence=True)
                                 for mode in ('weighted', 'weighted_review')}
                overlays[key].update(fold=test, known_edges=sum(row['label'] is not None for row in rows), edges=len(rows))
            for key, rows in test_rows.items():
                reference = 'six_experts'
                reference_pred, truth = zip(*known_scores({key: rows}, test_scores[reference]))
                reference_counts = metrics(reference_pred, truth, thresholds[reference])
                for name, by_qu in paired.items():
                    unit = by_qu[records[key]['quipu_id']]
                    pred, truth = zip(*known_scores({key: rows}, test_scores[name]))
                    counts = metrics(pred, truth, thresholds[name])
                    for j, field in enumerate(('tp', 'fp', 'fn')):
                        unit[0][j] += counts[field]
                        unit[1][j] += reference_counts[field]
            fold_results.append(dict(fold=test, recipe=dict(recipe), peak_weight=peak_weight,
                                     thresholds=thresholds, metrics=fold_metrics))
            print('Outer test fold', test, {name: round(values['f1'], 4) for name, values in fold_metrics.items()},
                  'mixture', recipe, flush=True)
    result = {name: metrics(scores, labels, .5) for name, (scores, labels) in pooled.items()}
    weight_means = {name: mean(report['weights'][name] for report in weights_per_rotation) for name in LIBRARY}
    return dict(schema_version=1, input_sha256=hashlib.sha256(raw).hexdigest(), seed=SEED, experts=LIBRARY,
                primary_method='weighted', review_method='weighted_review', records=overlays,
                versions=dict(sklearn=sklearn.__version__, numpy=np.__version__, xgboost=xgboost.__version__),
                test_records=len(labeled), edges=len(pooled['six_experts'][1]), knot_position_cords=positions_covered,
                folds=fold_results, simplex_weights=weights_per_rotation, mean_weights=weight_means, methods=result,
                paired_f1_intervals={name: paired_f1_interval(units, SEED) for name, units in paired.items()})


if __name__ == '__main__':
    raw = (OUTPUT / 'visual-search.json').read_bytes()
    source = json.loads(raw)
    report = compare(raw, source['records'])
    report['revision'] = source['parameters']['revision']
    write_json(OUTPUT / 'specialized-ensemble.json', report)
    print(report['methods'], flush=True)
    print('Paired F1 intervals against the six-expert model', report['paired_f1_intervals'], flush=True)
