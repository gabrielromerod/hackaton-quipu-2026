import unittest

from refine_segmentation import LENGTH_CAP, contiguous_edge_spans, decode


class RefinedSegmentationTest(unittest.TestCase):
    def test_sequence_can_choose_a_consistent_block_length(self):
        prior = [0] + [-8] * LENGTH_CAP
        prior[2] = 0
        self.assertEqual(decode([.7, .51, .7], .5, 1, prior), [0, 1, 0])
        self.assertEqual(decode([.7, .51, .7], .5, 0, prior), [1, 1, 1])

    def test_long_blocks_are_allowed_without_forced_cuts(self):
        prior = [0] + [-1] * LENGTH_CAP
        self.assertEqual(decode([.1] * 60, .5, .5, prior), [0] * 60)

    def test_disconnected_edges_have_independent_decoding_spans(self):
        rows = [{'left': 'a', 'right': 'b'}, {'left': 'b', 'right': 'c'}, {'left': 'x', 'right': 'y'}]
        self.assertEqual(list(contiguous_edge_spans(rows)), [(0, 2), (2, 3)])
