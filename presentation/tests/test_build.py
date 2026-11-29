"""Checks for presentation/build.py: macro names, number formatting, and that every macro the documents use exists.

Run from the repository root: ``python3 -m unittest discover -s presentation/tests``.
"""

import re
import sys
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(HERE))
import build  # noqa: E402


class MacroNames(unittest.TestCase):
    def test_digits_are_spelled_out(self):
        self.assertEqual(build.macro_name(["tests", "pair4_windows", "p"]), "RTestsPairFourWindowsP")
        self.assertEqual(build.macro_name(["tests", "placebo50_windows"]), "RTestsPlaceboFiveZeroWindows")

    def test_numbers(self):
        self.assertEqual(build.tex_number(52706), "52,706")
        self.assertEqual(build.tex_number(0.610), "0.61")
        self.assertEqual(build.tex_number(0.0001), "0.0001")  # the floor of 9,999 shuffles
        self.assertEqual(build.tex_number("30 % a & b"), r"30 \% a \& b")


class DocumentsUseDefinedMacros(unittest.TestCase):
    def test_every_result_macro_is_generated(self):
        text = build.results_macros()
        defined = set(re.findall(r"\\newcommand\{\\(R\w+)\}", text))
        self.assertIn("RTestsSeed", defined)
        self.assertIn(r"\newcommand{\RTestsSeed}{1549}", text)  # a seed has no thousands separator
        self.assertIn(r"\newcommand{\RTestsPairFourWindowsExcess}{1.52}", text)  # 344 / 227.07, derived
        for doc in ("paper/paper.tex", "pitch/pitch-body.tex"):
            used = set(re.findall(r"\\(R[A-Z]\w*)", (HERE / doc).read_text(encoding="utf-8")))
            self.assertEqual(used - defined, set(), doc)


if __name__ == "__main__":
    unittest.main()
