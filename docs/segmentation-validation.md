# Automatic segmentation and repeated color series

Research run on 2026-11-28, Open Quipu revision `00f56d77fd021ead55177dd046c34340638c2609`. A cord sequence can be divided using several signals. Repeated solid-color bands and repeated multicolor sequences are both documented, with locally specific functions. [Hyland's Anchucaya study](https://doi.org/10.1177/1359183516662677) · [Clindaniel's analysis of khipu color](https://dash.harvard.edu/entities/publication/9d33330d-3b2b-4fec-a8f1-91c310ba2034)

## What improved

The target is whether a pair of neighboring cord positions is separated by a boundary in the catalog. A deterministic split assigns all slots of the same QU identifier together. Training uses 21,269 pairs, validation 7,426, and held-out testing 7,979 pairs in 133 records. The test has 1,184 annotated boundaries. Thresholds and the displayed model are chosen by validation F1. Related objects with different QU identifiers can still occur in separate partitions.

| Method                                         | Held-out precision | Held-out recall | Held-out F1 | Average precision |
| ---------------------------------------------- | -----------------: | --------------: | ----------: | ----------------: |
| Predict a boundary at every exact color change |             18.08% |          63.85% |      28.18% |            16.91% |
| Color expert                                   |             25.30% |          51.60% |      33.95% |            28.85% |
| Numeric expert                                 |             17.43% |          76.01% |      28.36% |            20.65% |
| Physical expert                                |             18.55% |          64.44% |      28.81% |            27.12% |
| Order and recurrence expert                    |             18.66% |          72.21% |      29.66% |            20.21% |
| Stacked experts                                |             28.04% |          46.37% |      34.95% |            35.70% |
| Joint model selected by validation             |         **30.74%** |          43.67% |  **36.08%** |            35.00% |

The joint model removes 2,260 proposals that disagree with the catalog compared with color changes alone, while recovering 239 fewer annotated boundaries. It has the best F1 on this split. The best individual view selected by validation is color. The joint model's observed advantage over that expert is 2.12 percentage points of F1. Resampling 132 whole QU units 999 times with paired draws gives a 95% interval of −1.77 to +5.87 points for that difference. The stack has the highest average precision and is useful for ranking where to inspect. The test measures generalization to held-out catalog annotations. The annotations are an imperfect proxy for original grouping and can reflect some of the same observed cues. Historical accuracy and universal superiority require additional evidence.

## Model and scope

- Four regularized logistic experts use separate feature views. The color view compares exact expressions and their immediate context. The numeric view measures changes in recorded magnitude and distinguishes numeric coverage from magnitude. The physical view uses subsidiary counts, a top-cord marker, and positive finite source lengths and attachment measurements where available. The order view uses positions and the recurrence of short color blocks.
- The stacking model trains on cross-fitted expert predictions from three internal QU folds. It combines expert scores and their pairwise products. The joint model fits all feature views together. All thresholds are selected on a separate validation partition, using seed 1749 for the outer assignment. Group IDs enter the labels only. Catalog spacing, which can carry grouping information, is excluded as an input.
- Tied positions and ordinal gaps interrupt the context. Unknown values remain unavailable when computing proposed block totals. The optional overlay lets a reader inspect catalog cuts, color-change cuts, or model cuts. The Huánuco proportion rule can be applied to complete neighboring proposed blocks. Its result remains a comparison of ratios.

## Recover a published repetition

Puruchuco provides an additional check independent of the catalog boundary labels. The published accounting study reports four-color seriation. An exact search over primitive multicolor periods of three to eight cords detects **13 cycles of four colors in UR063 / KH0300**, spanning pendants 59–110. It also detects **eight cycles of four in UR068 / KH0305**. The displayed start gives one phase of each repeated sequence. Among 399 within-record color shuffles that hold gaps and unknown colors fixed, none reaches the observed span in either record. The maximum is zero in UR063 and nine pendants in UR068. This experiment supports the existence of repeated structure. A particular alignment phase and the original subject require separate evidence. [Published Puruchuco description](https://repositoriodigital.bnp.gob.pe/bnp/recursos/2/html/el-imperio-inka/302/)

## Reproduce and show

```sh
python analysis/segmentation.py
python -m unittest discover -s analysis
python visualization/build.py
```

Run after the primary corpus build. In the offline viewer, open **Automatic segmentation and repeated blocks**, choose **Open held-out example**, and switch **Boundary overlay** between **Color changes** and **Selected model**. Click a proposed block to inspect its individual cords and actual numeric coverage. Open the UR063 entry to show the repeated blocks. [Data contract](data-contract.md)

The demo opens KH0467, selected for its short diagram and inspectable ratio. Color changes propose ten cuts and the model proposes eight. Each agrees with four catalog boundaries. The proposed groups #26–28 and #29–31 sum to 56 and 47, for a first share of 54.37%. Their separation after #28 is a model suggestion inside a catalog group. This illustrates a candidate to review from the new segmentation.
