# Huánuco closure and combined ranking

Research run on 2026-11-28 with Open Quipu revision `00f56d77fd021ead55177dd046c34340638c2609`. The guided visual search provides openings for Huánuco, Santa, Pachacamac, Puruchuco, Incahuasi, and the closure. The evidence panels identify the cords and state what the source supports about the subject of a record.

## Opening and closing

The modern Huánuco model opens with cords #1–2, values `400, 400`, and ends with #25–26, values `500, 500`. Both pairs read `W, W:KB` in the same order. The numerical relation is equal positive values within each pair. The values at the end are 1.25 times the corresponding opening values. The [official fiche](https://hackatonquipu.com/bases#ficha-huanuco) provides the modern reference.

The test uses the first two consecutive, unambiguous pendants in the same valid catalog group. The opening must have two different complete expressions. A match requires the same ordered expressions at a considered ending pair. The three variants and their 999 within-record shuffles (seed 1681) preserve ordinal positions, unknown colors, group layouts, and color frequencies. Each simulation takes the best result across the same eligible ending positions as the observed test.

| Ending rule                                              | Records meeting the shape rule | Color matches | Mean after shuffling | Upper-tail p |
| -------------------------------------------------------- | -----------------------------: | ------------: | -------------------: | -----------: |
| Final two pendants are separate catalog singleton groups |                             23 |             0 |                 0.61 |        1.000 |
| Final two pendants in any catalog grouping               |                            462 |            10 |                13.99 |        0.901 |
| An adjacent pair among the final four pendants           |                            464 |            33 |                41.27 |        0.937 |

The strict test finds no matches under the stated criterion, as did the separately reported audit. Its reported denominator of 18 is different from ours. The external code and exact eligibility filters were unavailable for reconciliation. Both end-position relaxations produced fewer matches than the shuffled baseline. The relaxed color matches included zero cases with equal positive values within both pairs.

Two follow-up checks use 999 shuffles at seed 1682 and a separate two-test correction. A pair including a recorded level-one `T` cord in the last eight positions has four shape-eligible records, all with identical opening colors. The interior check scans valid catalog group boundaries before the last four pendants. It finds 19 color matches among 359 shape-eligible records versus 55.37 on average after shuffling. One interior case, KH0570, repeats `MB, W` and the within-pair equality in `1, 1 → 3, 3` at #1–2 and #12–13. The repeated pair is internal. Its accounting role remains unresolved. These tests constrain the specified motifs and leave other closure structures open.

## What the plan contributes

The supplied _Plan Hackaton Quipu 2026_, pages 4, 7–11, separates structure, numbers, and color. It proposes a fixed 30/40/30 blend and suggests rerunning the whole search under relevant controls. Both ideas are used as a baseline here. The plan's histogram is illustrative, and the later team-reported 63–78% top-five retrieval, near 5% false alarms, global p of 0.0005, and eight adjusted candidates require the trial outputs and candidate IDs to audit. The published-pair recovery for Incahuasi tests a different task with independent published correspondences. [Incahuasi benchmark](incahuasi-sequence-validation.md)

The fiche has three denominators. Its 26 pendants sum to **4,028**, including 148 on #22–24. The organizers' compared pendants sum to **3,880**. The model proposes **4,000**. The six local service categories in the reconstruction each correspond to an alternating `AB` or `W` run. Reuse of the same expressions across distinct categories supports using changes to locate boundaries. [Reference reconstruction and arithmetic](nested-totals.md)

## Local held-out ranking test

There are 445 archaeological records with at least ten recorded level-one values in this snapshot. Of these, 303 provide a window of 26 consecutive unambiguous pendants with ten positive recorded values. Structure measures catalog boundary agreement, color measures observed adjacent expression change agreement, and numbers measure scale-adjusted log-ratio similarity. The output keeps each score and numeric coverage. Windows are candidates for inspection.

The fitting and test partitions have disjoint QU identifiers. Each partition generates 120 synthetic search trials with one reference pattern and up to 29 distractors from its own background records. Five of 26 target values are masked, scale and numeric values are perturbed, and some group boundaries and chromatic transitions are changed. Nine distractors share one perturbed reference signal each and use the other two signals from real windows. The remaining distractors are real windows. This benchmark rewards evidence across channels and measures recovery of constructed cases. It does not establish detection at corpus scale, false-alarm rate, or classification by historical genre.

| Method                                  | First place on held-out simulations | Top five on held-out simulations |
| --------------------------------------- | ----------------------------------: | -------------------------------: |
| Numeric signal                          |                              34/120 |                          120/120 |
| Plan weights 30/40/30                   |                             118/120 |                          120/120 |
| Weights selected on fitting simulations |                             118/120 |                          120/120 |

The fitting search retained the plan weights. The improvement was in first place, with the top-five metric saturated for both methods. This comparison is independent of the corpus's rule-derived candidate labels. It still uses synthetic ground truth. Keep the fixed blend until a learned combination improves a predeclared metric on shared held-out trials.

The offline viewer shows five provisional QU-distinct candidates and their best windows. For each candidate, 50 alternatives shuffle target values within reference groups while retaining group totals. The system repeats the same window search for each alternative within that record and displays how often an alternative reaches the observed score. This is a specificity diagnostic for the displayed candidates. Formal discovery claims would additionally need selection-aware calibration across the entire searched corpus.

To combine an external detector, obtain its corpus revision, QU/KH and cord alignment per hit, per-method scores, trial assignments and outcomes, and permutation level. Use the same held-out trials for the standalone models and their combination. Keep historical evidence in a separate source-backed field. The labels can distinguish direct documentary evidence, a proposed connection such as Santa–Corongo, and an unresolved subject. A numeric or chromatic ranking can nominate a record for review. A documented connection supplies the evidence for its subject.

## Run

```sh
python analysis/archive_retrieval.py
python analysis/closure_study.py
python analysis/rank_experiment.py
python visualization/build.py
```

Run after the standard corpus build. Open `dataset/processed/visual-search.html` and use **Published Incahuasi alignments**, **Opening and closing cords**, or **Experimental ranking and validation**. All outputs carry the same core data hash. [Handoff](visual-search-handoff.md) · [Data contract](data-contract.md)
