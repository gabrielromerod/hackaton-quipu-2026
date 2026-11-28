"""Package the visual search as a self-contained local HTML file."""

import hashlib
import json
from pathlib import Path


HERE = Path(__file__).resolve().parent
PROCESSED = HERE.parent / 'dataset/processed'
source = PROCESSED / 'visual-search.json'
raw_data = source.read_bytes()
payload = json.loads(raw_data)
if payload['schema_version'] != 1:
    raise ValueError('Visual search requires schema version 1')
assert payload['default_record'] in payload['records']
assert payload['reference_record'] in payload['records']
for item in payload['records'].values():
    if len(item['cords']) != item['cord_count']:
        raise ValueError(f'Invalid cord count for {item["key"]}')
audit_source = PROCESSED / 'pair-audit.json'
if audit_source.is_file():
    audit = json.loads(audit_source.read_bytes())
    if audit['schema_version'] != 1 or audit['input_sha256'] != hashlib.sha256(raw_data).hexdigest():
        raise ValueError('Refresh the pair audit with python analysis/audit_pair_matches.py')
    payload['pair_audit'] = audit
branch_source = PROCESSED / 'branch-similarity.json'
if branch_source.is_file():
    branches = json.loads(branch_source.read_bytes())
    if branches['schema_version'] != 1 or branches['input_sha256'] != hashlib.sha256(raw_data).hexdigest():
        raise ValueError('Refresh branch results with python analysis/branch_similarity.py')
    payload['branch_similarity'] = branches
documentary_source = PROCESSED / 'documentary-patterns.json'
if documentary_source.is_file():
    documentary = json.loads(documentary_source.read_bytes())
    if documentary['schema_version'] != 1 or documentary['input_sha256'] != hashlib.sha256(raw_data).hexdigest():
        raise ValueError('Refresh documentary results with python analysis/documentary_patterns.py')
    payload['documentary_patterns'] = documentary
data = json.dumps(payload, ensure_ascii=False, separators=(',', ':')).replace('<', r'\u003c')
html = (HERE / 'index.html').read_text(encoding='utf-8')
for marker, content in {
    '<!-- STYLES -->': (HERE / 'style.css').read_text(encoding='utf-8'),
    '<!-- SCRIPT -->': (HERE / 'app.js').read_text(encoding='utf-8'),
    '"__PAYLOAD__"': data,
}.items():
    html = html.replace(marker, content, 1)
target = PROCESSED / 'visual-search.html'
temporary = target.with_suffix('.tmp')
temporary.write_text(html, encoding='utf-8')
temporary.replace(target)
print(target)
