import json
import tempfile
import unittest
from pathlib import Path

from export_api import export, file_name, validate
from export_metrics import build_comparisons

SAMPLE = Path(__file__).parent / 'fixtures/visual-search-sample.json'


class ExportApiTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.output = Path(self.directory.name) / 'v1'
        self.result = export(SAMPLE, self.output)

    def load(self, name):
        return json.loads((self.output / name).read_text(encoding='utf-8'))

    def test_exports_catalog_manifest_and_one_file_per_record(self):
        self.assertEqual(self.result, dict(records=2, files=6))
        self.assertEqual([r['key'] for r in self.load('catalog.json')], ['QU0448:1', 'QU1001:1'])
        manifest = self.load('manifest.json')
        self.assertEqual((manifest['api_version'], manifest['reference_record']), (1, 'QU1001:1'))
        self.assertEqual(file_name('QU0448:1'), 'QU0448_1.json')

    def test_reference_keeps_the_580_discrepancy_and_the_excluded_group(self):
        record = self.load('records/QU1001_1.json')
        self.assertEqual([g['total'] for g in record['groups']], [800, 700, 800, 580, 148, 500, 500])
        full, = [e for e in record['evidence'] if e['rule'] == 'full' and e['status'] == 'match']
        self.assertEqual(full['summary'], 'state 2000, local 1880')
        self.assertNotIn(4, full['group_indexes'])

    def test_match_evidence_points_at_real_cords_and_missing_values_stay_listed(self):
        record = self.load('records/QU0448_1.json')
        match = next(e for e in record['evidence'] if e['summary'] == '70 and 61, first share 53.44%')
        self.assertEqual((match['rule'], match['status']), ('pair', 'match'))
        self.assertEqual(match['totals'], [70, 61])
        self.assertAlmostEqual(match['first_share'], 70 / 131)
        cords = {c['cord_id']: c for c in record['cords']}
        self.assertTrue(all(i in cords for i in match['cord_ids']))
        incomplete = [e for e in record['evidence'] if e['status'] == 'incomplete']
        self.assertTrue(incomplete and all(e['summary'] is None for e in incomplete))
        listed = {i for e in record['evidence'] for i in e['missing_cord_ids']}
        self.assertTrue(all(cords[i]['total_value'] is None for i in listed))

    def test_validation_detects_tampering_and_unknown_cords(self):
        path = self.output / 'records/QU0448_1.json'
        record = json.loads(path.read_text(encoding='utf-8'))
        record['groups'][0]['cord_ids'].append('okr:cord:0')
        path.write_text(json.dumps(record), encoding='utf-8')
        with self.assertRaisesRegex(ValueError, 'checksum mismatch records/QU0448_1.json'):
            validate(self.output)
        with self.assertRaisesRegex(ValueError, 'group 1 names unknown cord okr:cord:0'):
            validate(self.output)

    def test_copies_a_scene_only_when_it_exists_and_flags_the_record(self):
        scenes = Path(self.directory.name) / 'scenes'
        scenes.mkdir()
        (scenes / 'QU0448_KH0463.json').write_text('{"schema_version": "quipu-scene/0.1"}', encoding='utf-8')
        output = Path(self.directory.name) / 'with-scenes'
        export(SAMPLE, output, scenes)
        catalog = {r['key']: r['has_scene'] for r in json.loads((output / 'catalog.json').read_text(encoding='utf-8'))}
        self.assertEqual(catalog, {'QU0448:1': True, 'QU1001:1': False})
        self.assertTrue((output / 'scenes/QU0448_KH0463.json').is_file())

    def test_metrics_put_each_rule_next_to_its_control(self):
        experiments = {e['id']: e for e in self.load('metrics.json')['experiments']}
        pair, balance = experiments['pair_huanuco'], experiments['balance_50']
        self.assertEqual((pair['observed'], pair['role'], pair['exceeds_null']), (344, 'method', True))
        self.assertEqual((balance['observed'], balance['role']), (396, 'control'))
        self.assertEqual(pair['verdict'], 'partial')  # the generic 50% placebo exceeds its null even more
        self.assertFalse(experiments['asymmetric_70']['exceeds_null'])
        self.assertEqual(experiments['full_template']['verdict'], 'not_evaluable')
        self.assertEqual(experiments['closing_echo']['verdict'], 'fails')
        self.assertEqual(experiments['color_groups']['verdict'], 'works')
        self.assertEqual(experiments['closing_echo']['shape_present'], 23)
        self.assertEqual(experiments['rank_synthetic']['top_1'], dict(numeric_only=34, blended=118))
        self.assertEqual(experiments['segmentation']['verdict'], 'partial')
        self.assertLess(experiments['segmentation']['paired_f1_interval'][0], 0)
        self.assertEqual(experiments['santa_fourth_position']['series_in_santa'], 69)
        self.assertEqual([p['numeric_ranks'] for p in experiments['incahuasi_pairs']['pairs']], [[1, 1]] * 3)

    def test_refuses_to_replace_an_unrelated_folder(self):
        other = Path(self.directory.name) / 'notes'
        other.mkdir()
        (other / 'keep.txt').write_text('x', encoding='utf-8')
        with self.assertRaisesRegex(ValueError, 'not a previous export'):
            export(SAMPLE, other)
        self.assertTrue((other / 'keep.txt').exists())

    def test_comparisons_keep_cord_pairs_and_skip_records_that_are_not_exported(self):
        folder = Path(self.directory.name) / 'source'
        folder.mkdir()
        pair = dict(pair=['A', 'B'], records=['KH1', 'KH2'], record_keys=['QU1:1', 'QU2:1'],
                    cord_ids=[['c1', 'd1'], ['c2', 'd2']], alignment=[[1, 1, 50], [2, 3, 60]],
                    metrics=dict(numeric_jaccard=dict(ranks=[1, 1]), color_jaccard=dict(ranks=[4, 9])),
                    lcs_order_control=dict(observed=2, null_mean=0.5, null_p975=1, p_upper=0.001))
        (folder / 'archive-retrieval.json').write_text(json.dumps(dict(pairs=[pair, dict(pair, record_keys=['QU1:1', 'QU9:1'])])),
                                                       encoding='utf-8')
        result = build_comparisons(folder, {'QU1:1', 'QU2:1'})
        self.assertEqual(len(result['pairs']), 1)
        self.assertEqual(result['pairs'][0]['shared'][1], dict(cord_ids=['c2', 'd2'], value=60))
        self.assertEqual(result['pairs'][0]['ranks'], dict(numeric=[1, 1], color=[4, 9]))
        self.assertIsNone(build_comparisons(Path(self.directory.name) / 'missing', set()))


if __name__ == '__main__':
    unittest.main()
