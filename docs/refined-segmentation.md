# Refined cord segmentation

Research run on 2026-11-28 on the pinned Open Quipu snapshot. The earlier [linear segmentation study](segmentation-validation.md) is still reproducible. This follow-up compares methods under one shared protocol using five outer folds. It evaluates 36,674 adjacent pendant pairs with known catalog labels across 583 records, including 5,832 annotated boundaries. All slots of a QU stay together. Each test fold is scored by a model fitted on three other folds and calibrated on the remaining fold. The earlier single-split F1 is a separate measurement.

| Method | Precision | Recall | F1 |
| --- | ---: | ---: | ---: |
| Predict a cut at every known color change | 21.74% | 66.34% | 32.75% |
| Logistic regression with the original features | 28.37% | 61.45% | 38.82% |
| Boosted trees with the original features | 37.13% | 45.70% | 40.97% |
| Boosted trees with added cord and sequence features | 37.89% | 47.82% | 42.28% |
| Trees with a validation-selected sequence decoder | 37.71% | 48.20% | **42.32%** |
| Fewer proposals for review | **51.61%** | 30.56% | 38.38% |

The refined segmentation reaches a higher F1 than the logistic comparator in four of the five folds. Relative to the logistic comparator, it reduces cuts that disagree with the catalog from 9,051 to 4,643 and recovers fewer annotated cuts, 2,811 versus 3,584. It is a better balance under F1, with an explicit recall tradeoff. The review mode selects cutoffs on validation with a target precision of 60% and requires at least 15 true positives. In outer testing it returns 1,782 matching cuts among 3,453 proposals. The realized precision is 51.61%.

## What changed

1. A histogram gradient-boosted tree model learns nonlinear interactions. The first tree fit uses the original color, numerical, physical and order features. The extended fit adds cord attachment type, twist, material, termination, thickness and twist angle where available, plus recorded counts, shapes and directions of accepted knots. Text attributes are compared as codes. A group of periodic features measures the record's own color-change behavior at different phases. Independent contributions of individual added features would require additional ablations. [Classifier documentation](https://scikit-learn.org/stable/modules/generated/sklearn.ensemble.HistGradientBoostingClassifier.html)
2. The physical feature join uses the raw namespace, cord ID, QU and record slot. It preserves conflicts as unavailable. The knot join checks the accepted knot ID, QU and cord ID. Group annotations supply the benchmark labels and the training duration prior. Catalog spacing and group identifiers are excluded from the edge-model inputs. Gaps and tied orders split the modeled spans.
3. The decoder searches the sequence for the cuts with the highest joint score under a training-derived block-length prior. It considers contiguous spans and allows long blocks with a saturated tail cost. The length penalty is chosen on validation and was active in two folds. Its change in aggregate F1 was only 0.03 percentage points relative to the extended tree model.

The model is calibrated against catalog group labels and can learn practices reflected in those annotations. Out-of-fold testing supports comparison between methods on these records. An archaeological interpretation of a cut still needs evidence about the object or its context.

## Cross-calibration and how much segmentation is needed

The [event rules](reference/event-rules.md) set research questions for the visual search without a required F1. Existing groups supply the exact catalog overlay. The audit found labels on **36,674 of 36,797** eligible adjacent pairs. Of the 585 records with eligible adjacent pairs, 579 have labels for every eligible pair. **KH0384 accounts for 95 of the 123** unevaluable pairs. Ties and order gaps fall outside those denominators. Directly sampled attachment coordinates cover zero eligible pairs, so observed pendant spacing remains a candidate feature for new photographic or physical measurements.

| Method, same outer QU folds | Precision | Recall | Exact F1 |
| --- | ---: | ---: | ---: |
| Refined segmentation from the earlier experiment | 37.71% | 48.20% | 42.32% |
| Boosted trees with wider cord context | 38.31% | 44.50% | 41.17% |
| Extra Trees with wider cord context | 36.74% | 51.71% | 42.96% |
| Validation-selected blend of the wider-context models | 37.36% | 46.76% | 41.53% |
| Mean of four cross-calibrated boosted trees | 39.40% | 54.22% | 45.64% |
| Cross-calibrated ensemble with local score adjustment | **40.47%** | **52.81%** | **45.83%** |
| Ensemble review cuts, threshold with a 60% validation precision target | **62.02%** | 25.62% | 36.26% |

