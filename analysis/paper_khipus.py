"""Summarize the public Spanish recitation browser without exporting its full texts."""

import argparse
import hashlib
import json
import re
import unicodedata
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser
from pathlib import Path
from time import sleep
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

from retrieval import TfidfIndex
from run import OUTPUT, write_json


INDEX = 'https://khipufieldguide.com/textosbook/recitations/index.html'
TOPICS = {
    'tribute': r'tribut\w*|tasa\w*|tributari\w*',
    'currency': r'pesos?|tomines|tomin|ducados?|\d+\s+reales?',
    'textiles': r'ropas?|vestidos?|mantas?|cumbi|cumbe|avasca',
    'cultivation': r'maiz|papas?|quinua|hanegas?|fanegas?|chacras?|chacaras?',
    'places': r'pueblos?|provincias?|valles?|fortalezas?',
    'administration': r'caciques?|curacas?|ayllus?|mitas?|mitimaes',
    'khipu_references': r'(?:k|qu)h?ip[ou]s?|quipocamay\w*|khipukamay\w*',
}
KEYWORD_QUERIES = {
    'settlements_and_officials': 'angaraes lilcay asto cacas sagasamisa tributarios',
    'clothing_and_tribute': 'tributos ropa vestidos cumbi cumbe avasca',
    'labor_obligations': 'chupachos guanuco huanuco servicio yanaconas mitimaes',
    'place_name_hypothesis': 'palpa chimo pacasmayo caspi mayo',
}
WORDS = re.compile(r'\b[^\W\d_]+\b')


