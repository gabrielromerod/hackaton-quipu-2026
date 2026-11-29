"""Compare sequence retrieval against published Incahuasi correspondences."""

import hashlib
import json
from collections import Counter
from itertools import combinations
from math import log
from random import Random

from run import OUTPUT, write_json
from validate_patterns import monte_carlo


PUBLISHED = [('UR255', 'UR267A'), ('UR256', 'UR267B'), ('UR266', 'UR275')]
FIXED_VALUES = (10, 15, 47)


def terms(values, width):
    return Counter(window for window in zip(*(values[i:] for i in range(width))) if None not in window)


def weights(documents):
    df = Counter(term for doc in documents for term in doc)
    return {term: 1 + log((len(documents) + 1) / (count + 1)) for term, count in df.items()}


def jaccard(a, b, idf):
    num = sum(freq * idf.get(t, 1) for t, freq in (a & b).items())
    den = sum(freq * idf.get(t, 1) for t, freq in (a | b).items())
    return num / den if den else 0


def align(a, b, idf):
    """Weighted exact-value LCS, normalized by the smaller observed mass."""
    a = [v for v in a if v is not None]
    b = [v for v in b if v is not None]
    weight = {v: idf[(v,)] for v in set(a + b)}
    previous = [0.0] * (len(b) + 1)
    choices = []
    for x in a:
        row = [0.0]
        steps = []
        for j, y in enumerate(b):
            match = previous[j] + weight[x] if x == y else -1
            best = max(match, previous[j + 1], row[j])
            row.append(best)
            steps.append('match' if best == match else 'up' if best == previous[j + 1] else 'left')
        choices.append(steps)
        previous = row
    i, j = len(a), len(b)
    links = []
    while i and j:
        step = choices[i - 1][j - 1]
        if step == 'match':
            links.append([i - 1, j - 1, a[i - 1]])
        i -= step != 'left'
        j -= step != 'up'
    norm = min(sum(weight[v] for v in a), sum(weight[v] for v in b))
    return (previous[-1] / norm if norm else 0), links[::-1]


def lcs_length(a, b):
    positions = {}
    for i, value in enumerate(b):
        positions[value] = positions.get(value, 0) | (1 << i)
    row = 0
    for value in a:
        union = row | positions.get(value, 0)
        row = union & ~(union - ((row << 1) | 1))
    return row.bit_count()


