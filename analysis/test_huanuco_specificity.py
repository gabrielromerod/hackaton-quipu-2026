"""Checks for analysis/huanuco_specificity.py.

Run from the repository root: ``python3 -m unittest discover -s analysis -p "test_huanuco_specificity.py"``.
"""

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import huanuco_specificity as study  # noqa: E402


class ReplicatesTheTeamCounts(unittest.TestCase):
    """The independent re-implementation must give the counts published on branch quipu-evidence-handoff."""

    @classmethod
    def setUpClass(cls):
        cls.prepared = study.prepare(study.load_records())
        cls.stats, cls.profile = study.measure(cls.prepared, lambda record: record["values"])

    def test_pair_funnel(self):
        self.assertEqual(self.stats["pair_windows"], 3756)
        self.assertEqual(self.stats["complete_pairs"], 1040)
        self.assertEqual(self.stats["evaluable_pairs"], 972)

    def test_pair_rule_and_placebos(self):
        self.assertEqual(self.stats["huanuco_pair"], 344)
        self.assertEqual(self.stats["huanuco_pair_records"], 130)
        self.assertEqual(self.stats["placebo_50"], 396)
        self.assertEqual(self.stats["placebo_70"], 110)

    def test_same_size_groups_match_the_viewer_report(self):
        self.assertEqual(self.stats["shape_G1_eligible"], 411)  # group-patterns.json, searched_same_size_groups

    def test_disjoint_bands_partition_the_union(self):
        bands = sum(self.stats[f"band_{name}"] for name in ("placebo_only", "overlap", "huanuco_only"))
        union = self.stats["huanuco_pair"] + self.stats["placebo_50"] - self.stats["huanuco_pair_also_placebo_50"]
        self.assertEqual(bands, union)
        self.assertEqual(sum(self.profile.values()), self.stats["evaluable_pairs"])


class Rules(unittest.TestCase):
    def test_reference_matches_itself(self):
        for values in study.REFERENCE_GROUPS.values():
            self.assertEqual(study.shape_distance(values, values), 0)
        self.assertAlmostEqual(study.shape_distance((40, 40), (400, 400)), 0)  # scale does not matter

    def test_unknown_value_is_not_zero(self):
        cords = [(1, "a", 7, 10), (2, "b", 7, None), (3, "c", 8, 10), (4, "d", 8, 10)]
        prepared = study.prepare({("QUX", 1): cords})
        stats, _ = study.measure(prepared, lambda record: record["values"])
        self.assertEqual(stats["pair_windows"], 1)
        self.assertEqual(stats["complete_pairs"], 0)  # the pair is not evaluable; it is not read as 10 against 20

    def test_groups_come_from_the_catalog(self):
        runs = study.catalog_runs([(1, "a", 7, 1), (2, "b", 7, 1), (3, "c", None, 1), (4, "d", 7, 1)])
        self.assertEqual([run["size"] for run in runs], [2, 1, 1])
        self.assertEqual([run["valid"] for run in runs], [False, False, False])  # fragmented ID, missing ID


if __name__ == "__main__":
    unittest.main()
