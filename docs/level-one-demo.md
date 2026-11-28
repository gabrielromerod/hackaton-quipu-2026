# Level 1 project brief

## Problem

Open Quipu records values, colors, groups and knots by cord. A researcher comparing a record with Huánuco needs to know which cords support a similarity, which values are missing and whether a subtotal could account for the same result. A pair of comparable sums leaves those questions open. This project makes the underlying evidence inspectable in recorded order.

**Question.** Which recorded groups have proportions compatible with the Huánuco reference, and which cords, missing values or alternative arithmetic explain each result?

**Deliverable.** An offline visual search that opens a record by QU or KH, highlights the groups selected by a stated rule and exposes the individual values, source identifiers and unavailable fields. The detailed renderer provides a second view for inspecting physical cords and knots. The results and controls are in the [corpus analysis](visual-search-findings.md) and [pair audit](pair-rule-audit.md).

## What the pull contributed

The merge at `1dfda20` brings a reconstruction pipeline, the `quipu_renderer` package, reconstruction research and tests, and Prettier configuration. It leaves the source dataset unchanged relative to `4f619c8`. The reconstruction code produces a scene with cord IDs, hierarchy, knots, colors, and provenance for the geometry. The renderer exports 2D drawings, printable layouts, glTF and a 3D HTML view. A scene answers where the cords and knots are represented. The offline search uses its separate analysis output to answer why a group is highlighted. [Reconstruction research](research/2026-11-27-quipu-visual-reconstruction.md) · [Data contracts](data-contract.md).

The audit reran the corpus profile, four reconstruction experiments, six analysis tests, and 27 renderer tests. The optional PNG test was skipped in this environment. The audit regenerated the offline search and checked the three demonstration records against the renderer by full cord ID, recorded order, value and parent. The renderer exported illustrated SVGs and 3D pages with matching cords preselected for the cases below. The browser evidence panels and 3D pages are separate views. The 3D pages load Three.js from a CDN and the offline search and SVGs work locally.

### Limits that affect the demonstration

- The profile finds recorded pendant attachment positions for only **3 of 37,526** level-one cords. Group extents and cord lengths are more widely recorded. Interpolated positions, estimated lengths and the expanded 3D layout help readability. Describe reconstructed geometry with its provenance.
- The experiment comparing within-group positions had **zero eligible validation cases** after its filters. Visual spacing belongs to the drawing. The search distinguishes recorded membership and learned boundary proposals in the same cord order.
- **344 windows across 130 records** pass the proportional rule. A generic balance band also produces a strong excess under permutation. Present these as group-level compatibility. The stricter Huánuco template had four fully evaluable archaeological windows and zero matches.
- Use full cord IDs to carry highlights between the two outputs. The reconstruction groups by source ID and can include top cords, while the search evaluates contiguous runs of level-one cords. An on-screen group number can therefore differ between views.

## Three-minute demonstration

1. **Question and reference.** Open the modern Huánuco reference. Explain that the recorded reconstruction has two segments, **2,000 and 1,880**, and that the viewer searches the corpus for explicitly defined group-level similarities.
2. **Show one positive match.** Open **QU0448 / KH0463**. Highlight #12–13 and #14–15. Explain that the totals are **70 and 61**, and the first group accounts for **53.44%**, close to the reference **53.33%**. Open the incomplete window G1–G2 and show cord #1's empty value.
3. **Show why inspecting the cords matters.** Open **Incahuasi · subtotal audit**, **QU0499 / KH0514**, G16–G17. Point to `2,106 = 47 + 460 + 1,599` and `1,653 = 47 + 1,606`. Summing all the cords doubles both totals and keeps the ratio. This demonstrates a competing explanation for the match.
4. **Close with the result.** The tool identifies partial matches and shows which ones a person can verify. Use the full template result and the control against generic balance to state the limits. Keep **KH0172** as an optional question-period example of a missing value constrained by an independent recorded summary.

To show a follow-up search, choose **Huánuco ratios on proposed blocks** and open **KH0565**. Its proposed blocks #5–8 and #9–12 total 29 and 20, and the pair uses a different configuration from the catalog. In the incomplete comparison involving #17–20, the viewer identifies cord #20 as unavailable. For the main demonstration, use the recorded blocks in KH0463 and the published correspondence in Incahuasi. Report 48.63% F1 only when discussing agreement between proposed cuts and catalog boundaries. [Default model and metrics](refined-segmentation.md#fourteen-specialists-and-learned-weights) · [Incahuasi sequence comparison](incahuasi-sequence-validation.md)

## Spoken pitch

> A quipu can look like the Huánuco model when you add the values, even if some of its cords repeat a subtotal. We built a visual search that shows the exact cords behind each match. Here two recorded groups sum to 70 and 61, close to a proportion in the Huánuco reference. In a neighboring group, one value is missing and the system shows why that comparison is incomplete. In a second quipu from Incahuasi, we can show a total and its breakdown, where adding everything would double the numbers while preserving the apparent similarity. Our result is a way to find and inspect evidence for the model, with each match open to verification.
