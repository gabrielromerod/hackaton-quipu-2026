"""Compare named documentary lists and cord evidence without assigning unsupported meanings."""

import hashlib
import json
import re

from documentary_patterns import color_runs, ordered
from paper_khipus import INDEX, WORDS, normalized, spanish_rows
from retrieval import color, ordered_neighbors
from run import OUTPUT, write_json


TOWNS = (
    ('Chucuito', ('Chicuito', 'Chucuito')),
    ('Ácora', ('Acora',)),
    ('Ilave', ('Hilaui', 'Ylaue')),
    ('Juli', ('Xuli', 'Xule')),
    ('Pomata', ('Pomata',)),
    ('Yunguyo', ('Yunguyo', 'Yonguyo')),
    ('Zepita', ('Çepita', 'Cepita', 'Zepita')),
)
ACCOUNTS = (
    ('m_23', 'Population by group', ('aymaraes', 'uros', 'anansaya', 'lurinsaya')),
    ('m_24', 'Clothing tribute', ('piezas', 'ropa', 'anansaya', 'lurinsaya')),
    ('m_25', 'Silver tribute in pesos', ('pesos', 'anansaya', 'lurinsaya')),
    ('m_26', 'People sent to mining', ('indios', 'anansaya', 'lurinsaya')),
)
VALUE_LOCATORS = {
    'm_23': ((5, 1233), (6, 500), (12, 1384), (13, 347)),
    'm_24': ((4, 83), (8, 83), (12, 77), (15, 76), (19, 93), (35, 66)),
    'm_25': ((5, 1418), (12, 1418), (16, 1320), (18, 1320)),
    'm_26': ((5, 41), (7, 41), (12, 39), (15, 38)),
}


def name_order(lines, vocabulary):
    by_spelling = {normalized(spelling): name for name, variants in vocabulary for spelling in variants}
    first = {}
    for line, text in enumerate(lines, 1):
        for spelling in WORDS.findall(text):
            name = by_spelling.get(normalized(spelling))
            if name and name not in first:
                first[name] = dict(name=name, spelling=spelling, line=line)
    return list(first.values())


def read_recitation(cache, doc):
    raw = (cache / f'{doc}.html').read_bytes()
    return spanish_rows(raw.decode('utf-8')), hashlib.sha256(raw).hexdigest()


def recitation_url(doc):
    return INDEX.rsplit('/', 1)[0] + f'/{doc}.html'


def chucuito(cache):
    results = []
    for doc, measure, keywords in ACCOUNTS:
        lines, digest = read_recitation(cache, doc)
        towns = name_order(lines, TOWNS)
        if [row['name'] for row in towns] != [name for name, _ in TOWNS]:
            raise ValueError(f'Unexpected town sequence in {doc}')
        words = set(WORDS.findall(normalized(' '.join(lines))))
        terms = [word for word in keywords if word in words]
        for line, value in VALUE_LOCATORS[doc]:
            if str(value) not in re.findall(r'\b\d+\b', lines[line - 1]):
                raise ValueError(f'Expected {value} on line {line} of {doc}')
        results.append(dict(id=doc, source=recitation_url(doc), measure=measure, towns=towns,
                            keywords=terms, sha256=digest))
    # Labels were checked at the listed source lines. Shared amounts stay joint.
    examples = [
        dict(town='Chucuito', account='m_23', lines=[2, 13], groups=[
            ['Anansaya', '1,233 Aymaraes and 500 Uros'],
            ['Lurinsaya', '1,384 Aymaraes and 347 Uros'],
        ]),
        dict(town='Chucuito', account='m_24', lines=[2, 8], groups=[
            ['Anansaya', '83 pieces of clothing'], ['Lurinsaya', '83 pieces of clothing'],
        ]),
        dict(town='Chucuito', account='m_25', lines=[2, 12], groups=[
            ['Anansaya', '1,418 pesos'], ['Lurinsaya', '1,418 pesos'],
        ]),
        dict(town='Chucuito', account='m_26', lines=[2, 7], groups=[
            ['Anansaya', '41 people'], ['Lurinsaya', '41 people'],
        ]),
        dict(town='Ácora', account='m_24', lines=[11, 15], groups=[
            ['Anansaya', '77 pieces of clothing'], ['Lurinsaya', '76 pieces of clothing'],
        ]),
        dict(town='Ilave', account='m_24', lines=[17, 19], groups=[
            ['Both moieties combined', '93 pieces of clothing'],
        ]),
        dict(town='Yunguyo', account='m_24', lines=[34, 36], groups=[
            ['Both moieties combined', '66 pieces of clothing'],
        ]),
    ]
    return dict(accounts=results, examples=examples)


