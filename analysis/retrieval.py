"""Sparse retrieval for archaeological records and individual groups."""

from collections import Counter, defaultdict
from math import isclose, log, log10, sqrt
from time import perf_counter


def color(cord):
    return cord['color_pattern'] if cord['color_status'] == 'complete' else None


def size_bin(size):
    return str(size) if size < 5 else '5-8' if size <= 8 else '9+'


def ordered_neighbors(cords):
    order = Counter(c['recorded_order'] for c in cords)
    for a, b in zip(cords, cords[1:]):
        x, y = a['recorded_order'], b['recorded_order']
        if y == x + 1 and order[x] == order[y] == 1:
            yield a, b


def features(groups, child_ids):
    palette, sequence, structure = Counter(), Counter(), Counter()
    cords = [c for group in groups for c in group['cords']]
    for cord in cords:
        expression = color(cord)
        value = cord['total_value']
        if expression:
            palette[f'color:{expression}'] += 1
        if value is not None:
            structure[f'value-decade:{int(log10(value)) if value > 0 else "zero"}'] += 1
        if cord['cord_id'] in child_ids:
            structure['has-subsidiary'] += 1
        if cord['okr_classification'] == 'T':
            structure['top-cord'] += 1
    for a, b in ordered_neighbors(cords):
        x, y = color(a), color(b)
        if x and y:
            sequence[f'color-pair:{x}>{y}'] += 1
    for group in groups:
        if group['issues']:
            continue
        structure[f'group-size:{size_bin(group["size"])}'] += 1
        for a, b in ordered_neighbors(group['cords']):
            x, y = color(a), color(b)
            if x and y:
                structure['within-color:same' if x == y else 'within-color:change'] += 1
            x, y = a['total_value'], b['total_value']
            if x is not None and y is not None:
                relation = 'same' if x == y else 'rise' if y > x else 'fall'
                structure[f'within-value:{relation}'] += 1
    ordinals = Counter(c['recorded_order'] for c in cords)
    for first, second, third in zip(cords, cords[1:], cords[2:]):
        if (second['recorded_order'] != first['recorded_order'] + 1 or
                third['recorded_order'] != second['recorded_order'] + 1 or
                any(ordinals[c['recorded_order']] != 1 for c in (first, second, third))):
            continue
        # Uniqueness in the whole record also excludes ties beside the triplet.
        x, y, z = map(color, (first, second, third))
        if x and y and z:
            sequence[f'color-triplet:{x}>{y}>{z}'] += 1
    return palette, palette + sequence, palette + sequence + structure


class TfidfIndex:
    def __init__(self, documents):
        document_frequency = Counter(term for counts in documents.values() for term in counts)
        self.idf = {term: log((1 + len(documents)) / (1 + frequency)) + 1
                    for term, frequency in document_frequency.items()}
        self.vectors = {key: self.vector(counts) for key, counts in documents.items()}
        self.postings = defaultdict(list)
        for key, vector in self.vectors.items():
            for term, weight in vector.items():
                self.postings[term].append((key, weight))

    def vector(self, counts):
        weights = {term: (1 + log(count)) * self.idf[term] for term, count in counts.items()
                   if term in self.idf}
        norm = sqrt(sum(w * w for w in weights.values()))
        return {term: weight / norm for term, weight in weights.items()}

    def search(self, vector, exclude=None, limit=5):
        scores = defaultdict(float)
        for term, weight in vector.items():
            for key, candidate in self.postings[term]:
                scores[key] += weight * candidate
        return sorted(((key, min(score, 1.0)) for key, score in scores.items() if key != exclude),
                      key=lambda hit: (-round(hit[1], 12), hit[0]))[:limit]

    def explain(self, query, key, limit=6):
        vector = self.vectors[key]
        products = [(term, weight * vector[term]) for term, weight in query.items() if term in vector]
        return sorted(products, key=lambda part: (-part[1], part[0]))[:limit]


