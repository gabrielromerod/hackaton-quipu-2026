"""Learn cord boundaries from distinct evidence channels and test on held-out QU units."""

import hashlib
import json
from collections import Counter, defaultdict
from math import exp, isfinite, log1p, sqrt
from random import Random

from documentary_patterns import ordered
from huanuco import PAIR_TOLERANCE, pair_error, pair_evidence
from retrieval import color, ordered_neighbors
from run import OUTPUT, write_json
from validate_patterns import monte_carlo


SEED = 1749
EXPERTS = ('color', 'numbers', 'physical', 'order')
THRESHOLDS = tuple(i / 100 for i in range(5, 85))


def delta(a, b):
    if a is None or b is None:
        return 0.0, 0
    return min(abs(log1p(a) - log1p(b)) / 3, 1), 1


def contrast(a, b):
    return (-1 if a == b else 1) if a and b else 0


def observed_measure(cord, field):
    value = (cord.get('source_measurement') or {}).get(field)
    try:
        value = float(value)
    except (TypeError, ValueError):
        return None
    return value if isfinite(value) and value > 0 else None


def nearby(values, index, offset):
    return values[index + offset] if 0 <= index + offset < len(values) else None


def average(values):
    return sum(values) / len(values) if values else 0.0


def recurrence(colors, index, width):
    left, right = colors[max(0, index + 1 - width):index + 1], colors[index + 1:index + 1 + width]
    matches = [int(a == b) for a, b in zip(left, right) if a and b]
    return sum(matches) / width if len(left) == width and len(right) == width else 0.0


def record_examples(record):
    cords = ordered(record)
    lookup = {c['cord_id']: i for i, c in enumerate(cords)}
    groups = {cid: group['index'] for group in record['groups'] if not group['issues'] for cid in group['cord_ids']}
    positions = {a['cord_id'] for a, _ in ordered_neighbors(cords)}
    # A gap or tie separates the context of features as well as the target edges.
    starts = [0, *(i for i, cord in enumerate(cords[1:], 1) if cords[i - 1]['cord_id'] not in positions), len(cords)]
    forks = Counter(c['parent_cord_id'] for c in record['cords'] if c['okr_level'] == 2 and c['parent_cord_id'])
    for start, end in zip(starts, starts[1:]):
        span = cords[start:end]
        hues = list(map(color, span))
        numbers = [c['total_value'] for c in span]
        logs = [log1p(v) if v is not None else None for v in numbers]
        changes = [contrast(x, y) for x, y in zip(hues, hues[1:])]
        repeat_rate = average([int(c == -1) for c in changes if c])
        for i, (a, b) in enumerate(zip(span, span[1:])):
            x, y = numbers[i:i + 2]
            shift, both = delta(x, y)
            left = [v for v in logs[max(0, i - 2):i + 1] if v is not None]
            right = [v for v in logs[i + 1:i + 4] if v is not None]
            length, length_known = delta(observed_measure(a, 'length_cm'), observed_measure(b, 'length_cm'))
            attach_a, attach_b = (observed_measure(c, 'attachment_cm') for c in (a, b))
            ga, gb = (groups.get(c['cord_id']) for c in (a, b))
            pos = lookup[a['cord_id']] + 1
            change = changes[i]
            features = [
                (change, int(change == 1), int(change == -1), repeat_rate, change * repeat_rate,
                 *(nearby(changes, i, j) or 0 for j in (-2, -1, 1, 2)),
                 contrast(nearby(hues, i, -1), hues[i + 1]), contrast(hues[i], nearby(hues, i, 2))),
                (shift, both, int(x is None), int(y is None),
                 int(both and x == y), int(both and x < y),
                 min(abs(average(left) - average(right)) / 3, 1) if left and right else 0,
                 len(left) / 3, len(right) / 3,
                 min(logs[i] / 10, 1) if logs[i] is not None else 0,
                 min(logs[i + 1] / 10, 1) if logs[i + 1] is not None else 0),
                (length, length_known, int(a['okr_classification'] == 'T'), int(b['okr_classification'] == 'T'),
                 int(bool(forks[a['cord_id']])), int(bool(forks[b['cord_id']])),
                 min(forks[a['cord_id']] / 4, 1), min(forks[b['cord_id']] / 4, 1),
                 min(abs(attach_a - attach_b) / 2, 1) if attach_a is not None and attach_b is not None else 0,
                 int(attach_a is not None and attach_b is not None)),
                (pos / len(cords), min(log1p(len(cords)) / 7, 1), int(pos == 1), int(pos == len(cords) - 1),
                 *(int((i + 1) % width == 0) for width in range(2, 9)),
                 *(recurrence(hues, i, width) for width in range(2, 9))),
            ]
            yield dict(left=a['cord_id'], right=b['cord_id'], order=a['recorded_order'],
                       change=change, label=None if ga is None or gb is None else int(ga != gb),
                       features=features)