def angaraes(cache):
    lines, digest = read_recitation(cache, 'm_54')
    places = ('Lilcay', 'Vcuchuraea', 'Quinuagua', 'Yspas', 'Angomacar', 'Pongos', 'Paucamarca')
    locators = ((2, 2), (2, 4), (5, 9), (11, 12), (13, 15), (16, 17), (18, 19))
    numbers = ((35, 30), (32, 9), (32, 15), (22, 12), (36, 14), (16, 10), (8, 7))
    rows = []
    for i, (place, (a, b), values) in enumerate(zip(places, locators, numbers)):
        # Line 2 includes the preceding town's quantities and the next town's name.
        excerpt = ' '.join(lines[a - 1:b])
        observed = tuple(int(n) for n in re.findall(r'\b\d+\b', excerpt))
        if place not in excerpt or observed[-2:] != values:
            raise ValueError(f'Unexpected Angaraes reading for {place}')
        rows.append(dict(place=place, official='Astocacas' if i < 3 else 'Sagasamisa',
                         values=values, lines=[a, b]))
    return dict(source=recitation_url('m_54'), sha256=digest, rows=rows,
                fields=['People listed for service', 'Occupied houses of older people and widows'])


def archive_profile(label, records):
    pendants = numeric = known_colors = six_cords = equal_edges = edges = 0
    for record in records:
        cords = ordered(record)
        pendants += len(cords)
        numeric += sum(cord['total_value'] is not None for cord in cords)
        known_colors += sum(bool(color(cord)) for cord in cords)
        six_cords += 6 * sum(len(run) == 6 for run in color_runs(cords))
        for a, b in ordered_neighbors(cords):
            x, y = color(a), color(b)
            if x and y:
                edges += 1
                equal_edges += x == y
    return dict(label=label, records=len(records), pendants=pendants, numeric=numeric,
                complete_colors=known_colors, six_cords=six_cords, color_edges=edges, equal_edges=equal_edges)


CASES = (
    dict(name='Cutusuma', status='Object and field testimony', subject='Herd accounts',
         detail='Penn Museum object 36392. Field notes and the object identify 387 ewes and 285 castrated males. Hyland also identifies dairy cows in the notes where the earlier publication described lambs.',
         source='https://research-repository.st-andrews.ac.uk/bitstream/handle/10023/6639/Hyland_2014_American_Anthropologist.pdf?sequence=1'),
    dict(name='Anchucaya', status='Local testimony and studied objects', subject='Communal labor',
         detail='A reported format repeats six positions, one per ayllu, for ten tasks. Group position identifies the task. The testimony does not preserve the color assigned to each named ayllu. It names Runa Huacho, Mula Huacho, and Papel as examples.',
         source='https://doi.org/10.1177/1359183516662677'),
    dict(name='Mangas', status='Written names and surviving cords', subject='Named people and social affiliation',
         detail='The study reports alignment between knot direction and local affiliation for 15 usable surname cases. The most frequent cord construction appears 14 times across nine surnames. A construction can recur across distinct names.',
         source='https://doi.org/10.7183/1045-6635.25.2.189'),
    dict(name='Collata', status='Published proposed reading of a name', subject='Possible lineage names',
         detail='Hyland proposes Yakapar from the end of one epistle, including a possible sound link with paru. This is a local phonetic hypothesis.',
         source='https://doi.org/10.1086/691682'),
    dict(name='Cápac Ayllu', status='Name in a written recitation', subject='Place names in a conquest account',
         detail='The published recitation has Palpa Chimo in line 6. Pacasmayo is a separate proposed reading in the literature.',
         source='https://www.khipufieldguide.com/textosbook/recitations/m_02.html'),
    dict(name='Santa', status='Proposed documentary connection', subject='Possible census-related record',
         detail='The published comparison connects the six quipus with the Corongo revisita. The fourth-position regularity in the catalog gives a testable field, with its meaning still open.',
         source='https://doi.org/10.1215/00141801-4260638', kh='KH0327'),
    dict(name='Puruchuco', status='Published inter-object accounting', subject='Nested quantities',
         detail='UR068 and UR067 carry corresponding partials and totals. A specific commodity or activity for the displayed equation remains unresolved.',
         source='https://pubmed.ncbi.nlm.nih.gov/16099983/', kh='KH0305'),
    dict(name='Incahuasi', status='Excavation context and published record pairs', subject='Storehouse accounting context',
         detail='The excavated archive and published pairs support the accounting context. A specific commodity for the aligned window needs additional evidence.',
         source='https://doi.org/10.7183/1045-6635.26.4.512', kh='KH0502'),
)


def run():
    raw = (OUTPUT / 'visual-search.json').read_bytes()
    data = json.loads(raw)
    records = list(data['records'].values())
    cache = OUTPUT / 'recitation-cache'
    lists = chucuito(cache)
    compared = [
        archive_profile('Santa', [r for r in records if r['okr_id'] in {f'KH{i:04}' for i in range(323, 329)}]),
        archive_profile('Published Puruchuco objects', [r for r in records if r['alias'] in
                        {'UR063', 'UR064', 'UR066', 'UR067', 'UR068', 'UR073'}]),
        archive_profile('Incahuasi', [r for r in records if r['provenance'] == 'Incahuasi']),
    ]
    report = dict(schema_version=1, input_sha256=hashlib.sha256(raw).hexdigest(), chucuito=lists,
                  angaraes=angaraes(cache), cases=CASES, archives=compared)
    write_json(OUTPUT / 'documentary-crosswalk.json', report, pretty=True)
    print('Chucuito', len(lists['accounts']), 'accounts and', len(TOWNS), 'places in the same order')
    print('Archive profiles', compared)


if __name__ == '__main__':
    run()
