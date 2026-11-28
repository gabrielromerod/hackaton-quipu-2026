"""Build the reproducible visual-search data and write corpus diagnostics."""

import argparse
import hashlib
import json
import sqlite3
from collections import Counter, defaultdict
from contextlib import closing
from pathlib import Path

from huanuco import (FULL_BALANCE_TOLERANCE, FULL_TARGETS, FULL_TOLERANCE, PAIR_MIN_TOTAL,
                     PAIR_TARGETS, PAIR_TOLERANCE, PAIR_TOLERANCES, REFERENCE_URL,
                     full_evidence, ordered_groups, pair_evidence, reference_record, templates)
from retrieval import benchmark, features, group_study, study
from validate_patterns import associations, numeric_controls


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'dataset/raw/open-quipu'
OUTPUT = ROOT / 'dataset/processed'
REVISION = '00f56d77fd021ead55177dd046c34340638c2609'
SEED = 1549
SCHEMA = 1


def sha256(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def connect(path):
    connection = sqlite3.connect(path.resolve().as_uri() + '?mode=ro', uri=True)
    connection.row_factory = sqlite3.Row
    return connection


def key(record):
    return f'{record["quipu_id"]}:{record["record_index"]}'


def color_palette(connection):
    return {row['AS_COLOR_CD']: dict(name=row['COLOR_DESCR'],
                                     hex='#' + ''.join(f'{round(value * 255):02x}' for value in row[2:]))
            for row in connection.execute('SELECT AS_COLOR_CD, COLOR_DESCR, R_DEC, G_DEC, B_DEC '
                                          'FROM okr_ascher_color_dc') if all(v is not None for v in row[2:])}


def load_corpus():
    verified = {}
    for line in (SOURCE / 'SHA256SUMS').read_text(encoding='utf-8').splitlines():
        expected, path = line.split(maxsplit=1)
        actual = sha256(SOURCE / path)
        if actual != expected:
            raise ValueError(f'Checksum mismatch: {path}')
        verified[path] = actual
    editions, raw_audit = {}, {}
    with (closing(connect(SOURCE / 'small/quipus.sqlite')) as small,
          closing(connect(SOURCE / 'medium/quipus.sqlite')) as medium,
          closing(connect(SOURCE / 'large/quipus.sqlite')) as large):
        for name, connection in [('small', small), ('medium', medium), ('large', large)]:
            tables = [r[0] for r in connection.execute("SELECT name FROM sqlite_master WHERE type='table' ORDER BY 1")]
            if connection.execute('PRAGMA integrity_check').fetchone()[0] != 'ok':
                raise ValueError(f'SQLite integrity check failed: {name}')
            editions[name] = {table: connection.execute(f'SELECT COUNT(*) FROM "{table}"').fetchone()[0]
                              for table in tables}
        inventory = [dict(row) for row in medium.execute('SELECT * FROM quipu ORDER BY quipu_id')]
        assert inventory == [dict(row) for row in large.execute('SELECT * FROM quipu ORDER BY quipu_id')]
        assert [r['quipu_id'] for r in inventory] == [r[0] for r in small.execute('SELECT quipu_id FROM quipu ORDER BY 1')]
        source_map = {(row['quipu_id'], row['record_index']): dict(row) for row in large.execute('SELECT * FROM source_record')}
        records = {}
        for quipu in inventory:
            okr_ids = json.loads(quipu.pop('okr_ids'))
            for i, okr_id in enumerate(okr_ids, 1):
                source = source_map.get((quipu['quipu_id'], i))
                assert not source or source['okr_id'] == okr_id
                record = dict(quipu, okr_id=okr_id, record_index=i,
                              source=source['source'] if source else None, cords=[])
                records[key(record)] = record

        lookup = {}
        for row in medium.execute('SELECT * FROM cord ORDER BY cord_id'):
            cord = dict(row)
            record = records[f'{cord.pop("quipu_id")}:{cord.pop("record_index")}']
            record['cords'].append(cord)
            lookup[cord['cord_id']] = (record, cord)
        for row in large.execute('SELECT * FROM cord'):
            record, cord = lookup[row['cord_id']]
            assert dict(cord, quipu_id=record['quipu_id'], record_index=record['record_index']) == dict(row)
        for row in small.execute('SELECT * FROM cord'):
            record, cord = lookup[row['cord_id']]
            projected = dict(cord, quipu_id=record['quipu_id'], okr_id=record['okr_id'])
            assert cord['okr_level'] == 1 and all(projected[field] == row[field] for field in row.keys())
        assert editions['medium']['cord'] == editions['large']['cord'] == len(lookup)
        assert editions['small']['cord'] == sum(c['okr_level'] == 1 for _, c in lookup.values())
        palette = color_palette(large)
        for source in ('okr', 'as1_as9'):
            audit = Counter()
            sql = (f'SELECT r.quipu_id, r.record_index, t.CORD_ID, t.CORD_LENGTH, t.ATTACH_POS, '
                   f't.CORD_LEVEL FROM {source}_cord t JOIN source_record r ON '
                   f'r.source=? AND r.okr_quipu_id=t.KHIPU_ID AND r.quipu_id=t.quipu_id')
            seen = set()
            for quipu_id, index, cord_id, length, attachment, level in large.execute(sql, (source,)):
                row = lookup.get(f'{source}:cord:{cord_id}')
                if row is None or (row[0]['quipu_id'], row[0]['record_index']) != (quipu_id, index):
                    continue
                record, cord = row
                if cord['cord_id'] in seen:
                    audit['duplicate_source_rows'] += 1
                    continue
                seen.add(cord['cord_id'])
                audit.update(matched=1, length_present=length is not None, length_zero=length == 0,
                             attachment_present=attachment is not None, attachment_zero=attachment == 0,
                             source_level_equal=level == cord['okr_level'])
                if cord['okr_level'] == 1:
                    cord['source_measurement'] = dict(length_cm=length, attachment_cm=attachment)
            raw_audit[source] = dict(audit)
        source_manifest = [dict(row) for row in large.execute('SELECT * FROM source_manifest')]
    return list(records.values()), palette, dict(editions=editions, verified_sha256=verified,
                                                source_manifest=source_manifest, raw_cord_join=raw_audit,
                                                source_records=len(source_map))


def profile(records):
    total, level_one, groups, parent_links = Counter(), Counter(), Counter(), Counter()
    for record in records:
        cords = {c['cord_id']: c for c in record['cords']}
        groups.update(records_with_cords=bool(cords), records_with_pendants=bool(record['groups']),
                      recorded_group_runs=sum(g['source_group_id'] is not None for g in record['groups']))
        for cord in cords.values():
            total[f'level_{cord["okr_level"]}'] += 1
            total[f'value_{cord["value_status"]}'] += 1
            total[f'color_{cord["color_status"]}'] += 1
            if cord['okr_level'] > 1:
                parent_links['resolved' if cord['parent_cord_id'] in cords else 'unresolved'] += 1
            if cord['okr_level'] == 1:
                level_one[f'value_{cord["value_status"]}'] += 1
                level_one[f'color_{cord["color_status"]}'] += 1
                level_one['explicit_zero'] += cord['total_value'] == 0
        for group in record['groups']:
            groups.update(group_runs=1, complete_value_groups=group['total'] is not None,
                          valid_group_runs=not group['issues'])
            groups.update(group['issues'])
            groups[f'spacing_{group["spacing_status"]}'] += 1
    return dict(inventory_entries=len({r['quipu_id'] for r in records}), inventory_records=len(records),
                cords=dict(total), pendants=dict(level_one), groups=dict(groups),
                positive_level_subsidiaries=dict(parent_links))


def enrich(record):
    record['groups'] = groups = ordered_groups(record['cords'])
    pair_windows, full_windows = templates(groups)
    record['pair_windows'] = pair_evidence(groups, pair_windows)
    record['full_windows'] = full_evidence(groups, full_windows)


def summary(record):
    pairs = [w for w in record['pair_windows'] if w['status'] == 'match']
    full = [w for w in record['full_windows'] if w['status'] == 'match']
    return dict(key=key(record), quipu_id=record['quipu_id'], okr_id=record['okr_id'],
                alias=record['alias'], provenance=record['provenance'], source=record['source'],
                cord_count=len(record['cords']), pendants=sum(g['size'] for g in record['groups']),
                missing_values=sum(g['size'] - g['known_values'] for g in record['groups']),
                uncertain_colors=sum(g['size'] - g['complete_colors'] for g in record['groups']),
                group_count=len(record['groups']), pair_count=len(pairs), full_count=len(full),
                pair_incomplete=sum(w['status'] == 'incomplete' for w in record['pair_windows']),
                pair_ruled_out=sum(w['status'] == 'ruled_out_incomplete' for w in record['pair_windows']),
                full_incomplete=sum(w['status'] == 'incomplete' for w in record['full_windows']))


def demo_candidates(records):
    candidates = []
    for record in records:
        info = summary(record)
        for window in (w for w in record['pair_windows'] if w['status'] == 'match'):
            groups = [record['groups'][i] for i in window['groups']]
            candidates.append(dict(info, orders=[[g['first_order'], g['last_order']] for g in groups],
                                   groups=[g['number'] for g in groups], **{
                                       field: window[field] for field in ('totals', 'profiles', 'error',
                                                                         'first_share', 'boundary_color_change')}))
    candidates.sort(key=lambda row: (not 10 <= row['pendants'] <= 70,
                                     not bool(row['missing_values']), not bool(row['pair_incomplete']),
                                     row['boundary_color_change'] is not True,
                                     row['error'], row['pendants'], row['key']))
    unique = {}
    for candidate in candidates:
        unique.setdefault(candidate['key'], candidate)
    return list(unique.values())[:10]


def write_json(path, content, *, pretty=False):
    temporary = path.with_suffix('.tmp')
    temporary.write_text(json.dumps(content, ensure_ascii=False, allow_nan=False,
                                    indent=2 if pretty else None,
                                    separators=None if pretty else (',', ':')) + '\n', encoding='utf-8')
    temporary.replace(path)


def run(repetitions, seed):
    records, palette, audit = load_corpus()
    reference = reference_record()
    inputs = [reference, *records]
    for record in inputs:
        enrich(record)
    assert [g['total'] for g in reference['groups']] == [800, 700, 800, 580, 148, 500, 500]
    assert [(w['state_total'], w['local_total']) for w in reference['full_windows'] if w['status'] == 'match'] == [(2000, 1880)]
    print(f'Verified {len(audit["verified_sha256"])} files and all three editions.', flush=True)
    documents, group_documents, reference_groups = {}, {}, []
    for record in inputs:
        child_ids = {c['parent_cord_id'] for c in record['cords'] if c['parent_cord_id']}
        if record['groups']:
            documents[key(record)] = features(record['groups'], child_ids)
        for group in record['groups']:
            if group['issues']:
                continue
            counts = features([group], child_ids)[2]
            if record is reference:
                reference_groups.append((group['number'], counts))
            else:
                group_documents[f'{key(record)}:{group["number"]}'] = counts
    reference_features = documents.pop(key(reference))
    retrieval, neighbors = study(documents, reference_features)
    retrieval['numeric_benchmark'] = benchmark(documents, reference_features, records)
    retrieval['groups'] = group_study(group_documents, reference_groups)
    print(f'Computed retrieval for {len(documents)} records and {len(group_documents)} groups.', flush=True)
    numeric = numeric_controls(records, repetitions, seed)
    relationships = associations(records, repetitions, seed + 1)
    demos = demo_candidates(records)
    recommended = demos[0]['key'] if demos else key(reference)
    parameters = dict(edition='medium', audit_editions=['small', 'medium', 'large'], revision=REVISION,
                      okr_version='2.1.0', seed=seed, color_seed=seed + 1, conditional_seed=seed + 2,
                      permutations=repetitions,
                      pair_targets=PAIR_TARGETS, pair_tolerance=PAIR_TOLERANCE, pair_min_total=PAIR_MIN_TOTAL,
                      pair_tolerance_sensitivity=PAIR_TOLERANCES, full_targets=FULL_TARGETS,
                      full_tolerance=FULL_TOLERANCE, full_balance_tolerance=FULL_BALANCE_TOLERANCE,
                      generation_command=f'python analysis/run.py --permutations {repetitions} --seed {seed}',
                      reference_source=REFERENCE_URL)
    pair_status = Counter(w['status'] for r in records for w in r['pair_windows'])
    report = dict(schema_version=SCHEMA, parameters=parameters, audit=audit, quality=profile(records),
                  pair_status=pair_status,
                  numeric=numeric, associations=relationships, retrieval=retrieval,
                  demo_candidates=demos, reference_groups=[g['total'] for g in reference['groups']],
                  full_evaluable=[dict(record=key(r), **w) for r in records for w in r['full_windows'] if w['profile_errors']],
                  full_matches=[dict(record=key(r), **w) for r in records for w in r['full_windows'] if w['status'] == 'match'])
    entries = {}
    for record in inputs:
        info = summary(record)
        record.update(info, neighbors=neighbors.get(key(record), []))
        assert len(record['cords']) == info['cord_count']
        for group in record['groups']:
            group.pop('cords')
        entries[info['key']] = record
    OUTPUT.mkdir(parents=True, exist_ok=True)
    write_json(OUTPUT / 'findings.json', report, pretty=True)
    write_json(OUTPUT / 'visual-search.json', dict(schema_version=SCHEMA, parameters=parameters, palette=palette,
                                                  default_record=recommended, reference_record=key(reference),
                                                  demo_candidates=demos, records=entries))
    print(f'Wrote findings and visual data. Demo record: {recommended}.', flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--permutations', type=int, default=999)
    parser.add_argument('--seed', type=int, default=SEED)
    arguments = parser.parse_args()
    if arguments.permutations < 1:
        parser.error('--permutations must be positive')
    run(arguments.permutations, arguments.seed)