For each outer test fold, four models rotate the calibration fold among the four remaining folds. Each model learns from three folds. The ensemble averages their scores on the outer test fold. The threshold and local score adjustment are selected using only the pooled inner predictions, where each record is scored by a model trained without it. The local adjustment emphasizes high cut scores relative to neighboring scores within a contiguous span. This adds **269** true cuts and removes **113** false cuts compared with the refined result. A paired 999-resample QU bootstrap gives **+2.01 to +5.21 percentage points** for the F1 difference. This estimates variability on the benchmark; the experiment uses the same corpus and these folds have been used in several studies. Validation on a separate archive or a newly annotated set would test transfer.

The wider context uses shared color components, neighboring color distributions, repeated sequences of 2–12 positions, and local contrasts in cord length, value, and subsidiary counts. The test retains catalog spacing and IDs outside the inputs. The best result comes from more stable training and calibration using the existing features. The exploratory wider-context run is available for reproduction and comparison.

Use the ensemble for showing competing cuts and the review overlay for a shorter queue. The review overlay agrees with **1,494 of its 2,409** proposals. The score measures agreement with existing annotations. A proposed group in KH0384 needs a separate source check before it can support a historical interpretation.

## Combining review cuts and general cuts

The ensemble thresholds were checked on the same 36,674 labeled edges. All **2,409** review proposals already occur among the **7,610** general ensemble proposals, so their union has the same **45.83%** F1. The additional general proposals contain **1,586** matching cuts and **3,615** false positives, giving **30.49%** precision in that part of the list.

| Exploratory rule | Exact precision | Recall | F1 |
| --- | ---: | ---: | ---: |
| General ensemble or ensemble review | 40.47% | 52.81% | 45.83% |
| General ensemble or earlier refined review | 39.83% | 53.60% | 45.70% |
| Ensemble review or agreement between the ensemble and earlier refined decoder | 46.31% | 45.68% | 45.99% |
| Ensemble review or two votes from the ensemble, refined decoder, and wider-context blend | 42.48% | 50.65% | 46.21% |
| Keep review cuts and filter other ensemble cuts by score and votes | **47.35%** | **47.10%** | **47.22%** |

The filter keeps every review cut. For each remaining general proposal, add 0.05 to its saved score for each of two agreeing overlays, `sequence` from the refined report and `blend_sequence` from the wider-context report. Keep the proposal if the resulting score is at least 0.10 above the general ensemble threshold of its outer fold. This retains 2,747 matching and 3,055 nonmatching cuts. Its 1.40-point gain has a paired 999-resample QU interval of **+0.16 to +2.46 points** on this benchmark. The rule was explored after the initial evaluation, so a fresh evaluation is needed before treating the gain as confirmed on new data.

For a diagnostic of hard votes, edges were grouped by the six binary decisions from the two overlays in each of `cross-calibrated-segmentation.json`, `refined-segmentation.json`, and `context-segmentation.json`. Selecting the best whole vote patterns with access to the measured labels gives **46.73%**. This limit applies to fixed decisions based on those six votes alone. The filter also uses the saved continuous ensemble scores.

At the general ensemble's **52.81%** recall, **55% F1** would require **57.38%** precision. Keeping its 3,080 matching cuts would require reducing false positives from **4,530** to **2,288**. Starting from the review proposals, the added cuts would need **53.60%** precision to reach that target while recovering the same 1,586 additional matches.

## Stacked expert scores and decision tiers

