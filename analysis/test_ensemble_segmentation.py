import unittest
from collections import defaultdict

from ensemble_segmentation import branch_profile, knot_profile, specialist_blocks
from segmentation import segments


def cord(identifier, value, order=1, level=1, parent=None):
    return dict(cord_id=identifier, total_value=value, recorded_order=order, okr_level=level,
                parent_cord_id=parent, color_pattern='W', color_status='complete')


class EnsembleSegmentationTest(unittest.TestCase):
    def test_unknown_cord_value_keeps_subtotal_and_difference_unknown(self):
        record = {'cords': [cord('a', 2), cord('b', None, order=2)]}
        sums, *_ = next(specialist_blocks(record, [{'left': 'a', 'right': 'b'}], {}))
        self.assertGreater(sums[0], 0)
        self.assertEqual(sums[1:], [None] * 14)

    def test_branch_counts_include_descendants_and_require_complete_direct_sum(self):
        parent = cord('a', 6)
        children = defaultdict(list, a=[cord('b', None, level=2, parent='a')],
                               b=[cord('c', 3, level=3, parent='b')])
        self.assertEqual(branch_profile(parent, children), (1, 2, 2, 0, None, 1))

    def test_knot_positions_preserve_observed_order_and_missing_cord_length(self):
        shape = knot_profile(cord('a', 10), [2, 4])
        self.assertEqual(shape[0], 2)
        self.assertEqual(shape[1], shape[3])
        self.assertEqual(shape[4:], (None, None))

    def test_proposed_pairs_use_the_shared_rule_and_keep_missing_values(self):
        records = {'cords': [cord('a', 40), cord('b', 30, order=2), cord('c', 31, order=3),
                             cord('d', 30, order=4)]}
        rows = [{'left': left, 'right': right, 'order': order, 'label': None}
                for order, (left, right) in enumerate(zip('abc', 'bcd'), 1)]
        result = segments(records, rows, [0, .8, 0], .5, include_pair_evidence=True)
        self.assertEqual(result['pair_windows'][0]['status'], 'match')
        self.assertEqual(result['pair_windows'][0]['totals'], (70, 61))
        self.assertIsNone(result['cuts'][0]['catalog'])

        records['cords'][-1]['total_value'] = None
        missing = segments(records, rows, [0, .8, 0], .5, include_pair_evidence=True)
        self.assertEqual(missing['pair_windows'][0]['status'], 'incomplete')
        self.assertEqual(missing['pair_windows'][0]['totals'], (70, None))
        self.assertEqual(missing['blocks'][1]['observed_sum'], 31)
        self.assertFalse(missing['pairs'])
