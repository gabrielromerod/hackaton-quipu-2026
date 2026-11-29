import unittest

from closure_study import matched_edges
from rank_experiment import alternative_recipes, benchmark, contrast_score, signals


class RankingAndClosureTest(unittest.TestCase):
    def test_unavailable_contrasts_remain_neutral(self):
        self.assertEqual(contrast_score((None, None), (True, False)), 0.5)
        self.assertEqual(contrast_score((True, False), (True, False)), 1.0)

    def test_numeric_similarity_preserves_scale_and_exposes_coverage(self):
        reference = ((True, False), (10, 20, 30), (True, False))
        fully_scaled = ((True, False), (40, 80, 120), (True, False))
        partially_scaled = ((True, False), (40, None, 120), (True, False))
        self.assertAlmostEqual(signals(fully_scaled, reference)[1], 1.0)
        self.assertAlmostEqual(signals(partially_scaled, reference)[1], 2 / 3)

    def test_placebos_retain_totals_in_every_reference_group(self):
        groups = tuple(i in (3, 8, 14, 20) for i in range(25))
        blocks = (0, 4, 9, 15, 21, 26)
        values = tuple(range(1, 27))
        colors = (True, False) * 12 + (True,)
        alternatives = alternative_recipes((groups, values, colors))
        self.assertEqual(len(alternatives), 50)
        for structure, numbers, hues in alternatives:
            self.assertNotEqual(numbers, values)
            self.assertEqual((structure, hues), (groups, colors))
            self.assertEqual([sum(numbers[a:b]) for a, b in zip(blocks, blocks[1:])],
                             [sum(values[a:b]) for a, b in zip(blocks, blocks[1:])])

    def test_retrieval_tie_is_not_a_first_place_win(self):
        trials = [((1, 1, 1), [(0, 1, 1), (1, 0, 1)])]
        self.assertEqual(benchmark(trials, (0, 1, 0))['top_1'], 0)

    def test_closure_checks_order_and_requires_distinct_colors(self):
        self.assertEqual(matched_edges(['W', 'AB', 'AB', 'W', 'AB'], [2, 3]), [3])
        self.assertEqual(matched_edges(['W', 'W', 'W', 'W'], [2]), [])
        self.assertEqual(matched_edges(['W', 'AB', None, 'AB'], [2]), [])