def study(documents, reference):
    rankings, neighbors = {}, {}
    profiles = ('color_unigrams', 'ordered_colors', 'mixed_features')
    for i, profile in enumerate(profiles):
        source = {key: values[i] for key, values in documents.items() if values[i]}
        index = TfidfIndex(source)
        query = index.vector(reference[i])
        hits = index.search(query, limit=10)
        rankings[profile] = dict(documents=len(source), vocabulary=len(index.idf),
                                 postings=sum(map(len, index.postings.values())),
                                 reference_terms=len(reference[i]), in_vocabulary=len(query),
                                 hits=[dict(record=key, score=score, terms=index.explain(query, key))
                                       for key, score in hits])
        if profile == 'ordered_colors':
            started = perf_counter()
            indexed = [index.search(query, limit=10) for _ in range(15)]
            index_ms = (perf_counter() - started) * 1000 / len(indexed)
            started = perf_counter()
            for _ in indexed:
                brute = [(key, min(sum(w * vector.get(t, 0) for t, w in query.items()), 1.0))
                         for key, vector in index.vectors.items()]
                brute = sorted((item for item in brute if item[1] > 0),
                               key=lambda hit: (-round(hit[1], 12), hit[0]))[:10]
            brute_ms = (perf_counter() - started) * 1000 / len(indexed)
            assert len(hits) == len(brute) and all(
                a == b and isclose(x, y, abs_tol=1e-12) for (a, x), (b, y) in zip(hits, brute))
            rankings[profile]['comparison'] = dict(repeats=len(indexed), indexed_ms=index_ms,
                                                    exhaustive_ms=brute_ms, same_top_10=True)
        if profile == 'mixed_features':
            neighbors['QU1001:1'] = rankings[profile]['hits'][:5]
            for key, vector in index.vectors.items():
                neighbors[key] = [dict(record=other, score=score, terms=index.explain(vector, other))
                                  for other, score in index.search(vector, exclude=key)]
    color_query = set(reference[0])
    jaccard = [(key, len(color_query & set(values[0])) / len(color_query | set(values[0])))
               for key, values in documents.items() if values[0]]
    rankings['color_jaccard'] = dict(hits=[dict(record=key, score=score)
                                           for key, score in sorted(jaccard,
                                                                   key=lambda hit: (-hit[1], hit[0]))[:10]])
    top_sets = {name: {hit['record'] for hit in rank['hits']} for name, rank in rankings.items()}
    agreement = {f'{a} / {b}': len(top_sets[a] & top_sets[b])
                 for i, a in enumerate(top_sets) for b in list(top_sets)[i + 1:]}
    return dict(rankings=rankings, shared_top_10=agreement), neighbors


def group_study(documents, reference):
    index = TfidfIndex(documents)
    results = []
    for number, counts in reference:
        query = index.vector(counts)
        hits = [dict(group=key, score=score, terms=index.explain(query, key, limit=4))
                for key, score in index.search(query, limit=8)]
        results.append(dict(reference_group=number, hits=hits))
    return dict(documents=len(documents), vocabulary=len(index.idf), queries=results)


def benchmark(documents, reference, records):
    """Measure agreement with operational numeric labels, with unknowns excluded."""
    labels = {f'{r["quipu_id"]}:{r["record_index"]}': any(w['status'] == 'match' for w in r['pair_windows'])
              for r in records if any(w['error'] is not None for w in r['pair_windows'])}
    positives = sum(labels.values())
    if not positives:
        return dict(eligible=len(labels), positives=0, methods={})
    methods = {}
    for i, name in enumerate(('color_unigrams', 'ordered_colors')):
        index = TfidfIndex({key: tokens[i] for key, tokens in documents.items() if tokens[i]})
        query = index.vector(reference[i])
        hits = index.search(query, limit=len(documents))
        scores = dict(hits)
        ranked = sorted(labels, key=lambda key: (-round(scores.get(key, 0), 12), key))
        running = 0
        precision_sum = 0.0
        for rank, key in enumerate(ranked, 1):
            if labels[key]:
                running += 1
                precision_sum += running / rank
        methods[name] = dict(scored_eligible=sum(key in scores for key in labels),
                             precision_at_20=sum(labels[key] for key in ranked[:20]) / min(20, len(ranked)),
                             average_precision=precision_sum / positives)
    return dict(eligible=len(labels), positives=positives, prevalence=positives / len(labels), methods=methods)
