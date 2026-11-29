import unittest

from stack_segmentation import expert_columns, gate_tiers, nested_plan


class StackSegmentationTest(unittest.TestCase):
    def test_experts_exclude_test_calibration_and_embedding_target_folds(self):
        plan = nested_plan(0, 2)
        self.assertEqual(set(plan), {1, 3, 4})
        for inner_target, fit in plan.items():
            self.assertEqual(len(fit), 2)
            self.assertFalse(set(fit) & {0, 2, inner_target})

    def test_physical_expert_combines_only_physical_feature_blocks(self):
        row = dict(features=[(0,) * 2, (0,) * 3, (0,) * 4, (0,) * 5], physical_extra_count=3)
        columns = expert_columns(row, 20, 40)
        self.assertEqual(columns['physical'], [5, 6, 7, 8, 14, 15, 16])
        self.assertEqual(columns['joint'], slice(0, 20))

    def test_high_confidence_votes_are_preserved_at_the_other_cutoff(self):
        scores = {'review': {'record': [.8, .3, .2]}, 'candidate': {'record': [.1, .45, .1]}}
        merged = gate_tiers(scores, 'review', .7, 'candidate')
        self.assertEqual(merged, {'record': [1.0, .45, .1]})
