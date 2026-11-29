"""Split the visual-search result into the small, versioned files the front end reads.

Contract: ``docs/front-back-contract.md``. This step only reorganizes existing results. It
computes no score and applies no rule; every status, share and total is copied from the input.
The one derived field, ``evidence``, is a flat list of the windows already present in the record.

    python analysis/export_api.py
    python analysis/export_api.py --input analysis/fixtures/visual-search-sample.json --output /tmp/api
"""

import argparse
import hashlib
import json
import shutil
import sys
from pathlib import Path

from export_metrics import build_comparisons, build_metrics

API_VERSION = 1
ROOT = Path(__file__).resolve().parents[1]
PROCESSED = ROOT / 'dataset/processed'
CATALOG_FIELDS = ('key', 'quipu_id', 'okr_id', 'alias', 'provenance', 'source', 'cord_count', 'pendants',
                  'group_count', 'missing_values', 'uncertain_colors', 'pair_count', 'full_count',
                  'pair_incomplete', 'pair_ruled_out', 'full_incomplete')
RECORD_FIELDS = CATALOG_FIELDS + ('museum', 'image_url', 'record_index', 'groups', 'cords',
                                  'pair_windows', 'full_windows', 'neighbors')


def file_name(key):
    return key.replace(':', '_') + '.json'


def write_json(path, content):
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix('.tmp')
    temporary.write_text(json.dumps(content, ensure_ascii=False, allow_nan=False,
                                    separators=(',', ':')) + '\n', encoding='utf-8')
    temporary.replace(path)


def percent(value):
    return f'{value * 100:.2f}%'


def evidence(record):
    """Flatten pair and full windows into rows the interface can highlight without recomputing."""
    groups, cords = record['groups'], {c['cord_id']: c for c in record['cords']}
    rows = []
    for rule, windows in (('pair', record['pair_windows']), ('full', record['full_windows'])):
        for window in windows:
            ids = [i for g in window['groups'] for i in groups[g]['cord_ids']]
            missing = [i for i in ids if cords[i]['total_value'] is None]
            totals = window['totals']
            if window['status'] == 'match' and rule == 'pair':
                summary = f'{totals[0]} and {totals[1]}, first share {percent(window["first_share"])}'
            elif window['status'] == 'match':
                summary = f'state {window["state_total"]}, local {window["local_total"]}'
            else:
                summary = None
            rows.append(dict(rule=rule, status=window['status'], group_indexes=list(window['groups']),
                             cord_ids=ids, missing_cord_ids=missing, totals=totals,
                             first_share=window.get('first_share'), state_total=window.get('state_total'),
                             local_total=window.get('local_total'), summary=summary))
    return rows


def export(source, output, scenes=None):
    data = json.loads(Path(source).read_text(encoding='utf-8'))
    target = Path(output)
    if target.exists() and any(target.iterdir()) and not (target / 'manifest.json').is_file():
        # Only replace a previous export; never delete an unrelated folder.
        raise ValueError(f'{target} exists and is not a previous export; choose another --output')
    output = target.with_name(target.name + '.partial')  # built aside so a failure keeps the old export
    shutil.rmtree(output, ignore_errors=True)
    scene_dir = Path(scenes) if scenes else None
    catalog, written = [], {}
    for key, record in sorted(data['records'].items()):
        scene_name = f'{record["quipu_id"]}_{record["okr_id"]}.json' if record.get('okr_id') else None
        scene = scene_dir / scene_name if scene_dir and scene_name else None
        has_scene = bool(scene and scene.is_file())
        row = {name: record.get(name) for name in CATALOG_FIELDS} | dict(has_scene=has_scene)
        catalog.append(row)
        detail = {name: record.get(name) for name in RECORD_FIELDS} | dict(has_scene=has_scene,
                                                                          evidence=evidence(record))
        write_json(output / 'records' / file_name(key), detail)
        written[f'records/{file_name(key)}'] = None
        if has_scene:
            (output / 'scenes').mkdir(parents=True, exist_ok=True)
            shutil.copyfile(scene, output / 'scenes' / scene_name)
            written[f'scenes/{scene_name}'] = None
    write_json(output / 'catalog.json', catalog)
    written['catalog.json'] = None
    findings = Path(source).with_name('findings.json')
    if findings.is_file():
        shutil.copyfile(findings, output / 'findings.json')
        written['findings.json'] = None
    comparisons = build_comparisons(Path(source).parent, set(data['records']))
    if comparisons is not None:
        write_json(output / 'comparisons.json', comparisons)
        written['comparisons.json'] = None
    metrics = build_metrics(Path(source).parent)
    if metrics:
        write_json(output / 'metrics.json', metrics)
        written['metrics.json'] = None
    parameters = data['parameters']
    manifest = dict(api_version=API_VERSION, source_schema_version=data['schema_version'],
                    revision=parameters['revision'], okr_version=parameters['okr_version'],
                    seed=parameters['seed'], permutations=parameters['permutations'],
                    analysis_command=parameters['generation_command'],
                    generated_by='python analysis/export_api.py', default_record=data['default_record'],
                    reference_record=data['reference_record'], palette=data['palette'], parameters=parameters,
                    files={name: dict(sha256=hashlib.sha256((output / name).read_bytes()).hexdigest(),
                                      bytes=(output / name).stat().st_size) for name in sorted(written)})
    write_json(output / 'manifest.json', manifest)
    result = validate(output)
    # Replace the contents rather than the folder: on Windows a folder held open by another program cannot be removed.
    target.mkdir(parents=True, exist_ok=True)
    for child in target.iterdir():
        shutil.rmtree(child) if child.is_dir() else child.unlink()
    for child in output.iterdir():
        shutil.move(child, target / child.name)
    output.rmdir()
    return result


