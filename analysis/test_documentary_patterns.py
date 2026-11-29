import unittest
from collections import Counter

from documentary_patterns import color_runs, record_rotation_control, scale_signature
from paper_khipus import spanish_rows


class DocumentaryPatternsTest(unittest.TestCase):
    def test_color_runs_stop_at_ambiguity_or_gap(self):
        orders = [1, 2, 3, 5, 6, 6, 7, 8, 9]
        cords = [dict(recorded_order=order, color_pattern='W', color_status='complete') for order in orders]
        cords[2]['color_status'] = 'partial'
        cords[-1]['color_pattern'] = 'W:AB'
        self.assertEqual([[c['recorded_order'] for c in run] for run in color_runs(cords)],
                         [[1, 2], [5], [7, 8], [9]])

    def test_record_rotation_keeps_all_runs_in_a_record_together(self):
        rows = [Counter({4: 7, 2: 1}), Counter({4: 5, 5: 2})]
        control = record_rotation_control(rows, 12)
        self.assertEqual(control['configurations'], 36)
        self.assertEqual(control['at_least_observed'], 6)

    def test_scale_signature_preserves_order_and_explicit_zero(self):
        self.assertEqual(scale_signature([16, 8, 16, 8]), (2, 1, 2, 1))
        self.assertNotEqual(scale_signature([8, 16, 8, 16]), (2, 1, 2, 1))
        self.assertEqual(scale_signature([0, 16, 8, 0]), (0, 2, 1, 0))

    def test_spanish_rows_skip_second_language_and_preserve_numbers(self):
        html = ('Spanish Sentences<table><tr><th>Line</th><th>Spanish</th></tr><tr><td>1</td>'
                '<td><b>Lilcay</b> 35 y 30</td></tr></table>'
                'English Sentences<table><tr><td>1</td><td>35 and 30</td></tr></table>')
        self.assertEqual(spanish_rows(html), ['Lilcay 35 y 30'])
