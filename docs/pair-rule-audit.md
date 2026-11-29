# Why some pairs match the Huánuco ratio

November 28, 2026. Exploratory follow-up on Open Quipu `00f56d77fd021ead55177dd046c34340638c2609`.

The pair ratio can detect two different structures. In Pachacamac, neighboring color sequences sometimes encode the same ordered values. In the Incahuasi archive, adding all values in a group can count an internal total a second time. The [original visual search findings](visual-search-findings.md) give the corpus-wide pair rule and its denominators.

## Pachacamac · QU0168 / KH0172 (AS156)

The strongest example in the corpus by count of Huánuco pair hits has 17 hits across 23 evaluable pair windows. Inspecting the actual cords reveals a more specific structure. The exact palettes `[B:BB:GG, W]` and `[B, B]` alternate. Across the 15 consecutive pairs in that direction, the first values agree all 15 times, including all three pairs with a missing second value on the `W` cord. Of the 12 fully observed pairs, five repeat the entire ordered tuple exactly and eight have an absolute difference of at most one across both positions. The reversed color direction has one exact match among 10 complete comparisons and four within a difference of one.

| Paired groups | Orders            | Ordered values in the first and second groups |
| ------------- | ----------------- | --------------------------------------------- |
| G2 and G3     | #5–6 and #7–8     | `(140, 360)` and `(140, 360)`                 |
| G4 and G5     | #9–10 and #11–12  | `(20, 50)` and `(20, 50)`                     |
| G6 and G7     | #13–14 and #15–16 | `(20, 40)` and `(20, 40)`                     |
| G8 and G9     | #17–18 and #19–20 | `(20, unavailable)` and `(20, 50)`            |
| G19 and G20   | #38–39 and #40–41 | `(20, 52)` and `(20, 51)`                     |
| G21 and G22   | #42–43 and #44–45 | `(20, 52)` and `(20, 51)`                     |
| G23 and G24   | #46–47 and #48–49 | `(20, 52)` and `(20, 51)`                     |

Large identifies #37 as a marker affixed to the main cord. It separates a section with five exact replications among seven complete pairs from a section with zero exact replications among five complete pairs. The first three complete pairs after the marker show the same `52 / 51` difference in the second position, and two later pairs show `50 / 52`. The marker makes the difference between sections inspectable. The missing `W` values at #18, #51 and #55 remain unavailable. The historical working description is [Ascher and Ascher, AS156, pp. 979–986](https://courses.cit.cornell.edu/quipu/data/as156.pdf).

The audit scanned valid consecutive groups of exactly two cords each with complete color expressions and distinct ordered palettes. It retained directional families with at least five complete numeric pairs. The two qualifying directions both came from KH0172. An exact re-pairing test preserves each intact right-group tuple and shuffles its assignment to left groups in the selected direction. It conditions on the complete pairs, retaining both palettes and the numerical dependencies within each tuple. Pooling all 12 complete pairs gives **8 observed versus 4.17 expected** at a distance of one (one-sided exact `p=0.0093`). Restricting the same test to permutations within each side of the physical marker gives **8 versus 6.06** (`p=0.1243`). The pooled effect is sensitive to segment composition. Exact, ±1 and ±2 results are exploratory and were evaluated after seeing the record.

The Aschers already described the alternating palettes and the stronger arithmetic relationship. The first eight cords are **two four-position summaries of 1,000 each**. They correspond to the seven four-cord sets before and the seven after the marker. We reproduced their schema on the pinned corpus with its actual nulls. Six of eight positions reconcile exactly from recorded data. [Ascher and Ascher, AS156, pp. 983–985](https://courses.cit.cornell.edu/quipu/data/as156.pdf#page=5).

| Detail section | Four summary values  | Observed sums by matching position | Conditional difference on missing values       |
| -------------- | -------------------- | ---------------------------------- | ---------------------------------------------- |
| Before #37     | `160, 350, 160, 330` | `160, 300, 160, 330`               | `#18 = 50` if the published relationship holds |
| After #37      | `140, 360, 140, 360` | `140, 256, 140, 360`               | `#51 + #55 = 104` under the same relationship  |

The second equation alone admits multiple assignments. The published Ascher hypothesis is `52 + 52` for their broken cords P50 and P54, corresponding to catalog orders #51 and #55 because Open Quipu assigns #37 to the marker. The compared summaries and details add to a conditional **4,000** only when both representations of these two sections are added together. The underlying accounting structure described by the Aschers contains two detail sections of 1,000 and two corresponding summaries. This gives an exact-looking total shared with the Huánuco hypothesis through a different grouping operation.

## Incahuasi · QU0499 / KH0514 (UR275)

Incahuasi accounts for **62 of 344** Huánuco ratio windows. In **31 of those 62**, the first cord in **both** groups equals the sum of the remaining cords within 2% of that sum. Across other recorded and unrecorded provenances, the corresponding count is **7 of 282**. Across the whole corpus, 38 windows flag both groups and 28 flag one. These counts are a descriptive audit of windows that can overlap. A flagged equation identifies an arithmetic explanation to inspect. The independent Incahuasi excavation study describes internal sums and repeated fixed values in the storage archive. [Urton and Chu, _Accounting in the King's Storehouse_](https://doi.org/10.7183/1045-6635.26.4.512), [original excavation inventory](https://static.cambridge.org/content/id/urn%3Acambridge.org%3Aid%3Aarticle%3AS1045663500008786/resource/name/S1045663500008786sup001.pdf).

**G16–G17** is an exact example. G16 starts with 2,106 at #78, and #79–81 give `47 + 460 + 1,599 = 2,106`. G17 starts with 1,653 at #82, and #83–84 give `47 + 1,606 = 1,653`. Adding all cords gives **4,212 / 3,306**, while using one subtotal per group gives **2,106 / 1,653**. The ratio is identical. This is why a ratio-only model can continue matching even after correcting the double-counted magnitude. In UR275, all ten ratio hits have two subtotal-compatible groups under this screen. [Urton, _Yungas_ 2(6), pp. 48–49](https://cdn-cms.f-static.com/uploads/410535/normal_5c089c5c8c5f3.pdf).

## Demonstrate the difference

1. Open **Pachacamac · paired values**, inspect G2–G3, then select the incomplete G8–G9 and the recorded marker at #37. Use **Compare summary with details** on each side to see where the eight positions reconcile and what can be inferred conditionally about the missing cords.
2. Open **Incahuasi · subtotal audit** and inspect the automatically selected G16–G17. Read the two internal equations, then switch to **Group pair** to see the same groups pass the Huánuco ratio. Present them as a control that exposes the ambiguity of the ratio.

Run `python analysis/audit_pair_matches.py` after generating the primary analysis and then `python visualization/build.py`. The exact value tuples, marker source, permutations and provenance denominators are in `dataset/processed/pair-audit.json`.