def validate(output):
    """Contract test: raise ValueError listing every violation found in an exported folder."""
    output, problems = Path(output), []
    manifest = json.loads((output / 'manifest.json').read_text(encoding='utf-8'))
    if manifest.get('api_version') != API_VERSION:
        problems.append(f'api_version is {manifest.get("api_version")}, expected {API_VERSION}')
    for name, meta in manifest['files'].items():
        path = output / name
        if not path.is_file():
            problems.append(f'missing file {name}')
        elif hashlib.sha256(path.read_bytes()).hexdigest() != meta['sha256']:
            problems.append(f'checksum mismatch {name}')
    catalog = json.loads((output / 'catalog.json').read_text(encoding='utf-8'))
    keys = [row['key'] for row in catalog]
    if keys != sorted(set(keys)):
        problems.append('catalog keys are not unique and sorted')
    for key in (manifest['default_record'], manifest['reference_record']):
        if key not in keys:
            problems.append(f'manifest record {key} is not in the catalog')
    for row in catalog:
        missing = [f for f in CATALOG_FIELDS + ('has_scene',) if f not in row]
        path = output / 'records' / file_name(row['key'])
        if missing or not path.is_file():
            problems.append(f'{row["key"]}: catalog fields {missing} or record file absent')
            continue
        record = json.loads(path.read_text(encoding='utf-8'))
        cords = {c['cord_id'] for c in record['cords']}
        absent = [f for f in RECORD_FIELDS + ('has_scene', 'evidence') if f not in record]
        if absent:
            problems.append(f'{row["key"]}: record fields {absent} absent')
            continue
        for group in record['groups']:
            problems += [f'{row["key"]}: group {group["number"]} names unknown cord {i}'
                         for i in group['cord_ids'] if i not in cords]
        for item in record['evidence']:
            problems += [f'{row["key"]}: evidence names unknown cord {i}' for i in item['cord_ids'] if i not in cords]
            if any(not 0 <= g < len(record['groups']) for g in item['group_indexes']):
                problems.append(f'{row["key"]}: evidence group index out of range')
        if record['has_scene'] != row['has_scene']:
            problems.append(f'{row["key"]}: has_scene differs between catalog and record')
    if problems:
        raise ValueError('Contract violations:\n' + '\n'.join(problems))
    return dict(records=len(catalog), files=len(manifest['files']))


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--input', type=Path, default=PROCESSED / 'visual-search.json')
    parser.add_argument('--output', type=Path, default=PROCESSED / 'api/v1')
    parser.add_argument('--scenes', type=Path, default=PROCESSED / 'reconstruction/scenes')
    arguments = parser.parse_args()
    if not arguments.input.is_file():
        sys.exit(f'Input not found: {arguments.input}. Run the analysis first.')
    result = export(arguments.input, arguments.output, arguments.scenes)
    print(f'Exported {result["records"]} records ({result["files"]} files) to {arguments.output}.')


if __name__ == '__main__':
    main()
