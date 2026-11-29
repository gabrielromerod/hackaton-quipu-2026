# Analysis status, real blockers and the specificity follow-up

Date: 2026-11-28 (late evening, America/Lima event time). Corpus: Open Quipu revision
`00f56d77fd021ead55177dd046c34340638c2609`. Written for the team's final review before the pitch.

**Update, same night:** the three teammate branches were merged into `scientific-standards` (see [After the merge](#after-the-merge)). The inventory below describes the state before that merge.

This note answers three things: what exists on each branch, which of the reported claims hold when checked, and what a
new follow-up test adds. Every statement is tagged **verified** (we ran it or read it in the committed code or output),
**reported** (stated by a teammate or an agent summary, not re-run) or **not confirmed**.

## Short version

- The catalog already groups the cords (`okr_group_id`). Every result that matters uses those groups. The work that
  tried to predict groups (14 segmentation models) answers a question nobody needs answered and is used by no result.
- The team has two analysis proposals. They do not contradict each other; they measure different things, and only one
  of them has a chance baseline.
- New result: the pair signal is a **symmetric peak at 50/50**. In the part of the Huánuco band that a 50/50 band does
  not cover, the count is at chance (94 observed, 87.3 expected, p = 0.24). The signal is balance between neighbouring
  groups, not the Huánuco proportions.
- New result: a four-group, two-block version of the template is **3.5 times** as common as chance (44 against 12.6).
  Balance is nested. Nine windows fit the ordered state-then-local variant; they are listed below for inspection.
- The script behind the newest proposal, `analysis/group_patterns.py`, is in no remote branch. Only its 43 MB output is.

## Inventory of branches

Checked with `git fetch origin` at 22:40 on 2026-11-28.

| Branch                                          | Head      | Author    | Contains                                                                                                                                         | State against `main`                   |
| ----------------------------------------------- | --------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------- |
| `main`                                          | `2e3905c` | Gabriel   | Reconstruction pipeline, 2D and 3D renderer, paper and pitch                                                                                     | —                                      |
| `quipu-evidence-handoff`                        | `a62f7e3` | Christian | Proposal A: pair rule, full template, permutation nulls, placebos, ranking, closure, branches, Incahuasi and Santa controls, segmentation models | 4 ahead, 5 behind; conflicts in 3 docs |
| `evidence-viewer`                               | `8453aa5` | Josimar   | Proposal A at an earlier commit plus an API exporter and a Spanish evidence viewer                                                               | 4 ahead, 6 behind; conflicts in 3 docs |
| `react-viewer` (same as `front_avance_huanuco`) | `65868be` | Christian | Proposal B's viewer: 3D catalog server, group matching panel, "Compare with Huánuco" page, and two committed reports                             | 2 ahead, 2 behind; conflict in 1 doc   |
| `scientific-standards`                          | local     | Gabriel   | This note, the specificity study, the revised paper and pitch                                                                                    | not pushed                             |

A trial merge (`git merge-tree`) shows conflicts only in `README.md`, `analysis/README.md`, `docs/README.md`,
`docs/data-contract.md` and `visualization/README.md`. No source file conflicts. **Verified.**

## The two proposals

**Proposal A, window statistics** (`quipu-evidence-handoff`). Fixed rules derived from the reference record, applied
to pairs of adjacent catalog groups, and compared with shuffles of the values inside each record. It answers: _is this
shape more common than chance?_ It has seeds, tests and reproduction commands. Its main results were re-run for the
paper and again, independently, for this note.

**Proposal B, group-by-group similarity** (`react-viewer`). For any catalog group, list the most similar groups in
other quipus under five views: ordered numeric shape, knot notation, subsidiary branches, color rhythm and scale. The
overall score weights them 30/25/25/10/10 when either group has subsidiaries and 35/35/12/18 (no branch term) when
neither does. It answers: _which groups look alike?_ Its author is Juan Aquino Espinoza. The report also gathers groups into 34 families and gives 22 of them an order-shuffle control (99 shuffles each). The nearest-neighbour lists and the Huánuco page have no chance baseline: a nearest neighbour always exists. This is the view the teammate describes in the voice note.

The two also read the corpus at two sizes. A uses one number per pendant cord and its catalog group; its code reads the Medium edition and audits it against Small, which holds the same pendant cords. B uses the Large edition, with knots, subsidiaries and physical attributes.

They fit together: B finds places to look, A says whether a kind of match is rarer than chance.

## Claims checked

| Claim                                                                               | Source          | Status                                                                                                                                                              |
| ----------------------------------------------------------------------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cords are already grouped                                                           | Teammate        | **Verified.** All 37,526 level-one cords carry `okr_group_id`; 103 have a non-positive ID                                                                           |
| The Huánuco reference has 21 cords                                                  | Teammate        | **Verified with a caveat.** Groups G1–G4 hold 21 pendants. The full record has 26 pendants in 7 groups, plus 2 subsidiaries                                         |
| Compare group by group, same number of cords, no missing value                      | Teammate        | **Verified** in `visualization/quipu_renderer/huanuco.py` on `react-viewer`                                                                                         |
| Five criteria in the overall score, with those weights                              | Teammate, agent | **Verified** in the committed report's `metrics_spec`. The code that computes it is missing                                                                         |
| Minimum combined total of 20                                                        | Teammate, agent | **Verified** for the pair rule. The group-by-group Huánuco page does not apply it                                                                                   |
| At least two cords per group                                                        | Teammate        | **Verified** in both proposals                                                                                                                                      |
| No quipu copies the six Huánuco blocks: 0 matches, 2 quipus had six complete groups | Teammate, agent | **Verified.** 51 positional windows, 4 complete in 2 records, 0 matches                                                                                             |
| "No quipu is a copy; all are different"                                             | Teammate        | **True for Huánuco only.** The same report lists a catalogued duplicate (KH0140 and KH0483, 14 of 15 values equal) and the three published Incahuasi matching pairs |
| 344 balanced pairs in 130 quipus, more than chance                                  | Agent           | **Verified twice**: 344 against 226.7 expected (999 shuffles) and against 226.1 (9,999 shuffles, new code)                                                          |
| Pairs are "~50/50 or 55/45"                                                         | Agent           | **Verified.** The band is 49.3–62.0 %                                                                                                                               |
| 195 of the 344 also fit an exact 50/50                                              | Agent           | **Not confirmed.** 250 of 344 fall in the team's 50/50 band (43.7–56.3 %); 49 windows have exactly equal totals                                                     |
| Colors separate groups                                                              | Teammate, agent | **Reported**, consistent with the evidence branch: same color at 53.6 % of adjacent pairs inside groups, 26.0 % across (p = 0.001)                                  |
| 55 pendants equal the sum of their subsidiaries, more than chance                   | Agent           | **Reported.** 55 of 1,149; the controlled comparison is 48 against 34.9 (p = 0.008)                                                                                 |
| Closing `[500, 500]` with the opening colors: 0 matches                             | Agent           | **Reported.** 0 under the strict rule; the relaxed rules give 10 and 33, both below their shuffled means                                                            |
| Exact Huánuco branches: 0, one approximate, same as chance                          | Agent           | **Reported.** p = 0.592                                                                                                                                             |
| "Two thirds of the data left out"                                                   | Agent           | **Imprecise.** 66 % of pendant values are _known_. 972 of 3,756 pair windows (26 %) are evaluable; 2,495 are incomplete and 221 more are ruled out                  |
| More than 8,700 broken or cut cords                                                 | Agent           | **Verified.** 8,707                                                                                                                                                 |
| 17 empty records, 588 remain                                                        | Agent           | **Verified.** 600 QU entries make 605 QU/KH record slots; 588 have cords, 17 do not                                                                                 |

## Real blockers

1. **Proposal B cannot be reproduced.** `group-patterns.json` names its generator, `python analysis/group_patterns.py
--seed 2026`. That file exists in no remote branch, and `react-viewer` has no `analysis/` code beyond reconstruction.
   The five-part score, the 34 "families" and their shuffle controls can be read but not re-run or audited.
   **Action for the author:** push the script and its tests.
2. **Proposal B had no base rate for Huánuco matches.** The comparison page ranks every same-size group by distance, so
   it always shows matches. Whether they mean anything was unknown. The study below supplies the base rate.
3. **The two bands overlap.** The 50/50 placebo band (43.7–56.3 %) and the Huánuco band (49.3–62.0 %) share most of
   their range, so "the placebo is stronger" could not tell the two explanations apart. The study below separates them.
4. **Generated reports are committed.** `react-viewer` tracks 63 MB of generated output derived from the corpus
   (`group-patterns.json`, `visual-search.json`). The repository rule keeps generated results out of Git, and the event
   rules restrict redistribution of the corpus. This needs a team decision before that branch is merged.
5. **Three unmerged lines of work.** The conflicts are in five documentation files only, so this is an hour of work, not
   a rewrite. `evidence-viewer` holds an older copy of the analysis than `quipu-evidence-handoff`.
6. **The segmentation detour.** `segmentation.py`, `refine_segmentation.py`, `context_segmentation.py`,
   `ensemble_segmentation.py` and `stack_segmentation.py` (about 1,700 lines) predict group boundaries that the catalog
   already records. The best ensemble reaches F1 48.6 % against a 46.4 % baseline. No result depends on it. It should be
   presented, if at all, as a side experiment.

## Specificity follow-up

`analysis/huanuco_specificity.py` is self-contained: it reads `dataset/raw/open-quipu/medium/cords.csv`, takes groups
from the catalog, and re-implements the pair rule. Its tests assert that it reproduces the evidence branch counts:
3,756 positional windows, 1,040 complete, 972 evaluable, 344 matches in 130 records, placebos 396 and 110, and the 411
same-size groups reported by the viewer for G1. Run on 2026-11-28 with 9,999 within-record shuffles, seed 1552, in about
95 seconds. The smallest reportable p is 0.0001.

```sh
python3 analysis/huanuco_specificity.py
python3 -m unittest discover -s analysis -p "test_huanuco_specificity.py"
```

### Where the excess is

| First group's share of the pair              | Observed | Expected | Ratio | p        |
| -------------------------------------------- | -------: | -------: | ----: | -------- |
| 38.0–43.7 % (mirror image of "Huánuco only") |       75 |     86.6 |  0.87 | 0.93     |
| 43.7–49.3 % (50/50 band only)                |      146 |    102.8 |  1.42 | ≤ 0.0001 |
| 49.3–56.3 % (overlap of both bands)          |      250 |    138.7 |  1.80 | ≤ 0.0001 |
| 56.3–62.0 % (Huánuco band only)              |       94 |     87.3 |  1.08 | 0.24     |
| Exactly equal totals                         |       49 |     13.4 |  3.66 | ≤ 0.0001 |

In two-point bins the profile peaks at 50–52 % (118 against 50.1) and falls off the same way on both sides. The bin
that holds the model's local share, 58–60 %, has 25 windows against 29.9 expected. The bin with the state share,
52–54 %, has 58 against 37.3, and its mirror image, 46–48 %, has 57 against 36.7.

**What this supports:** neighbouring catalog groups tend to have similar totals, often identical ones.
**What it does not support:** a preference for the Huánuco proportions of 53 % and 58 %.

### Two-block template

Four consecutive valid groups, each pair inside the Huánuco band, and the first pair holding 52 % (± 4 points) of the
four. This is the model without its two closing cords: stricter than the pair rule, looser than the six-group template
that only four windows could test. 2,557 positional windows, 393 evaluable.

| Variant                                       | Observed | Expected | Ratio | p        |
| --------------------------------------------- | -------: | -------: | ----: | -------- |
| Either order                                  |       44 |     12.6 |  3.49 | ≤ 0.0001 |
| State share first (53 %), local second (58 %) |        9 |      3.2 |  2.81 | 0.003    |

The nine ordered windows, for inspection in the 3D viewer:

| Quipu           | Pendants | Group totals                   | Pair 1 % | Pair 2 % | Block % |
| --------------- | -------- | ------------------------------ | -------: | -------: | ------: |
| QU0035 / KH0036 | 7–18     | 18, 16, 18, 15                 |     52.9 |     54.5 |    50.7 |
| QU0072 / KH0073 | 1–8      | 22, 21, 20, 17                 |     51.2 |     54.1 |    53.8 |
| QU0120 / KH0123 | 104–123  | 580, 570, 570, 351             |     50.4 |     61.9 |    55.5 |
| QU0152 / KH0156 | 73–108   | 304, 299, 356, 237             |     50.4 |     60.0 |    50.4 |
| QU0160 / KH0164 | 9–16     | 703, 685, 831, 613             |     50.6 |     57.5 |    49.0 |
| QU0226 / KH0232 | 5–25     | 46, 40, 43, 32                 |     53.5 |     57.3 |    53.4 |
| QU0240 / KH0247 | 16–35    | 17,836, 14,592, 16,293, 12,928 |     55.0 |     55.8 |    52.6 |
| QU0431 / KH0446 | 12–31    | 303, 291, 299, 190             |     51.0 |     61.1 |    54.8 |
| QU0502 / KH0517 | 223–258  | 1,641, 1,507, 1,898, 1,410     |     52.1 |     57.4 |    48.8 |

**Caution.** This test was defined after the pair results were known. Its excess is partly the pair excess counted
again, because two balanced pairs in a row is what a record of similar-sized groups produces. Nine windows are too few
to rank. They are places to look.

### Group-by-group shapes (Proposal B's Huánuco page)

Catalog groups of the same size as a reference group, complete and positive, within an L2 distance of 0.05 between
ordered proportions.

| Reference group                          | Eligible groups | Within 0.05 | Expected | p        |
| ---------------------------------------- | --------------: | ----------: | -------: | -------- |
| G1 `400, 400`                            |             411 |          99 |     73.1 | ≤ 0.0001 |
| G2 `150, 150, 200, 200`                  |             316 |           1 |      1.2 | 0.71     |
| G3 `120, 60, 120, 60, 400, 40`           |             227 |           0 |     0.03 | 1.0      |
| G4 `240, 40, 40, 40, 60, 40, 40, 40, 40` |             128 |           1 |     0.01 | 0.008    |
| G5 `68, 40, 40`                          |             344 |           2 |      5.6 | 0.98     |

- G1 is two equal cords. It matches `1, 1` as well as `400, 400`. It is common because equal neighbours are common.
- G4's one match is QU0148 / KH0152, pendants 73–81 (`89, 15, 9, 10, 21, 19, 13, 14, 13`). At a looser distance of
  0.10 there are six, against 0.5 expected, three of them in KH0152. All have a large first cord followed by smaller
  ones. A shuffle destroys any "large value first" habit, so this is evidence for that habit, not for Huánuco.
- Records that repeat two or more reference shapes: 2 (KH0079 and KH0189, both G1 with G5), against 1.5 expected
  (p = 0.44). None repeats three. The viewer's "multi-match" list is at chance level.
- The distances this script computes for KH0079 (0.0378, 0.0587) and KH0189 (0.0497) equal those stored in
  `group-patterns.json`. That part of the missing script's output is independently confirmed.

## After the merge

`quipu-evidence-handoff`, `evidence-viewer` and `react-viewer` were merged in that order. Conflicts were limited to
`README.md`, `analysis/README.md`, `docs/README.md`, `docs/data-contract.md` and `visualization/README.md`, and were
resolved by keeping both sides. No source file needed a manual resolution. Checked on the merged tree on 2026-11-28:

| Check                                                                    | Result                                                                                    |
| ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| `python3 -m unittest discover -s analysis`                               | 64 tests pass                                                                             |
| `python3 -m unittest discover -s analysis/reconstruction -p 'test_*.py'` | 52 tests pass                                                                             |
| `npm run test:viewer`                                                    | 7 tests pass                                                                              |
| `python3 analysis/run.py --permutations 999 --seed 1549`                 | 344 against 226.74; same JSON content as the `visual-search.json` committed by the viewer |
| `python3 analysis/closure_study.py`                                      | 0, 10 and 33 matches against 0.61, 13.99 and 41.27 (p = 1.0, 0.901, 0.937), as documented |
| `python3 analysis/branch_similarity.py`                                  | p = 0.592; 55 of 1,149 subtotal equalities, as documented                                 |
| `python3 analysis/rank_experiment.py`                                    | Same five candidates and controls (1, 14, 32, 9, 15 of 50)                                |
| `python3 analysis/reconstruction/validate_corpus.py`                     | 588 records, 0 failures, 78.6 s                                                           |
| `python3 visualization/serve_3d.py --port 8799`                          | Catalog, a record page and `/huanuco.html` answer with HTTP 200                           |

The React port of the 3D viewer (`react-viewer` at `37527a2`) was merged afterwards, on 2026-11-29; its 7 helper tests pass and the API routes it reads answer with HTTP 200.

This closes blocker 5 and moves the closure and branch results from **reported** to **verified**. Blockers 1 and 4
remain: `analysis/group_patterns.py` is still missing, and the two generated reports it relates to are now tracked in
the merged tree because the 3D catalog needs them and they cannot be regenerated without that script. Not checked:
the segmentation scripts (they need scikit-learn and XGBoost), the Windows launcher `START-HERE.cmd`, and the viewers
in a browser.

## What we can and cannot say

**We can say**

- No archaeological quipu in the corpus reproduces the six-group Huánuco template, with little power to detect one.
- Adjacent catalog groups have similar totals far more often than a shuffle of the same values gives, and this balance
  is nested across four groups.
- The preferred split is 50/50. The Huánuco proportions are not preferred.
- Five ranked candidates and nine two-block windows are worth inspecting, with every cord traceable.

**We cannot say**

- What any quipu records. A compatible structure is not a translation.
- That balanced pairs are "state against local". Nothing here separates that reading from a general habit of recording
  comparable quantities side by side.
- That the 3D viewer's similarity scores are meaningful beyond description, until their script is in the repository
  and has a chance baseline.
- Anything about the three quarters of pair windows that are not evaluable because a value is missing.

## Next steps for the team

1. Push `analysis/group_patterns.py` (author of `react-viewer`).
2. Decide whether the two generated reports stay in Git.
3. Review and merge `scientific-standards` into `main`; it already contains the three teammate branches.
4. In the pitch, say "balance" where earlier drafts said "Huánuco-like". The slide and script already do.
5. If time remains: open the nine two-block windows in the 3D viewer and note colors and subsidiaries; that is the
   cheapest way to learn whether any of them deserves a place among the five candidates.

## Open questions from the voice note

- _Does a cord-by-cord search mean anything?_ Not tested here. Proposal A's ranking already scores 26-pendant windows
  cord by cord; only one of its five candidates beats its own shuffles.
- _Why are groups of one cord excluded?_ A single value has no internal shape. The two closing `500` cords of the model
  can only be compared by magnitude, which depends on the size of the community recorded.