class Tables(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.rows = []
        self.row = None
        self.cell = None

    def handle_starttag(self, tag, attrs):
        if tag == 'tr':
            self.row = []
        if tag == 'td' and self.row is not None:
            self.cell = []

    def handle_endtag(self, tag):
        if tag == 'td' and self.cell is not None and self.row is not None:
            self.row.append(' '.join(''.join(self.cell).split()))
            self.cell = None
        if tag == 'tr' and self.row is not None:
            self.rows.append(self.row)
            self.row = self.cell = None

    def handle_data(self, data):
        if self.cell is not None:
            self.cell.append(data)


def table_rows(html):
    parser = Tables()
    parser.feed(html)
    return parser.rows


def spanish_rows(html):
    _, after = html.split('Spanish Sentences', 1)
    return [row[1] for row in table_rows(after.split('</table>', 1)[0])
            if len(row) == 2 and row[0].isdecimal()]


def normalized(text):
    return ''.join(c for c in unicodedata.normalize('NFD', text.casefold()) if not unicodedata.combining(c))


def fetch(url, path):
    if path.exists():
        return
    if urlsplit(url).hostname not in ('khipufieldguide.com', 'www.khipufieldguide.com'):
        raise ValueError(f'Unexpected host for {url}')
    for attempt in range(3):
        try:
            with urlopen(Request(url, headers={'User-Agent': 'OpenQuipuResearch/1.0 academic catalog review'}), timeout=15) as stream:
                content = stream.read(4_000_001)
            if len(content) > 4_000_000:
                raise ValueError(f'Unexpected response size for {url}')
            path.write_bytes(content)
            sleep(0.25)
            return
        except OSError:
            if attempt == 2:
                raise
            sleep(attempt + 1)


def run(cache, download=False):
    index_path = cache / 'index.html'
    if download:
        cache.mkdir(parents=True, exist_ok=True)
        fetch(INDEX, index_path)
    metadata = [row for row in table_rows(index_path.read_text(encoding='utf-8'))
                if len(row) >= 13 and re.fullmatch(r'm_\d{2}', row[0])]
    if not metadata or len({row[0] for row in metadata}) != len(metadata):
        raise ValueError('Missing or duplicated recitation rows')
    base = INDEX.rsplit('/', 1)[0]
    if download:
        with ThreadPoolExecutor(max_workers=3) as pool:
            list(pool.map(lambda row: fetch(f'{base}/{row[0]}.html', cache / f'{row[0]}.html'), metadata))
    summaries, by_period = [], defaultdict(Counter)
    documents = {}
    documentary_checks = {}
    anchors = json.loads(Path(__file__).with_name('text_anchors.json').read_bytes())
    term_matches = {name: re.compile(r'\b(?:' + pattern + r')\b') for name, pattern in TOPICS.items()}
    for row in metadata:
        name, title, attribution, year, location, kind, period, language = row[:8]
        path = cache / f'{name}.html'
        if not path.exists():
            continue
        raw = path.read_bytes()
        lines = spanish_rows(raw.decode('utf-8'))
        if not lines:
            raise ValueError(f'No Spanish lines in {name}')
        text = normalized(' '.join(lines))
        if name == 'm_54':
            expected = [v for group in anchors['angaraes']['groups'].values() for row in group for v in row[1:]]
            observed = [int(v) for v in re.findall(r'\b\d+\b', ' '.join(lines[1:19]))]
            if observed != expected:
                raise ValueError('Angaraes recitation does not reproduce the lecture values')
            documentary_checks['angaraes'] = dict(recitation=name, lines=[2, 19], values=observed)
        if name == 'm_04':
            documentary_checks['chupachos'] = dict(recitation=name, exposed_lines=len(lines),
                                                   mining_terms_found=bool(re.search(r'\b(?:minas?|oro|plata)\b', text)))
        if name == 'm_02':
            documentary_checks['capac_ayllu'] = dict(recitation=name,
                palpa_chimo_lines=[i for i, line in enumerate(lines, 1) if 'palpa chimo' in normalized(line)],
                pacasmayo_lines=[i for i, line in enumerate(lines, 1) if 'pacasmayo' in normalized(line)])
        words = WORDS.findall(text)
        documents[name] = Counter(words)
        tokens = len(words)
        counts = {topic: len(pattern.findall(text)) for topic, pattern in term_matches.items()}
        for topic, count in counts.items():
            by_period[period][topic] += count
            by_period[period][f'documents_{topic}'] += count > 0
        by_period[period].update(documents=1, word_tokens=tokens)
        summaries.append(dict(id=name, title=title, source=f'{base}/{name}.html', attribution=attribution,
                              year_field=year, place=location, period=period, language_field=language, type=kind,
                              lines=len(lines), word_tokens=tokens, topics=counts, sha256=hashlib.sha256(raw).hexdigest(),
                              mentions={token: len(re.findall(pattern, text)) for token, pattern in
                                        {'palpa_chimo': r'\bpalpa\s+chimo\b', 'pacasmayo': r'\bpacasmayo\b',
                                         'guanuco': r'\b(?:guanuco|huanuco)\b'}.items()}))
    if len(summaries) != len(metadata):
        available = {summary['id'] for summary in summaries}
        missing = ', '.join(row[0] for row in metadata if row[0] not in available)
        raise ValueError(f'Missing recitations in cache: {missing}. Use --download to complete it.')
    index = TfidfIndex(documents)
    keyword_search = {}
    for name, query in KEYWORD_QUERIES.items():
        terms = WORDS.findall(query)
        vector = index.vector(Counter(terms))
        keyword_search[name] = dict(terms=terms, absent_terms=[term for term in terms if term not in vector],
                                    hits=[dict(id=key, score=score, contributions=index.explain(vector, key))
                                          for key, score in index.search(vector)])
    write_json(OUTPUT / 'paper-khipus.json', dict(index=INDEX, listed=len(metadata), analyzed=len(summaries),
                                                period_totals=by_period, recitations=summaries,
                                                documentary_checks=documentary_checks, keyword_search=keyword_search), pretty=True)
    print(f'Analyzed {len(summaries)} of {len(metadata)} listed recitations.')
    for period, counter in by_period.items():
        print(period, dict(counter))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('cache', type=Path)
    parser.add_argument('--download', action='store_true')
    args = parser.parse_args()
    run(args.cache, args.download)
