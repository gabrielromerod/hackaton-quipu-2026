import unittest

from closure_study import comparisons
from documentary_crosswalk import name_order


class DocumentaryCrosswalkTest(unittest.TestCase):
    def test_name_comparison_preserves_original_spelling_and_first_mention(self):
        towns = (('Ácora', ('Acora',)), ('Yunguyo', ('Yunguyo', 'Yonguyo')))
        rows = name_order(['De Yonguyo.', 'Acora y Yonguyo.', 'Acora.'], towns)
        self.assertEqual(rows, [
            dict(name='Yunguyo', spelling='Yonguyo', line=1),
            dict(name='Ácora', spelling='Acora', line=2),
        ])

    def test_closure_followups_check_top_cords_and_interior_boundaries(self):
        cords = [dict(cord_id=str(n), recorded_order=n, okr_level=1, okr_classification='T' if n == 11 else None)
                 for n in range(1, 13)]
        groups = [dict(size=b - a + 1, issues=[], first_order=a, last_order=b)
                  for a, b in [(1, 3), (4, 6), (7, 10), (11, 11), (12, 12)]]
        _, variants = comparisons(dict(cords=cords, groups=groups))
        self.assertEqual(variants['near_end_top'], [9, 10])
        self.assertEqual(variants['interior_boundary'], [2, 5])
