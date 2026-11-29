# Visual search for Huánuco-compatible groups

November 28, 2026. Level 1 visual search on Open Quipu revision `00f56d77fd021ead55177dd046c34340638c2609`, based on OKR 2.1.0.

The pair rule highlighted **344 windows in 130 archaeological records**. A permutation control suggests that the recorded order favors these proportions, while a generic 50% band shows an equally strong or stronger excess. The specific historical model therefore has limited discrimination from generic numerical balance in this corpus. **No archaeological window matched the full template.** Only four windows in two records had all six sums available. Adjacent cords also repeat exact color expressions substantially more within a recorded group than across its boundary, providing a separate way to explain the structure visually.

The [follow-up audit](pair-rule-audit.md) tests why individual groups match. It details a duplicated-value structure in Pachacamac and quantifies possible subtotal double-counting in the Incahuasi storage archive.

## Demonstration

1. Open `dataset/processed/visual-search.html`. The initial record is **QU0448 / KH0463 (UR226, Pachacamac)**. The data have 36 pendants, 47 cords at all levels, 13 group runs, and four missing pendant values. There are two highlighted pair matches and six incomplete windows. The demo ordering favors readable records with both complete matches and visible incompleteness, followed by color contrast and closeness to a target.
2. Select **G5 · G6**. G5 contains #12 (10, `W`) and #13 (60, `AB`). G6 contains #14 (4, `W`) and #15 (57, `MB`). The totals 70 and 61 give 53.44% to the first group, 0.10 percentage points from the state-shaped target of 53.33%. The expression changes from `AB` to `W` at the boundary. G5's recorded spacing after the group is 0.5 cm. This pair illustrates proportional compatibility at a different scale.
3. Select **G1 · G2 – Incomplete values**, then G1. Its observed subtotal is 552 from two of the three values. Select **cord #1** to see `no_knots` and Ascher `AB`. The complete group total remains unavailable. Other missing pendant values are #20, #29, and #30.
4. Open **Huánuco reference**. The full pattern selects groups `G1, G2, G3, G4, G6, G7`. It gives `(800 + 700) + 500 = 2,000` and `(800 + 580) + 500 = 1,880`; G5 (orders #22–#24, total 148) is visible but outside the template. Subsidiaries 3.1 and 4.1 can be opened from their parents. The proposal `2,000 / 2,000` remains a separate comparison target.
5. To show a full-template counterexample, search **QU0260** and switch to the full rule. Its closest complete window gives 65 / 69, almost balanced, while its worst group-share deviation is about 9.9 percentage points. The full recorded-profile rule allows 3.5. To demonstrate physical hierarchy, search **KH0002**, open cord #2, and select one of its subsidiaries.
6. To demonstrate a missing color, search **QU0427 / KH0442** and inspect cord #30. The record has one pair match and four missing numeric values. The filter for missing or partial color finds other such records.

| Additional pair example | Orders              | Group values | First group share | Missing pendant values in the record |
| ----------------------- | ------------------- | -----------: | ----------------: | -----------------------------------: |
| QU0296 / KH0309         | #7–#12 and #13–#18  |      58 + 51 |            53.21% |                                    2 |
| QU0226 / KH0232         | #5–#10 and #11–#15  |      46 + 40 |            53.49% |                                    1 |
| QU0055 / KH0056         | #8–#13 and #14–#16  |      41 + 30 |            57.75% |                                    5 |
| QU0507 / KH0522         | #10–#13 and #14–#17 |      30 + 26 |            53.57% |                                    1 |

## Source and missingness audit

- Verified the 46 files in the SHA-256 manifest and integrity-checked all three SQLite editions. All Medium `cord` and `quipu` rows match Large, and all Small rows match Medium's level-one projection. Large includes the namespaces, color dictionary, original measurements, knot and color curation, and KH registry. [Pinned Open Quipu snapshot](https://github.com/open-quipu/quipus/tree/00f56d77fd021ead55177dd046c34340638c2609), [OKR 2.1.0](https://doi.org/10.5281/zenodo.18025748).
- The catalog contains 600 QU entries, 605 QU/KH record slots, 588 with at least one cord and 587 with level-one cords. Five QU entries have two KH slots. The Medium and Large curated tables have 52,706 total cords, including 37,526 level-one cords, 14,919 positive-level subsidiaries and 261 negative-level rows. Fifteen positive-level subsidiaries have unresolved parents within their record.
- Level-one numeric coverage is **24,802 of 37,526 (66.09%)**. Missing reasons are `no_knots` (12,628), `invalid_contribution` (95) and `omitted_knots` (1). There are zero explicitly recorded numeric zeros. Color coverage is 36,385 complete (96.96%), 36 partial and 1,105 absent. A complete numeric sum requires every group member to have a value. An observed subtotal remains visible when possible.
- There are 6,560 contiguous runs, including five ungrouped stretches with 103 cords. Of these runs 6,540 have valid group and order for the methods used here, and 2,598 runs have all values available before filtering positional issues. The 20 excluded runs may have overlapping issues. Repeated ordinals, internal gaps, nonpositive groups and fragmented group IDs remain visible. A separate between-group gap also blocks a window. `group_spacing_cm` is read once per group and appears in details. Ordinal position controls the drawing.
- The Large join resolves all 52,706 curated rows to the original cord table using the namespace, numeric record ID, QU and source cord ID. The original length field has 2,071 recorded zeros and attachment position has 40,072. The diagram uses schematic lengths and gaps. Raw level-one measurements remain inspectable, with the source zeros preserved.

## Rules and controls

For the main rule, use two consecutive valid groups containing at least two pendants each. Require both sums and a combined total of at least 20. The first group's fraction must be within **±4 percentage points** of `800/1500` (53.33%) or `800/1380` (57.97%). Color and spacing are evidence fields independent of the numeric gate. This produces a union interval of about 49.33%–61.97%. The minimum filters trivially small integer sums, and 2 and 6 percentage points provide sensitivity checks.

The full rule scans contiguous runs shaped `A B C D [optional intervening run] E F`, where A–D have at least two cords and E–F have one each. It pairs `A+B+E` and `C+D+F`. Divide the six sums by their total. Each group share must be within 3.5 percentage points of its counterpart and the state-shaped combined share within 4 percentage points. Targets are `(800,700,800,580,500,500)` for the recorded reconstruction and `(800,700,800,700,500,500)` for the hypothesis. All six totals must be available and positive. The structural restrictions are operational choices derived from the reference. [Organizer model](https://hackatonquipu.com/bases#ficha-huanuco), [group spacing CSV](https://hackatonquipu.com/recursos/huanuco/model_group_spacing.csv).

| Gate                                   |                    Pairs |        Full template |
| -------------------------------------- | -----------------------: | -------------------: |
| Positional windows                     | 3,756 across 458 records | 51 across 23 records |
| Windows with all candidate values      | 1,040 across 252 records |   4 across 2 records |
| Evaluable after the minimum total gate |   972 across 241 records |   4 across 2 records |
| Observed matches                       |   344 across 130 records |                    0 |

The numeric null permutes known values within each KH record and keeps group boundaries, original positions, the numeric multiset and missing positions fixed. It reruns the same rules on 999 assignments at seed 1549. Counts are compared at window level and record level. Windows overlap, and records with more windows contribute more to the window count. The reported upper-tail probability is `(1 + simulations at least the observed count) / 1000`. The observed data and the simulation are conditional on the curated record. [Phipson and Smyth, sampled permutation probabilities](https://doi.org/10.2202/1544-6115.1585).

| Band                            | Observed windows | Null mean windows | Upper-tail p, windows | Observed records | Null mean records | Upper-tail p, records |
| ------------------------------- | ---------------: | ----------------: | --------------------: | ---------------: | ----------------: | --------------------: |
| Main pair ±4 pp                 |              344 |            226.74 |                 0.001 |              130 |            114.53 |                 0.010 |
| Sensitivity ±2 pp               |              183 |            137.34 |                 0.001 |              101 |             84.82 |                 0.010 |
| Sensitivity ±6 pp               |              413 |            292.62 |                 0.001 |              144 |            132.32 |                 0.026 |
| Generic balance centered at 50% |              396 |            242.12 |                 0.001 |              132 |            115.98 |                 0.007 |
| Asymmetric band centered at 70% |              110 |            131.22 |                 0.984 |               80 |             89.28 |                 0.941 |

The two exploratory placebo bands have the same width as the main ±4 pp union. The stronger generic 50% result limits the specificity of the Huánuco pair signal. The main null's central 95% counts were 203–251 windows and 103–126 records. The full template's null had one match across all 999 repeats. QU0260 and QU0270 supplied all four complete structural windows. Results are exploratory, with no familywise adjustment across the sensitivity bands or data-splitting estimate. The full rule has low coverage. The published group annotations may already reflect observable color or structural changes, and the corpus is a curated collection.

A second numeric null holds each cord's color expression or uncertain color status fixed. It shuffles known values only among cords of the same complete expression or the same uncertain status within each record. Over 999 runs at seed 1551, the main rule had a null mean of 239.16 windows (upper-tail p 0.001) and 114.08 records (p 0.010). The 50% band still shows a greater excess, with a null mean of 264.42 windows versus 396 observed. This comparison accounts for the numeric distributions associated with the available color codes while preserving the positions of missing values.

## Relationships between fields

- Exact Ascher expressions repeat at **53.64%** of 30,041 adjacent pairs inside valid recorded groups, and **25.97%** of 5,226 pairs across group boundaries. With known color expressions shuffled within each record, keeping uncertain color positions fixed, the observed difference of **27.68 pp** compares with a null mean of **−2.86 pp** (999 runs, seed 1550, upper-tail p 0.001). The difference describes how color aligns with existing group annotations and motivates their visualization.
- Within groups and among adjacent cords with both numeric values known, equal numeric values appeared at 15.93% of equal-color edges (1,483 of 9,311) and 11.54% of different-color edges (924 of 8,006). These are descriptive rates with shared cords and no stratified test of this cross-variable association.
- Spearman rho between record size and numeric coverage was **−0.276** (`n=587`). Numeric and complete-color coverage across valid groups had rho **0.300** (`n=6,540`). Group size had weak rank relationships with recorded spacing after a non-final group (**0.061**, `n=5,959`) and color purity (**−0.034**, `n=5,115`). Coverage is useful evidence in its own right. These descriptive correlations may depend on record composition and transcription conventions.

## Similarity experiments

We indexed individual archaeological records and 6,540 valid group runs. The source-fitted IDF excludes the modern query record. TF uses `1 + ln(count)` and IDF uses `1 + ln((1+N)/(1+df))`; vectors are L2-normalized for cosine. The comparisons use complete raw Ascher expressions, their bigrams and trigrams across consecutive unambiguous ordinals, and mixed features. Mixed features add size bins, value magnitude bins, within-group changes, presence of a recorded filial cord and `T` classification. Missing color and value markers contribute no matching tokens. The report gives top neighbors and the terms adding the largest amounts to their cosine scores. [Manning, Raghavan and Schütze, TF-IDF](https://nlp.stanford.edu/IR-book/html/htmledition/tf-idf-weighting-1.html).

| Query representation                         | Top Huánuco neighbor | Score | Shared top 10 with ordered colors |
| -------------------------------------------- | -------------------- | ----: | --------------------------------: |
| Color set, Jaccard                           | QU0245 / KH0252      | 0.571 |                                 0 |
| Color unigrams, TF-IDF                       | QU0048 / KH0049      | 0.737 |                                 6 |
| Color unigrams, bigrams and trigrams, TF-IDF | QU0550 / KH0565      | 0.551 |                                10 |
| Mixed TF-IDF                                 | QU0550 / KH0565      | 0.569 |                                 9 |

The bag-of-colors and ordered query give different leaders. QU0550's largest shared features include `W→W→AB`, `AB→W→W`, and `AB→AB`. QU0245 leads Jaccard and has zero hits for the group-pair rule. Ordered retrieval returned the same top 10 as exhaustive cosine and took about 0.46 ms per query versus 1.74 ms on this run over 15 repetitions. The timings are specific to this run. The in-memory index suffices for 587 records and roughly 32,000 mixed postings. SPIMI is the disk-block construction option for larger collections. It writes each sorted block dictionary with postings and merges blocks, preserving the retrieval scoring model. These results have no independently labeled relevance set. [Manning, Raghavan and Schütze, SPIMI](https://nlp.stanford.edu/IR-book/html/htmledition/single-pass-in-memory-indexing-1.html).

## PDF source review

Reviewed the three ZIP documents and the two tracked guides. All 111 pages were processed, with Spanish OCR for the 18 scanned Murra pages and visual review for the relevant diagrams. The PDF sources provide historical and archaeological context. The scoring data come from the event reference and the pinned SQLite files.

| Source                                                                                                                           | Relevant evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| -------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| L. Leland Locke, _The Ancient Quipu, a Peruvian Knot Record_ (1912), pp. 325–332. ZIP file `Locke-AncientQuipuPeruvian-1912.pdf` | Documents main and subsidiary cords, the decimal organization of knot positions in examples, and limitations of inferring color meaning. The table and illustrations motivate displaying values, order, and color separately. [Original article](https://www.jstor.org/stable/659935).                                                                                                                                                                                                                            |
| _Yungas_ 2(6), 2018, ZIP file `normal_5c089c5c8c5f3.pdf`                                                                         | The issue covers Cañete archaeology and Incahuasi. Urton's report on printed pp. 45–52 describes 34 excavated quipus, linked records, internal sums, and recurrent values such as 208 and 47. Landa Cragg's conservation report documents field recovery and handling. The material is independent of the Huánuco reconstruction and offers alternative contexts for repeated arithmetic. [Related excavation publication by Urton and Chu](https://doi.org/10.7183/1045-6635.26.4.512).                          |
| John V. Murra, _La mit'a al Tawantinsuyu_ (1983), pp. 77–94. ZIP file `La_mit_a_al_Tawaitinsuyu.pdf`                             | Printed pp. 79–82 discuss the 1549 Chupaychu testimony, four nominal waranqas split by the Huallaga, and the uncertainty of order and completeness in the colonial transcription. Murra distinguishes heterogeneous obligations and gives special weight to sequence, grouping and proportions. His account gives #23 as 80, while the event's modern reference gives #23 as 40 and excludes it from the comparison sums. [Original article](https://chungara.cl/Vols/1983/Vol10/La_mit%27a_al_Tawaitinsuyu.pdf). |
| Alejo Rojas, _Quipu Huánuco_, 8 slides                                                                                           | Slide 5 records a discrepancy between displayed 700 and category sums totaling 580. Slides 6–7 show the graphical arrangement and proposed 4,000 total. The modern fiche is a positive implementation check. [Local presentation](../dataset/sources/guides/huanuco-quipu.pdf).                                                                                                                                                                                                                                   |
| Open Quipu, _Cómo reconstruir un quipu_, 2 pages                                                                                 | KH0002 demonstrates local subsidiary order, upward `T` cords, and reading repeated spacing once per group. [Local reconstruction guide](../dataset/sources/guides/reconstructing-a-quipu.pdf).                                                                                                                                                                                                                                                                                                                    |

## Reproduction

### Follow-up run on incomplete pairs and color retrieval

The pair rule now checks a conservative share interval when exactly one group has a complete sum and at least one value is observed. Missing values are assumed nonnegative for this bound. Both incomplete groups leave the comparison pending. A bound outside the entire target band produces a separate ruling with the observed subtotals and a visible missing value. Of 2,716 incomplete positional windows, this rules out 221 and leaves 2,495 pending. The 344 observed matches across 130 records retain their original classification. In KH0009, the groups at orders #78–81 and #82–85 give an observed first subtotal of 582 and a complete second total of 36. The first share is at least 94.17%, above the 61.97% upper edge.

For an operational retrieval benchmark, a record counts as positive if it contains at least one observed pair match. A record enters the benchmark when it contains at least one numerically evaluable pair. This yields 241 records, including 130 positives. Unigram TF-IDF puts 11 positives in its first 20, with average precision 0.555. Adding ordered color bigrams and trigrams puts 14 in its first 20, with average precision 0.581. Random selection has expected precision 0.539. The same 219 evaluable records have positive query overlap under each representation. The remaining scores are zero and ties are ordered by record key. These measurements use the numeric rule as a reference label and quantify retrieval utility for that task. The corpus lacks independent labels for historical Huánuco compatibility.

### Commands

```sh
python analysis/run.py --permutations 999 --seed 1549
python analysis/audit_pair_matches.py
python -m unittest discover -s analysis -v
python visualization/build.py
```

Read `dataset/processed/findings.json` for exact counts, score details, simulated ranges and all four evaluable full-template windows. The [data contract](data-contract.md) describes the per-group and per-cord export. The local HTML embeds the event corpus.
