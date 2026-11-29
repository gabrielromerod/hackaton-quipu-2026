# Refined cord segmentation

Research run on 2026-11-28 on the pinned Open Quipu snapshot. The earlier [linear segmentation study](segmentation-validation.md) is still reproducible. This follow-up compares methods under one shared protocol using five outer folds. It evaluates 36,674 adjacent pendant pairs with known catalog labels across 583 records, including 5,832 annotated boundaries. All slots of a QU stay together. Each test fold is scored by a model fitted on three other folds and calibrated on the remaining fold. The earlier single-split F1 is a separate measurement.

| Method                                              |  Precision | Recall |         F1 |
| --------------------------------------------------- | ---------: | -----: | ---------: |
| Predict a cut at every known color change           |     21.74% | 66.34% |     32.75% |
| Logistic regression with the original features      |     28.37% | 61.45% |     38.82% |
| Boosted trees with the original features            |     37.13% | 45.70% |     40.97% |
| Boosted trees with added cord and sequence features |     37.89% | 47.82% |     42.28% |
| Trees with a validation-selected sequence decoder   |     37.71% | 48.20% | **42.32%** |
| Fewer proposals for review                          | **51.61%** | 30.56% |     38.38% |

The refined segmentation reaches a higher F1 than the logistic comparator in four of the five folds. Relative to the logistic comparator, it reduces cuts that disagree with the catalog from 9,051 to 4,643 and recovers fewer annotated cuts, 2,811 versus 3,584. It is a better balance under F1, with an explicit recall tradeoff. The review mode selects cutoffs on validation with a target precision of 60% and requires at least 15 true positives. In outer testing it returns 1,782 matching cuts among 3,453 proposals. The realized precision is 51.61%.

## What changed

1. A histogram gradient-boosted tree model learns nonlinear interactions. The first tree fit uses the original color, numerical, physical and order features. The extended fit adds cord attachment type, twist, material, termination, thickness and twist angle where available, plus recorded counts, shapes and directions of accepted knots. Text attributes are compared as codes. A group of periodic features measures the record's own color-change behavior at different phases. Independent contributions of individual added features would require additional ablations. [Classifier documentation](https://scikit-learn.org/stable/modules/generated/sklearn.ensemble.HistGradientBoostingClassifier.html)
2. The physical feature join uses the raw namespace, cord ID, QU and record slot. It preserves conflicts as unavailable. The knot join checks the accepted knot ID, QU and cord ID. Group annotations supply the benchmark labels and the training duration prior. Catalog spacing and group identifiers are excluded from the edge-model inputs. Gaps and tied orders split the modeled spans.
3. The decoder searches the sequence for the cuts with the highest joint score under a training-derived block-length prior. It considers contiguous spans and allows long blocks with a saturated tail cost. The length penalty is chosen on validation and was active in two folds. Its change in aggregate F1 was only 0.03 percentage points relative to the extended tree model.

The model is calibrated against catalog group labels and can learn practices reflected in those annotations. Out-of-fold testing supports comparison between methods on these records. An archaeological interpretation of a cut still needs evidence about the object or its context.

## Cross-calibration and how much segmentation is needed

The [event rules](reference/event-rules.md) set research questions for the visual search without a required F1. Existing groups supply the exact catalog overlay. The audit found labels on **36,674 of 36,797** eligible adjacent pairs. Of the 585 records with eligible adjacent pairs, 579 have labels for every eligible pair. **KH0384 accounts for 95 of the 123** unevaluable pairs. Ties and order gaps fall outside those denominators. Directly sampled attachment coordinates cover zero eligible pairs, so observed pendant spacing remains a candidate feature for new photographic or physical measurements.

| Method, same outer QU folds                                            |  Precision |     Recall |   Exact F1 |
| ---------------------------------------------------------------------- | ---------: | ---------: | ---------: |
| Refined segmentation from the earlier experiment                       |     37.71% |     48.20% |     42.32% |
| Boosted trees with wider cord context                                  |     38.31% |     44.50% |     41.17% |
| Extra Trees with wider cord context                                    |     36.74% |     51.71% |     42.96% |
| Validation-selected blend of the wider-context models                  |     37.36% |     46.76% |     41.53% |
| Mean of four cross-calibrated boosted trees                            |     39.40% |     54.22% |     45.64% |
| Cross-calibrated ensemble with local score adjustment                  | **40.47%** | **52.81%** | **45.83%** |
| Ensemble review cuts, threshold with a 60% validation precision target | **62.02%** |     25.62% |     36.26% |

