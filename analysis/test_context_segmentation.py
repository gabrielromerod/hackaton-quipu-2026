import unittest
from collections import Counter

from context_segmentation import highlight_peaks, span_context


class ContextSegmentationTest(unittest.TestCase):
    def test_partial_color_overlap_preserves_unknown_color(self):
        def cord(identifier, expression):
            return dict(cord_id=identifier, color_pattern=expression, total_value=None,
                        color_status='complete' if expression else 'missing')

        first, second = span_context([cord('a', 'W:AB'), cord('b', 'W'), cord('c', None)], Counter())
        self.assertEqual(first[0], .5)
        self.assertIsNone(second[0])

    def test_peak_adjustment_uses_neighbors_in_the_same_span(self):
        rows = [{'left': 'a', 'right': 'b'}, {'left': 'b', 'right': 'c'}, {'left': 'x', 'right': 'y'}]
        result = highlight_peaks(rows, [.2, .8, .35], .5)
        self.assertEqual(result, [0, 1, .35])
