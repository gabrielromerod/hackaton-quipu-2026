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
digest = hashlib.sha256(raw_data).hexdigest()
for name, script, subset in (
    ('pair_audit', 'audit_pair_matches', None),
    ('branch_similarity', 'branch_similarity', None),
    ('documentary_patterns', 'documentary_patterns', None),
    ('color_contrast', 'color_contrast', 'records'),
    ('nested_totals', 'nested_totals', 'scenarios'),
    ('archive_retrieval', 'archive_retrieval', 'pairs'),
    ('rank_experiment', 'rank_experiment', None),
    ('closure_study', 'closure_study', None),
    ('documentary_crosswalk', 'documentary_crosswalk', None),
    ('segmentation', 'segmentation', None),
    ('refined_segmentation', 'refine_segmentation', None),
    ('cross_calibrated_segmentation', 'context_segmentation', None),
    ('specialized_ensemble', 'ensemble_segmentation', None),
):
    optional_source = PROCESSED / f'{name.replace("_", "-")}.json'
    if optional_source.is_file():
        report = json.loads(optional_source.read_bytes())
        if report.get('schema_version') != 1 or report.get('input_sha256') != digest:
            args = ' --cross-calibrate' if name == 'cross_calibrated_segmentation' else ''
            raise ValueError(f'Refresh {optional_source.name} with python analysis/{script}.py{args}')
        payload[name] = report[subset] if subset else report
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