For each outer test fold, four models rotate the calibration fold among the four remaining folds. Each model learns from three folds. The ensemble averages their scores on the outer test fold. The threshold and local score adjustment are selected using only the pooled inner predictions, where each record is scored by a model trained without it. The local adjustment emphasizes high cut scores relative to neighboring scores within a contiguous span. This adds **269** true cuts and removes **113** false cuts compared with the refined result. A paired 999-resample QU bootstrap gives **+2.01 to +5.21 percentage points** for the F1 difference. This estimates variability on the benchmark; the experiment uses the same corpus and these folds have been used in several studies. Validation on a separate archive or a newly annotated set would test transfer.

The wider context uses shared color components, neighboring color distributions, repeated sequences of 2–12 positions, and local contrasts in cord length, value, and subsidiary counts. The test retains catalog spacing and IDs outside the inputs. The best result comes from more stable training and calibration using the existing features. The exploratory wider-context run is available for reproduction and comparison.

Use the ensemble for showing competing cuts and the review overlay for a shorter queue. The review overlay agrees with **1,494 of its 2,409** proposals. The score measures agreement with existing annotations. A proposed group in KH0384 needs a separate source check before it can support a historical interpretation.

## Combining review cuts and general cuts

The ensemble thresholds were checked on the same 36,674 labeled edges. All **2,409** review proposals already occur among the **7,610** general ensemble proposals, so their union has the same **45.83%** F1. The additional general proposals contain **1,586** matching cuts and **3,615** false positives, giving **30.49%** precision in that part of the list.

| Exploratory rule                                                                         | Exact precision |     Recall |         F1 |
| ---------------------------------------------------------------------------------------- | --------------: | ---------: | ---------: |
| General ensemble or ensemble review                                                      |          40.47% |     52.81% |     45.83% |
| General ensemble or earlier refined review                                               |          39.83% |     53.60% |     45.70% |
| Ensemble review or agreement between the ensemble and earlier refined decoder            |          46.31% |     45.68% |     45.99% |
| Ensemble review or two votes from the ensemble, refined decoder, and wider-context blend |          42.48% |     50.65% |     46.21% |
| Keep review cuts and filter other ensemble cuts by score and votes                       |      **47.35%** | **47.10%** | **47.22%** |

The filter keeps every review cut. For each remaining general proposal, add 0.05 to its saved score for each of two agreeing overlays, `sequence` from the refined report and `blend_sequence` from the wider-context report. Keep the proposal if the resulting score is at least 0.10 above the general ensemble threshold of its outer fold. This retains 2,747 matching and 3,055 nonmatching cuts. Its 1.40-point gain has a paired 999-resample QU interval of **+0.16 to +2.46 points** on this benchmark. The rule was explored after the initial evaluation, so a fresh evaluation is needed before treating the gain as confirmed on new data.

For a diagnostic of hard votes, edges were grouped by the six binary decisions from the two overlays in each of `cross-calibrated-segmentation.json`, `refined-segmentation.json`, and `context-segmentation.json`. Selecting the best whole vote patterns with access to the measured labels gives **46.73%**. This limit applies to fixed decisions based on those six votes alone. The filter also uses the saved continuous ensemble scores.

At the general ensemble's **52.81%** recall, **55% F1** would require **57.38%** precision. Keeping its 3,080 matching cuts would require reducing false positives from **4,530** to **2,288**. Starting from the review proposals, the added cuts would need **53.60%** precision to reach that target while recovering the same 1,586 additional matches.

## Stacked expert scores and decision tiers

