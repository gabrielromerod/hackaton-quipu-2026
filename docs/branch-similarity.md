# Compare cords with subsidiary branches

November 28, 2026. The analysis uses the pinned Open Quipu corpus and the modern Huánuco reference. [Reference model](reference/huanuco-model.md).

Treat the object as a hierarchy. A pendant attaches to the primary cord, and a subsidiary attaches to a pendant or another subsidiary. `parent_cord_id` provides a recorded attachment. The pendant and every subsidiary keep their own values and colors. Numerical blanks stay unavailable.

## Huánuco pair

The reference pendants #3 and #4 both carry 150, and their respective subsidiaries carry 10 and 20. Search for adjacent unambiguous level-one ordinals, each with exactly one direct level-two subsidiary and no deeper descendants. With complete values, measure the first pendant's share of both pendant totals and each subsidiary's share of its own pendant. The distance is the largest absolute deviation from the three reference fractions `(0.5, 10/150, 20/150)`. This L-infinity distance keeps a large mismatch in any one feature visible. Color codes remain inspectable separately.

There are 2,028 structurally eligible pairs across 229 records, of which 1,016 are numerically evaluable across 176 records. Exact value tuple matches total zero. Thresholds of one, two, and four percentage points give zero, one, and six pairs respectively. KH0432 #23–24 is closest, with pendant/subsidiary pairs `25/2` and `26/3` and a maximum difference of 1.79 percentage points. The two-point result has upper-tail p = 0.592 under 999 permutations of known subsidiary values among the branches of the same record, keeping the pendant values and branch positions fixed. Present KH0432 as a structural example.

## Accounting relationship

A second test asks whether a pendant equals the sum of two or more direct level-two subsidiaries, requiring complete values. It finds 55 equalities among 1,149 eligible pendants. Among the 970 cases where a comparison partner with a different child sum exists in the same record and with the same child count, there are 48 observed equalities. Permuting the complete subsidiary totals within these sets gives a mean of 34.94 across 999 draws (upper-tail p = 0.008). This is evidence for a subset of pendants with an arithmetic relationship to their subsidiaries. The comparison controls for record and number of subsidiaries and does not establish the historical subject of a cord.

In KH0055, pendant #3 has value 43 and its three subsidiaries have values 2, 4, and 37. In KH0002, pendant #12 has value 3 and its subsidiaries have values 2 and 1. The arithmetic illustrates how a subsidiary may be part of a breakdown. The Huánuco reference branches instead show 150 with 10 or 20, and their fields must stay individually visible.

After the primary analysis, run `python analysis/branch_similarity.py` and `python visualization/build.py`. In the offline visor open **Compare Huánuco branches** to inspect proportional candidates and examples of parent/subsidiary sums. Exact source IDs and results are in `dataset/processed/branch-similarity.json`.