def run():
    raw = (OUTPUT / 'visual-search.json').read_bytes()
    payload = json.loads(raw)
    records = {r['alias']: r for r in payload['records'].values() if r['provenance'] == 'Incahuasi'}
    all_numeric = {r['key']: terms([c['total_value'] for c in r['cords'] if c['okr_level'] == 1], 1)
                   for r in payload['records'].values() if r['okr_id']}
    all_numeric = {key: values for key, values in all_numeric.items() if values}
    all_weights = weights(all_numeric.values())
    pendants = {name: sorted((c for c in r['cords'] if c['okr_level'] == 1),
                             key=lambda c: (c['recorded_order'], c['cord_id'])) for name, r in records.items()}
    values, colors = {}, {}
    for name, cords in pendants.items():
        values[name], colors[name] = [], []
        for i, cord in enumerate(cords):
            if i and cords[i - 1]['recorded_order'] + 1 != cord['recorded_order']:
                values[name].append(None)
                colors[name].append(None)
            values[name].append(cord['total_value'])
            colors[name].append(cord['color_pattern'] if cord['color_status'] == 'complete' else None)
    numeric = {name: terms(seq, 1) for name, seq in values.items()}
    bigrams = {name: terms(seq, 2) for name, seq in values.items()}
    color_terms = {name: terms(seq, 1) for name, seq in colors.items()}
    unigram_idf, bigram_idf, color_idf = (weights(d.values()) for d in (numeric, bigrams, color_terms))
    scores = {method: {} for method in ('color_jaccard', 'numeric_jaccard', 'numeric_bigram_jaccard', 'weighted_alignment')}
    paths = {}
    for a, b in combinations(sorted(records), 2):
        scores['color_jaccard'][a, b] = jaccard(color_terms[a], color_terms[b], color_idf)
        scores['numeric_jaccard'][a, b] = jaccard(numeric[a], numeric[b], unigram_idf)
        scores['numeric_bigram_jaccard'][a, b] = jaccard(bigrams[a], bigrams[b], bigram_idf)
        scores['weighted_alignment'][a, b], paths[a, b] = align(values[a], values[b], unigram_idf)

    def query_rank(results, query, target):
        score = results[tuple(sorted((query, target)))]
        return 1 + sum(value > score + 1e-12 for pair, value in results.items() if query in pair)

    rng = Random(1549)
    results = []
    for pair in PUBLISHED:
        a, b = sorted(pair)
        observed_b = [c for c in pendants[b] if c['total_value'] is not None]
        observed_a = [c for c in pendants[a] if c['total_value'] is not None]
        links = paths[a, b]
        matches = [[observed_a[i]['recorded_order'], observed_b[j]['recorded_order'], value] for i, j, value in links]
        cord_ids = [[observed_a[i]['cord_id'], observed_b[j]['cord_id']] for i, j, _ in links]
        known = [v for v in values[b] if v is not None]
        left = [v for v in values[a] if v is not None]
        observed_lcs = lcs_length(left, known)
        filtered_left = [v for v in left if v not in FIXED_VALUES]
        observed_filtered = lcs_length(filtered_left, [v for v in known if v not in FIXED_VALUES])
        null, null_lcs, null_filtered = [], [], []
        for _ in range(999):
            rng.shuffle(known)
            null_lcs.append(lcs_length(left, known))
            null_filtered.append(lcs_length(filtered_left, [v for v in known if v not in FIXED_VALUES]))
            pool = iter(known)
            shuffled = terms([next(pool) if v is not None else None for v in values[b]], 2)
            null.append(jaccard(bigrams[a], shuffled, bigram_idf))
        by_cord = {c['cord_id']: c['total_value'] for c in pendants[b]}
        blocks = [[by_cord[key] for key in group['cord_ids'] if by_cord[key] is not None]
                  for group in records[b]['groups']]
        assert sum(map(len, blocks)) == len(known)
        grouped_null = []
        group_rng = Random(1550)
        for _ in range(999):
            group_rng.shuffle(blocks)
            grouped_null.append(lcs_length(left, [v for block in blocks for v in block]))
        global_ranks = []
        for first, second in [(a, b), (b, a)]:
            query, target = (all_numeric[records[name]['key']] for name in (first, second))
            expected = jaccard(query, target, all_weights)
            global_ranks.append(1 + sum(jaccard(query, cand, all_weights) > expected + 1e-12
                                        for key, cand in all_numeric.items() if key != records[first]['key']))
        results.append(dict(pair=[a, b], records=[records[a]['okr_id'], records[b]['okr_id']],
                            record_keys=[records[a]['key'], records[b]['key']], cord_ids=cord_ids,
                            alignment=matches, metrics={method: dict(score=table[a, b],
                                ranks=[query_rank(table, a, b), query_rank(table, b, a)])
                                for method, table in scores.items()},
                            global_numeric_ranks=global_ranks,
                            lcs_order_control=monte_carlo(observed_lcs, null_lcs),
                            whole_group_order_control=monte_carlo(observed_lcs, grouped_null),
                            without_fixed_values=monte_carlo(observed_filtered, null_filtered),
                            bigram_order_control=monte_carlo(scores['numeric_bigram_jaccard'][a, b], null)))
    write_json(OUTPUT / 'archive-retrieval.json', dict(schema_version=1, input_sha256=hashlib.sha256(raw).hexdigest(),
                                                      records=len(records), revision=payload['parameters']['revision'],
                                                      global_numeric_records=len(all_numeric), fixed_values=FIXED_VALUES,
                                                      seed=1549, group_seed=1550,
                                                      permutations=999, pairs=results), pretty=True)
    for pair in results:
        print(pair['pair'], len(pair['alignment']), pair['metrics'], pair['bigram_order_control']['p_upper'])


if __name__ == '__main__':
    run()