def fit(rows, seed):
    """Regularized logistic SGD with per-coordinate step sizes."""
    size = len(rows[0][0]) + 1
    weights = [0.0] * size
    history = [1.0] * size
    order = list(range(len(rows)))
    rng = Random(seed)
    for _ in range(7):
        rng.shuffle(order)
        for i in order:
            vector, label = rows[i]
            diff = label - probability(weights, vector)
            for k, value in enumerate((1.0, *vector)):
                gradient = diff * value - 0.0007 * weights[k]
                history[k] += gradient * gradient
                weights[k] += 0.24 * gradient / sqrt(history[k])
    return weights


def probability(weights, vector):
    score = weights[0] + sum(w * v for w, v in zip(weights[1:], vector))
    return 1 / (1 + exp(-max(-25, min(25, score))))


def fit_experts(rows, seed):
    return [fit([(r['features'][i], r['label']) for r in rows], seed + i) for i in range(len(EXPERTS))]


def expert_scores(models, row):
    return [probability(model, features) for model, features in zip(models, row['features'])]


def meta_features(scores):
    return [*scores, *(a * b for i, a in enumerate(scores) for b in scores[i + 1:])]


def split_bucket(quipu, seed):
    return int.from_bytes(hashlib.sha256(f'{seed}:{quipu}'.encode()).digest()[:4], 'big') % 10


def metrics(scores, labels, threshold):
    tp = fp = fn = 0
    for score, label in zip(scores, labels):
        if score >= threshold:
            tp += label
            fp += 1 - label
        else:
            fn += label
    return dict(tp=tp, fp=fp, fn=fn, precision=tp / max(tp + fp, 1), recall=tp / max(tp + fn, 1),
                f1=2 * tp / max(2 * tp + fp + fn, 1))


def average_precision(scores, labels):
    counts = defaultdict(Counter)
    for score, label in zip(scores, labels):
        counts[score][label] += 1
    true = seen = weighted = 0
    for score in sorted(counts, reverse=True):
        bucket = counts[score]
        true += bucket[1]
        seen += bucket.total()
        weighted += bucket[1] * true / seen
    return weighted / max(true, 1)


def paired_f1_interval(units, seed):
    """Bootstrap whole QU units with the same draw for both models."""
    counts = list(units.values())
    rng = Random(seed)
    changes = []
    for _ in range(999):
        draw = rng.choices(counts, k=len(counts))
        values = []
        for m in range(2):
            tp, fp, fn = (sum(row[m][i] for row in draw) for i in range(3))
            values.append(2 * tp / max(2 * tp + fp + fn, 1))
        changes.append(values[0] - values[1])
    changes.sort()
    return [changes[24], changes[974]]


