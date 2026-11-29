import unittest

from archive_retrieval import align, lcs_length, terms
from branch_similarity import branch_features, record_pairs

from audit_pair_matches import exact_pairing
from huanuco import full_evidence, ordered_groups, pair_evidence, reference_record, templates
from retrieval import TfidfIndex, features
from validate_patterns import monte_carlo


class PatternTests(unittest.TestCase):
    def test_reference_branch_preserves_parent_order_and_missing_numeric_status(self):
        pair, = record_pairs(reference_record())
        self.assertEqual([c['recorded_order'] for c in pair], [3, 1, 4, 1])
        self.assertEqual([c['total_value'] for c in pair], [150, 10, 150, 20])
        self.assertEqual(branch_features([150, 10, 150, 20]), (.5, 10 / 150, 20 / 150))
        self.assertIsNone(branch_features([150, None, 150, 20]))
    def test_archive_order_allows_gaps_without_creating_adjacent_tokens(self):
        self.assertEqual(terms([3, None, 7], 2), {})
        a, b = [3, 6, 5, 7], [4, 3, 5, 7]
        _, links = align(a, b, {(v,): 1 for v in set(a + b)})
        self.assertEqual([item[2] for item in links], [3, 5, 7])
        self.assertEqual(lcs_length(a, b), len(links))
    def test_reference_keeps_the_terminal_cords_and_excluded_group_distinct(self):
        record = reference_record()
        groups = ordered_groups(record['cords'])
        pairs, full = templates(groups)
        self.assertEqual([g['total'] for g in groups], [800, 700, 800, 580, 148, 500, 500])
        evidence = full_evidence(groups, full)[0]
        self.assertEqual(evidence['groups'], (0, 1, 2, 3, 5, 6))
        self.assertEqual((evidence['state_total'], evidence['local_total']), (2000, 1880))
        self.assertEqual(pair_evidence(groups, pairs)[0]['profiles'], ['state'])

    def test_missing_value_is_not_zero(self):
        record = reference_record()
        record['cords'][0]['total_value'] = None
        record['cords'][0]['value_status'] = 'no_knots'
        groups = ordered_groups(record['cords'])
        pairs, full = templates(groups)
        self.assertIsNone(groups[0]['total'])
        self.assertEqual(groups[0]['observed_sum'], 400)
        self.assertEqual(pair_evidence(groups, pairs)[0]['status'], 'incomplete')
        self.assertEqual(full_evidence(groups, full)[0]['status'], 'incomplete')

    def test_ties_and_fragmentation_prevent_false_adjacency(self):
        record = reference_record()
        record['cords'][3]['recorded_order'] = 3
        record['cords'][4]['model_group'] = 1
        groups = ordered_groups(record['cords'])
        self.assertIn('fragmented_group', groups[0]['issues'])
        self.assertIn('tied_order', groups[1]['issues'])
        self.assertTrue(all(0 not in window for windows in templates(groups) for window in windows))
        self.assertNotIn('color-triplet:W>W:KB>KB', features(groups, set())[1])

    def test_index_and_explanations_reuse_normalized_weights(self):
        docs = {'first': {'W': 2, 'AB': 1}, 'second': {'AB': 1}, 'empty': {}}
        index = TfidfIndex(docs)
        query = index.vector(docs['first'])
        hits = index.search(query)
        self.assertEqual([key for key, _ in hits], ['first', 'second'])
        self.assertAlmostEqual(hits[0][1], 1)
        self.assertAlmostEqual(hits[1][1], sum(value for _, value in index.explain(query, 'second')))
        self.assertEqual(index.search(index.vector({'unknown': 1})), [])

    def test_sampled_null_p_value_includes_observed_assignment(self):
        self.assertEqual(monte_carlo(5, [0, 1, 2])['p_upper'], 0.25)

    def test_incomplete_pair_bounds_work_in_either_direction(self):
        complete = {'total': 36, 'observed_sum': 36, 'cords': [{'color_status': 'absent'}]}
        partial = {'total': None, 'observed_sum': 582, 'cords': [{'color_status': 'absent'}]}
        for groups in ([partial, complete], [complete, partial]):
            result, = pair_evidence(groups, [(0, 1)])
            self.assertEqual(result['status'], 'ruled_out_incomplete')
            self.assertIsNone(result['first_share'])
            self.assertIn(None, result['totals'])
        result, = pair_evidence([partial, partial], [(0, 1)])
        self.assertEqual(result['status'], 'incomplete')
        self.assertIsNone(result['share_bound'])

    def test_pairing_null_retains_both_group_values_and_respects_marker(self):
        rows = [dict(values=[[20, value], [20, value]], distance=0, orders=[[i, i + 1], [i + 2, i + 3]])
                for i, value in [(1, 40), (5, 50), (10, 60)]]
        pooled = exact_pairing(rows, 0)
        split = exact_pairing(rows, 0, marker_order=9)
        self.assertEqual((pooled['observed'], pooled['expected'], pooled['assignments']), (3, 1, 6))
        self.assertEqual((split['observed'], split['expected'], split['assignments']), (3, 2, 2))
