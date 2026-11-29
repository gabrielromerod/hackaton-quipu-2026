# Validate numeric matches with published Incahuasi pairs

November 28, 2026. Corpus revision `00f56d77fd021ead55177dd046c34340638c2609`.

Can the search recover archaeological correspondences documented independently of the Huánuco ratio? The test uses three published positive pairs and searches in both directions. Urton and Chu document UR255–UR267A and UR256–UR267B. Urton publishes a close correspondence between UR266 and UR275. These are published positive controls from one archive and do not provide labeled negatives or proof of historical function. [Excavation inventory](https://static.cambridge.org/content/id/urn:cambridge.org:id:article:S1045663500008786/resource/name/S1045663500008786sup001.pdf) · [Urton, Yungas 2(6), Table 3](https://cdn-cms.f-static.com/uploads/410535/normal_5c089c5c8c5f3.pdf#page=51)

## Results

| Published pair | KH records    | Color Jaccard ranks within archive | Numeric Jaccard ranks across corpus | Longest ordered sequence vs. permutation mean | After excluding 10, 15 and 47 |
| -------------- | ------------- | ---------------------------------: | ----------------------------------: | --------------------------------------------: | ----------------------------: |
| UR255–UR267A   | KH0491–KH0503 |                             13, 17 |                                1, 1 |                                  46 vs. 26.98 |                   28 vs. 8.93 |
| UR256–UR267B   | KH0492–KH0504 |                              8, 17 |                                1, 1 |                                  43 vs. 26.79 |                   23 vs. 8.97 |
| UR266–UR275    | KH0502–KH0514 |                              5, 18 |                                1, 1 |                                  44 vs. 25.69 |                   25 vs. 7.57 |

All three numeric subsequence results and their fixed-value sensitivity checks exceed every one of the 999 randomized assignments (upper-tail Monte Carlo p = 0.001 each). The transparent alignment explains the result: UR266 #21, #25, #26 and #28 record **3,317, 114, 370 and 2,089**. UR275 #1, #3, #5 and #7 register the same sequence, with intervening cords allowed.

All three numeric methods, including adjacent-pair Jaccard and weighted alignment, returned each counterpart first in both directions within the 29 Incahuasi records. Exact adjacent-pair Jaccard produced weak order controls in two cases (p = 0.863 and 0.649). The third case gave p = 0.028. Allowing intervening cords recovered order-preserving evidence missed by the stricter adjacent-pair comparison. Use the value bag for shortlisting and show the alignment as evidence.

A stricter second control shuffled whole recorded groups in the second record, leaving the sequence inside each group intact (seed 1550). Across 999 draws, the mean alignment lengths were **27.50, 27.22 and 26.53**, with maxima of 34, 32 and 31. The observed values of 46, 43 and 44 exceed each respective maximum. This shows the evidence also depends on the order of groups, over and above the order inside them, under this baseline.

## Method and limits

- Numeric and color Jaccard compare frequency multisets weighted by IDF, using `1 + ln((N + 1)/(df + 1))`. Similarity is the weighted intersection divided by the weighted union. Its complementary distance is `1 − Jaccard`. Global rankings searched all 565 archaeological records with at least one recorded level-one value, excluding the query itself. IDF was fitted within the search set for each benchmark.
- Alignment uses exact, order-preserving matches with gaps. Weighted alignment gives uncommon numbers greater weight and exports both ordinals for each matched pair. The control compares unweighted longest common subsequence lengths. It shuffles observed values of the second sequence with seed 1549 and preserves its multiset and missing positions. Unknown values never contribute a match. Exact adjacent-pair tokens also stop at missing values and ordinal gaps.
- These results test recoverability of published relationships against two order baselines. The group shuffle retains within-group structure. Exchangeability of whole groups still ignores larger sections. The three related cases do not estimate general accuracy, identify content or validate a Huánuco assignment. New candidates still need independent archaeological review.

Run `python analysis/archive_retrieval.py` after generating `dataset/processed/visual-search.json`. The output `dataset/processed/archive-retrieval.json` includes rankings, matched cord orders, control distributions and sensitivity summaries.