def segments(record, rows, scores, threshold, *, include_pair_evidence=False):
    cords = ordered(record)
    observed = {r['right']: r for r in rows}
    cuts = {row['right']: (row, score) for row, score in zip(rows, scores) if score >= threshold}
    parts = []
    for cord in cords:
        if not parts or cord['cord_id'] in cuts or cord['cord_id'] not in observed:
            parts.append([])
        parts[-1].append(cord)
    blocks = []
    for span in parts:
        values = [c['total_value'] for c in span]
        known = [v for v in values if v is not None]
        blocks.append(dict(orders=[span[0]['recorded_order'], span[-1]['recorded_order']],
                           cord_ids=[c['cord_id'] for c in span], total=sum(known) if len(known) == len(span) else None,
                           known=len(known), observed_sum=sum(known) if known else None))
    pairs = []
    candidates = []
    for i, (a, b) in enumerate(zip(blocks, blocks[1:])):
        if (len(a['cord_ids']) < 2 or len(b['cord_ids']) < 2
                or b['cord_ids'][0] not in observed or a['orders'][1] + 1 != b['orders'][0]):
            continue
        candidates.append((i, i + 1))
        x, y = a['total'], b['total']
        error = pair_error(x, y)
        if error is not None and error <= PAIR_TOLERANCE + 1e-12:
            pairs.append(dict(blocks=[i, i + 1], share=x / (x + y), error=error))
    result = dict(cuts=[dict(right=cid, order=r['order'], catalog=r['label'], score=round(float(score), 4))
                        for cid, (r, score) in cuts.items()], blocks=blocks, pairs=pairs)
    if include_pair_evidence:
        by_id = {c['cord_id']: c for c in cords}
        groups = [dict(block, cords=[by_id[cid] for cid in block['cord_ids']]) for block in blocks]
        result['pair_windows'] = pair_evidence(groups, candidates)
    return result