Six boosted experts use color, number, physical, order, joint, and wider-context features. Each edge receives a 38-element vector with the six scores, adjacent scores, within-span percentile ranks, median scores, deviations from those medians, model disagreement, and span length. Two XGBoost meta-models use either this vector alone or the vector together with the original joint features. The blend averages the latter meta-model with the joint expert. The comparison also includes an equal-weight mean of the six experts. [Stacked predictions](https://scikit-learn.org/stable/modules/generated/sklearn.ensemble.StackingClassifier.html) · [XGBoost classifier API](https://xgboost.readthedocs.io/en/stable/python/python_api.html#xgboost.XGBClassifier)

The evaluation uses the same five outer QU folds and 36,674 labeled edges. For each outer test, the remaining four folds rotate through calibration. For each rotation, the meta-model learns on three folds from expert predictions produced by two other folds. The fourth fold provides calibration scores, and the outer test stays outside all expert and meta-model fits for that prediction. Thresholds come from pooled calibration predictions. The test averages the four stacks. The decision tiers use the calibration scores to select a high-precision route and then a score rule for admitting additional proposals. The resulting cut list preserves the high-confidence proposals.

| Method | Precision | Recall | Exact F1 |
| --- | ---: | ---: | ---: |
| Previous cross-calibrated ensemble | 40.47% | 52.81% | 45.83% |
| Joint expert with the new cross-fitting plan | 38.17% | 57.32% | 45.83% |
| Equal mean of six experts | 40.74% | 49.85% | 44.83% |
| XGBoost on the expert-score vector | 46.03% | 45.08% | 45.55% |
| XGBoost on the vector and original features | 44.19% | 48.37% | 46.19% |
| Mean of joint expert and XGBoost with original features | 40.77% | 53.84% | **46.41%** |
| Same mean at its review threshold | 61.92% | 27.35% | 37.94% |
| Two-stage decision tiers | 41.42% | 49.76% | 45.21% |
| High-confidence stage alone | 60.80% | 27.47% | 37.84% |

The strongest F1 in this experiment gains **0.58 percentage points** over the previous cross-calibrated ensemble. The paired 999-resample QU interval is **−0.59 to +1.72 points**. The review threshold on the same mean recovers **1,595** catalog cuts, compared with **1,494** for the earlier review overlay. In the explicit two-stage method, the first stage agrees with the catalog on 1,602 of 2,635 proposals. The added proposals agree on 1,300 of 4,371, **29.74%** precision. On the retrospective curves, the highest recall at 60% precision is **31.46%** and the highest precision at or above 52.81% recall is **41.73%**. These endpoints occur on different methods.

The optional report `dataset/processed/stacked-segmentation.json` records fold metrics, calibration thresholds, tier counts, version numbers, and a retrospective precision–recall frontier. The frontier scans held-out scores for diagnostics. For an operating point, use the threshold selected from calibration. The benchmark compares with catalog boundaries and assesses the same corpus used for previous experiments.

## Show and reproduce

Use **Open segmentation comparison → Compare ensemble cuts** to open KH0220. The ensemble finds nine catalog cuts among 15 suggestions. Its review overlay shows three suggestions, all agreeing with the catalog. The earlier refined overlay proposes four cuts, of which two agree. The panel also provides the pooled metrics for all held-out records.

The advanced experiment was verified with Python 3.14.3, scikit-learn 1.8.0, and NumPy 2.5.5. Keep this optional environment out of version control. From the repository root, after the base analysis:

```powershell
python -m venv dataset/processed/segmentation-env
.\dataset\processed\segmentation-env\Scripts\python.exe -m pip install -r analysis/segmentation-requirements.txt
.\dataset\processed\segmentation-env\Scripts\python.exe analysis/refine_segmentation.py
.\dataset\processed\segmentation-env\Scripts\python.exe analysis/context_segmentation.py --cross-calibrate
python visualization/build.py
```

Omit `--cross-calibrate` to run the exploratory wider-context comparison. The viewer reads the optional hash-paired `refined-segmentation.json` and `cross-calibrated-segmentation.json` and works offline. [Data contract](data-contract.md)

To reproduce the stacked benchmark with the same Python environment on Windows x64, install `xgboost-cpu==3.2.0` and run `python analysis/stack_segmentation.py` after generating the cross-calibrated report. The CPU package uses the `xgboost` module. Other platforms can use the corresponding XGBoost 3.2.0 wheel. [CPU distribution](https://pypi.org/project/xgboost-cpu/3.2.0/) · [Full distribution](https://pypi.org/project/xgboost/3.2.0/)