Six boosted experts use color, number, physical, order, joint, and wider-context features. Each edge receives a 38-element vector with the six scores, adjacent scores, within-span percentile ranks, median scores, deviations from those medians, model disagreement, and span length. Two XGBoost meta-models use either this vector alone or the vector together with the original joint features. The blend averages the latter meta-model with the joint expert. The comparison also includes an equal-weight mean of the six experts. [Stacked predictions](https://scikit-learn.org/stable/modules/generated/sklearn.ensemble.StackingClassifier.html) · [XGBoost classifier API](https://xgboost.readthedocs.io/en/stable/python/python_api.html#xgboost.XGBClassifier)

The evaluation uses the same five outer QU folds and 36,674 labeled edges. For each outer test, the remaining four folds rotate through calibration. For each rotation, the meta-model learns on three folds from expert predictions produced by two other folds. The fourth fold provides calibration scores, and the outer test stays outside all expert and meta-model fits for that prediction. Thresholds come from pooled calibration predictions. The test averages the four stacks. The decision tiers use the calibration scores to select a high-precision route and then a score rule for admitting additional proposals. The resulting cut list preserves the high-confidence proposals.

| Method                                                  | Precision | Recall |   Exact F1 |
| ------------------------------------------------------- | --------: | -----: | ---------: |
| Previous cross-calibrated ensemble                      |    40.47% | 52.81% |     45.83% |
| Joint expert with the new cross-fitting plan            |    38.17% | 57.32% |     45.83% |
| Equal mean of six experts                               |    40.74% | 49.85% |     44.83% |
| XGBoost on the expert-score vector                      |    46.03% | 45.08% |     45.55% |
| XGBoost on the vector and original features             |    44.19% | 48.37% |     46.19% |
| Mean of joint expert and XGBoost with original features |    40.77% | 53.84% | **46.41%** |
| Same mean at its review threshold                       |    61.92% | 27.35% |     37.94% |
| Two-stage decision tiers                                |    41.42% | 49.76% |     45.21% |
| High-confidence stage alone                             |    60.80% | 27.47% |     37.84% |

The strongest F1 in this experiment gains **0.58 percentage points** over the previous cross-calibrated ensemble. The paired 999-resample QU interval is **−0.59 to +1.72 points**. The review threshold on the same mean recovers **1,595** catalog cuts, compared with **1,494** for the earlier review overlay. In the explicit two-stage method, the first stage agrees with the catalog on 1,602 of 2,635 proposals. The added proposals agree on 1,300 of 4,371, **29.74%** precision. On the retrospective curves, the highest recall at 60% precision is **31.46%** and the highest precision at or above 52.81% recall is **41.73%**. These endpoints occur on different methods.

The optional report `dataset/processed/stacked-segmentation.json` records fold metrics, calibration thresholds, tier counts, version numbers, and a retrospective precision–recall frontier. The frontier scans held-out scores for diagnostics. For an operating point, use the threshold selected from calibration. The benchmark compares with catalog boundaries and assesses the same corpus used for previous experiments.

## Fourteen specialists and learned weights

The library retains the six earlier experts and adds specialists for nearby subtotals, subsidiary branches, knot positions, repeated color patterns, and whole-record profiles. A nearest-neighbor model compares edge and record descriptors. Two XGBoost models use the combined observed features, with the second also using recorded provenance and museum. The category encoder is fitted only on training records in each rotation. This comparison can pick up local recording styles and cataloging practices. The held-out QU split tests new records from this corpus, with a separate archive needed to test transfer across collections.

Accepted knot clusters supply a positive start position for **24,871 cords**, including both sides of **20,146 of 36,674** evaluable edges. These locations are along the cord. Eleven recorded position-to-length ratios exceed one, a source inconsistency to keep visible when interpreting the measurements. The benchmark uses the recorded ratios as observations. Subtotal features require all values in a window, and unknown measurement features in the nearest-neighbor model retain a missing-data indicator. Catalog group IDs and spacing supply no input features.

The comparison evaluates the equal mean, a regularized mixture with nonnegative weights summing to one, and a second-stage XGBoost stack. The weight fit minimizes log loss on inner predictions. A final comparison chooses among single scores and two-score mixtures at 25%, 50%, and 75%, using only the pooled calibration predictions. The six-expert comparator is reproduced on the same folds. [Super Learner weights](https://pubmed.ncbi.nlm.nih.gov/17910531/) · [Model-library selection](https://www.cs.cornell.edu/~alexn/papers/shotgun.icml04.revised.rev2.pdf)

| Method                                               |  Precision |     Recall |   Exact F1 |
| ---------------------------------------------------- | ---------: | ---------: | ---------: |
| Reproduced six-expert comparator                     |     40.77% |     53.84% |     46.41% |
| Fourteen experts with equal weights                  |     42.37% |     52.86% |     47.04% |
| **Fourteen experts with learned weights**            | **47.16%** | **50.19%** | **48.63%** |
| Fourteen-expert XGBoost stack                        |     44.28% |     50.87% |     47.35% |
| XGBoost on the combined measured features            |     35.82% |     57.42% |     44.12% |
| XGBoost on measured features, provenance, and museum |     36.80% |     57.39% |     44.84% |
| Mixture selected by calibration F1                   |     42.21% |     53.50% |     47.19% |
| Learned weights with local score adjustment          |     40.82% |     56.40% |     47.36% |
| Learned weights at the review threshold              |     60.32% |     24.90% |     35.25% |

The learned weights cut **1,281 false proposals** and give up **213 matching proposals** compared with the six-expert baseline. Weighted F1 improves in four of the five folds. Its **2.22-point gain** has a paired 999-resample QU interval of **+0.44 to +3.80 points** on this corpus. Local score adjustment increases recall while degrading the weighted result on F1. The review threshold recovers one quarter of the annotated cuts at roughly 60% precision.

The highest mean weights across the 20 training rotations are **25.45%** for the nearest-neighbor expert, **17.95%** for XGBoost with archive context, **16.79%** for the wider-context expert, and **16.51%** for the joint expert. The neighbors use Euclidean distance on standardized descriptors and a distance-weighted vote among 65 training examples. The percentages summarize the fitted mixtures and vary by rotation.

The default overlay yields **161 pairs within the Huánuco ratio band across 89 records**. In **18** pairs, both proposed blocks contain exactly the same ordered cords as two catalog groups without integrity issues. The other **143** pairs use at least one different block. These counts are a cord-ID audit of `weighted.pair_windows` against each record's `groups`. The catalog's boundary labels support the segmentation score. The ratio distance measures one numerical resemblance, and historical genre remains unassigned. [Published sequence comparison](incahuasi-sequence-validation.md)

## Show and reproduce

Open **Open segmentation comparison → Compare proposed groups** for KH0565. Select the pair #5–8 and #9–12 to show totals of **29 and 20**. Then open an incomplete pair containing #17–20 to show the blank value at **cord #20**. The diagram defaults to **14 specialists · learned weights** when its report is available. Switch to **14 specialists · review** for the selective overlay. **Inspect unavailable catalog groups** opens KH0384 for a comparison where the source boundary labels are absent. The earlier **Compare ensemble cuts** example for KH0220 remains available with the four-model report.

The advanced experiment was verified with Python 3.14.3, scikit-learn 1.8.0, and NumPy 2.5.5. Keep this optional environment out of version control. From the repository root, after the base analysis:

```powershell
python -m venv dataset/processed/segmentation-env
.\dataset\processed\segmentation-env\Scripts\python.exe -m pip install -r analysis/segmentation-requirements.txt
.\dataset\processed\segmentation-env\Scripts\python.exe analysis/ensemble_segmentation.py
python visualization/build.py
```

Run `analysis/refine_segmentation.py` and `analysis/context_segmentation.py --cross-calibrate` in the same environment to reproduce the earlier overlays. Run `analysis/context_segmentation.py` without the flag for the exploratory wider-context comparison. The viewer reads the hash-paired reports and works offline. [Data contract](data-contract.md)

To reproduce the earlier stacked benchmark, run `python analysis/stack_segmentation.py` after generating the cross-calibrated report. The requirements select XGBoost 3.2.0, using the CPU package for Windows x64 and Linux x64. [CPU distribution](https://pypi.org/project/xgboost-cpu/3.2.0/) · [Full distribution](https://pypi.org/project/xgboost/3.2.0/)

The specialist step writes `dataset/processed/specialized-ensemble.json` with the two boundary overlays, rule evidence, metrics, learned weights for each rotation, and mixtures selected in calibration.