def serial_motif(colors):
    """Longest exact repeat, with a primitive multicolor motif of width 3 to 8."""
    best = (0, 0, 0)
    for width in range(3, 9):
        consecutive = 0
        for i in range(width, len(colors)):
            if colors[i] and colors[i] == colors[i - width]:
                consecutive += 1
            else:
                consecutive = 0
            if consecutive < 2 * width or consecutive % width:
                continue
            start = i + 1 - consecutive - width
            motif = colors[start:start + width]
            if len(set(motif)) < 3 or any(width % k == 0 and motif == motif[:k] * (width // k)
                                         for k in range(1, width)):
                continue
            length = consecutive + width
            if (length, -start, -width) > (best[0], -best[1], -best[2]):
                best = (length, start, width)
    return best


def published_seriation(records):
    """Check the reported seriation of Puruchuco without training on its group labels."""
    results = []
    for record in records:
        if record['alias'] not in ('UR063', 'UR068'):
            continue
        cords = ordered(record)
        # Padding with unknown breaks motifs across a gap or an ordinal tie.
        consecutive = {b['cord_id'] for _, b in ordered_neighbors(cords)}
        timeline = []
        for cord in cords:
            if timeline and cord['cord_id'] not in consecutive:
                timeline.append(None)
            timeline.append(cord)
        colors = [color(c) if c else None for c in timeline]
        length, start, width = serial_motif(colors)
        positions = [i for i, value in enumerate(colors) if value]
        pool = [colors[i] for i in positions]
        rng = Random(SEED + 21)
        null = []
        shuffled = colors.copy()
        for _ in range(399):
            rng.shuffle(pool)
            for i, value in zip(positions, pool):
                shuffled[i] = value
            null.append(serial_motif(shuffled)[0])
        span = timeline[start:start + length]
        blocks = []
        for i in range(0, length, width or 1):
            group = span[i:i + width]
            blocks.append(dict(orders=[group[0]['recorded_order'], group[-1]['recorded_order']],
                               cord_ids=[cord['cord_id'] for cord in group]))
        results.append(dict(record=record['key'], kh=record['okr_id'], alias=record['alias'],
                            colors=colors[start:start + width], blocks=blocks, control=monte_carlo(length, null)))
    return results


def run():
    raw = (OUTPUT / 'visual-search.json').read_bytes()
    core = json.loads(raw)
    examples, labels, train_folds = {}, defaultdict(list), defaultdict(list)
    for key, record in core['records'].items():
        rows = list(record_examples(record))
        if not rows:
            continue
        bucket = split_bucket(record['quipu_id'], SEED)
        split = 'reference' if not record['okr_id'] else 'test' if bucket < 2 else 'validation' if bucket < 4 else 'train'
        examples[key] = (split, rows)
        labeled = [r for r in rows if r['label'] is not None]
        if split != 'reference':
            labels[split].extend(labeled)
        if split == 'train':
            train_folds[split_bucket(record['quipu_id'], SEED + 1) % 3].extend(labeled)

    oof = []
    for fold in range(3):
        fit_rows = [r for i, rows in train_folds.items() if i != fold for r in rows]
        models = fit_experts(fit_rows, SEED + fold)
        oof.extend((meta_features(expert_scores(models, row)), row['label']) for row in train_folds[fold])
    fusion = fit(oof, SEED + 9)
    experts = fit_experts(labels['train'], SEED + 10)
    joint = fit([(tuple(f for view in row['features'] for f in view), row['label'])
                 for row in labels['train']], SEED + 11)

    def predictions(row):
        scores = expert_scores(experts, row)
        return [float(row['change'] == 1), *scores, probability(fusion, meta_features(scores)),
                probability(joint, tuple(f for view in row['features'] for f in view))]

    model_names = ('color_change', *EXPERTS, 'stacked', 'joint')
    evaluated = {}
    for split in ('validation', 'test'):
        evaluated[split] = (list(map(list, zip(*(predictions(r) for r in labels[split])))),
                            [r['label'] for r in labels[split]])
    scores, truth = evaluated['validation']
    thresholds = [0.5, *(max(THRESHOLDS, key=lambda t: (metrics(s, truth, t)['f1'], t)) for s in scores[1:])]
    evaluation = {}
    for i, name in enumerate(model_names):
        results = {}
        for split, (pred, actual) in evaluated.items():
            results[split] = dict(**metrics(pred[i], actual, thresholds[i]),
                                  average_precision=average_precision(pred[i], actual))
        evaluation[name] = dict(threshold=thresholds[i], **results)
    winner = max(model_names, key=lambda name: evaluation[name]['validation']['f1'])
    index = model_names.index(winner)
    control = max(model_names[:-2], key=lambda name: evaluation[name]['validation']['f1'])
    control_index = model_names.index(control)
    report = dict(schema_version=1, input_sha256=hashlib.sha256(raw).hexdigest(), seed=SEED, selected=winner,
                  test_records=sum(split == 'test' and any(r['label'] is not None for r in rows)
                                   for split, rows in examples.values()),
                  coverage={split: dict(edges=len(rows), boundaries=sum(r['label'] for r in rows))
                            for split, rows in labels.items()},
                  models=evaluation, seriation=published_seriation(core['records'].values()), records={})
    comparison = defaultdict(lambda: [[0, 0, 0], [0, 0, 0]])
    # The viewer gets held-out records so comparison remains out of sample.
    for key, (split, rows) in examples.items():
        if split == 'test' or split == 'reference':
            record = core['records'][key]
            view = [predictions(row) for row in rows]
            out = segments(record, rows, [scores[index] for scores in view], thresholds[index])
            baseline = segments(record, rows, [float(row['change'] == 1) for row in rows], 0.5)
            report['records'][key] = dict(out, split=split, baseline=baseline)
            if split == 'test':
                for row, scores in zip(rows, view):
                    if row['label'] is None:
                        continue
                    for i, model in enumerate((index, control_index)):
                        predicted = scores[model] >= thresholds[model]
                        truth = row['label']
                        counts = comparison[record['quipu_id']][i]
                        counts[0] += predicted and truth
                        counts[1] += predicted and not truth
                        counts[2] += not predicted and truth
    report['paired_comparison'] = dict(control=control, units=len(comparison), samples=999,
                                       f1_interval=paired_f1_interval(comparison, SEED + 31))
    write_json(OUTPUT / 'segmentation.json', report)
    print('Selected by validation:', winner, 'test records:', report['test_records'], report['coverage'])
    for name, model in evaluation.items():
        print(name, model)
    print('Published seriation:', [(r['alias'], r['colors'], len(r['blocks']), r['control']) for r in report['seriation']])
    print('Paired comparison:', report['paired_comparison'])


if __name__ == '__main__':
    run()
