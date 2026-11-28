import unittest

from segmentation import observed_measure, paired_f1_interval, record_examples, segments, serial_motif


class SegmentationTest(unittest.TestCase):
    @staticmethod
    def record(groups, orders=(1, 2, 3)):
        cords = [dict(cord_id=str(i), recorded_order=order, okr_level=1, total_value=value,
                      color_pattern=hue, color_status='complete', okr_classification=None)
                 for i, (order, value, hue) in enumerate(zip(orders, (4, None, 5), ('W', 'W', 'AB')))]
        return dict(cords=cords, groups=[dict(index=i, issues=[], cord_ids=cids) for i, cids in enumerate(groups)])

    def test_catalog_groups_change_labels_without_changing_features(self):
        one = list(record_examples(self.record([['0', '1', '2']])))
        two = list(record_examples(self.record([['0', '1'], ['2']])))
        self.assertEqual([row['features'] for row in one], [row['features'] for row in two])
        self.assertEqual([row['label'] for row in one], [0, 0])
        self.assertEqual([row['label'] for row in two], [0, 1])

    def test_boundaries_stop_at_gaps_without_filling_values(self):
        record = self.record([['0', '1', '2']], orders=(1, 2, 4))
        rows = list(record_examples(record))
        self.assertEqual([a['order'] for a in rows], [1])
        result = segments(record, rows, [0.1], 0.5)
        self.assertEqual([block['orders'] for block in result['blocks']], [[1, 2], [4, 4]])
        self.assertIsNone(result['blocks'][0]['total'])
        self.assertEqual(result['blocks'][0]['observed_sum'], 4)

    def test_repeat_requires_a_primitive_multicolor_motif(self):
        self.assertEqual(serial_motif(['W', 'AB', 'GG', 'KB'] * 4), (16, 0, 4))
        self.assertEqual(serial_motif(['W', 'AB'] * 8), (0, 0, 0))
        self.assertEqual(serial_motif(['W', 'AB', 'GG', None] * 4), (0, 0, 0))

    def test_measurements_use_only_positive_finite_values(self):
        for value, expected in [('2.5', 2.5), (0, None), ('8?', None), (None, None), ('inf', None)]:
            self.assertEqual(observed_measure({'source_measurement': {'length_cm': value}}, 'length_cm'), expected)

    def test_paired_bootstrap_returns_zero_for_the_same_model(self):
        self.assertEqual(paired_f1_interval({'a': [(3, 2, 1), (3, 2, 1)], 'b': [(0, 1, 2), (0, 1, 2)]}, 1),
                         [0, 0])
