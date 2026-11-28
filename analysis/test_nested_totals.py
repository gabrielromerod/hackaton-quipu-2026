import unittest

from nested_totals import node, solve


class NestedTotalsTest(unittest.TestCase):
    def test_sums_roll_up_across_levels(self):
        services = node('Work', [node('A', stated=800), node('B', stated=700)])
        tree = solve(node('State', [services, node('C', stated=500)]))
        self.assertEqual(tree['observed_subtotal'], 2000)
        self.assertEqual(tree['children'][0]['feasible_range'], [1500, 1500])

    def test_ancestor_total_constrains_detail_across_levels(self):
        section = node('Section', [node('Known', stated=30), node('Missing')])
        tree = solve(node('Total', [section, node('Other', stated=15)], stated=100))
        branch = tree['children'][0]
        self.assertEqual(branch['feasible_range'], [85, 85])
        self.assertEqual(branch['children'][1]['feasible_range'], [55, 55])
        self.assertIsNone(branch['children'][1]['stated'])

    def test_multiple_missing_values_have_only_a_shared_residual(self):
        tree = solve(node('Column', [node('Known', stated=256), node('A'), node('B')], stated=360))
        self.assertEqual(tree['observed_subtotal'], 256)
        self.assertEqual([child['feasible_range'] for child in tree['children']], [[256, 256], [0, 104], [0, 104]])

    def test_target_cannot_change_a_complete_sum(self):
        local = node('Local', [node('First', stated=1380), node('Second', stated=500)], stated=2000)
        tree = solve(node('Total', [node('State', stated=2000), local], stated=4000))
        self.assertEqual(tree['observed_subtotal'], 3880)
        self.assertTrue(tree['conflict'])
        self.assertTrue(tree['children'][1]['conflict'])
        self.assertIsNone(tree['children'][1]['feasible_range'])

    def test_summary_below_known_subtotal_is_inconsistent(self):
        tree = solve(node('Total', [node('Known', stated=9), node('Missing')], stated=8))
        self.assertTrue(tree['conflict'])
        self.assertEqual(tree['subtotal_range'], [9, None])
        self.assertIsNone(tree['feasible_range'])

    def test_unavailable_part_stays_unbounded_without_total(self):
        tree = solve(node('Total', [node('Known', stated=9), node('Missing')]))
        self.assertEqual(tree['feasible_range'], [9, None])
        self.assertEqual(tree['children'][1]['feasible_range'], [0, None])

    def test_one_cord_cannot_be_counted_twice(self):
        part = node('Cord #1', stated=10, ref=dict(record='QU1:1', cord_id='c1'))
        with self.assertRaisesRegex(ValueError, 'more than once'):
            solve(node('Total', [part, part]))
