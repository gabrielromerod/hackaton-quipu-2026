# Level 1 visual search handoff

The research priority is to support the editors of _Textos Andinos III_ with checkable comparisons of written lists, place names, ways of grouping entries, and discrepancies between accounts. Start with the [editorial dossier](textos-andinos-iii-editorial.md) for archival leads and a demonstrated arithmetic discrepancy in a 1542 transcription. The visual search remains the Level 1 interface. Someone can open a quipu, inspect its cords in recorded order, and see the observations and gaps behind a comparison. Use the [documentary crosswalk](documentary-crosswalk.md) to connect those comparisons with written and material evidence where available.

## The three findings to keep

1. **Huánuco gives us the comparison rule.** In **KH0463**, two neighboring groups sum to **70 and 61**. The first accounts for **53.44%** of their combined total, close to the Huánuco reference of **53.33%**. The same rule found 344 matches in 130 records. Simple balance also produces many matches, and the full Huánuco template matched none of the four windows with all required values. Use the wording “compatible with the Huánuco pair rule.” Keep a blank cord value visible as unavailable, as on cord #1 in KH0463. [Organizers' reference](https://hackatonquipu.com/bases#ficha-huanuco)
2. **Santa shows what color is useful for.** In **KH0327**, each change of color can mark the start of another six-cord series. The first two series are `4, 3, 2, 47, 5, 12` and `4, 2, 5, 52, 12, 8`. Both peak at the fourth cord even though their colors differ. Across six Santa quipus, this happens in **61 of 69** series with complete values and a single largest value, versus **37 of 115** elsewhere. Reordering positions by quipu rarely reproduced the concentration. Color helps find the rows. The meaning of the fourth position remains open. [Published Santa and Corongo comparison](https://doi.org/10.1215/00141801-4260638)
3. **Incahuasi checks that the search can find a documented relationship.** Three published quipu pairs appeared first in both search directions when ranked by similarity of their recorded numbers. **KH0502 and KH0514** share the sequence **3,317, 114, 370, 2,089**, in order, with intervening cords allowed. That is a concrete example for a side-by-side comparison. The test covers three pairs from one archive. [Published excavation and quipu study](https://doi.org/10.7183/1045-6635.26.4.512) · [Urton's comparison of this pair, Table 3](https://cdn-cms.f-static.com/uploads/410535/normal_5c089c5c8c5f3.pdf#page=51)

## What to do next

- **Visualization.** Use the guided Huánuco and Santa examples, and use the Incahuasi panel to highlight matched cords on either object. Open KH0463 from search to demonstrate the pair rule and its missing value. The ranking panel shows a simulation benchmark and provisional candidates with separate evidence by signal.
- **Editorial review.** Begin with Carumas, Tapacarí, and Chucuyto. Compare the transcribed or reported values with their source locators and preserve both readings where witnesses differ. Then compare names and order using the [editorial dossier](textos-andinos-iii-editorial.md). For Santa, look for a field in the Corongo study that could account for the fourth position. Its 133 groups and our 119 same-color runs use different rules for splitting the cords, so a correspondence needs a specific passage or further examples.

## Continue from the code

This handoff can be shared on its own. To reproduce the results, also carry over the analysis and viewer source files from the working copy. With those files present, use Python 3.11 or later from the repository root. The analysis uses Open Quipu revision `00f56d77fd021ead55177dd046c34340638c2609` (OKR 2.1.0).

```sh
python analysis/run.py --permutations 999 --seed 1549
python analysis/audit_pair_matches.py
python analysis/nested_totals.py
python analysis/branch_similarity.py
python analysis/documentary_patterns.py
python analysis/color_contrast.py
python analysis/archive_retrieval.py
python analysis/closure_study.py
python analysis/rank_experiment.py
python analysis/ensemble_segmentation.py
python -m unittest discover -s analysis
python visualization/build.py
```

Open `dataset/processed/visual-search.html` in a browser. Incahuasi's paired cord positions are in `dataset/processed/archive-retrieval.json`. The optional command `python analysis/paper_khipus.py dataset/processed/recitation-cache --download` analyzes the 72 public Spanish documentary recitations and ranks documents by shared search words with TF–IDF. Keep generated data, downloaded texts, and HTML builds in the ignored `dataset/processed/` directory. [Dataset guide](../dataset/README.md)

The working copy also contains detailed notes in `docs/visual-search-findings.md`, `docs/documentary-research.md`, and `docs/incahuasi-sequence-validation.md`. When integrating the viewer, use the [data contract](data-contract.md) for file formats and keep each cord's original value, color, order, and parent traceable.

In KH0327, use **Display colors → Minimum contrast palette** to show how three display colors preserve all 15 same-color runs. The analysis tests a visual property of the recorded order. Historical meanings require additional context. [Color contrast results](color-contrast.md)

Use **Totals and partials** to explain the two-way calculation. Huánuco adds to 3,880 for the compared blocks, against a proposed 4,000. In Pachacamac, a recorded summary of 350 and known detail of 300 constrain one unavailable cord to 50 under the published grouping. Puruchuco provides a published example between quipus, with 11 exact agreements among 13 complete comparisons. [Nested totals](nested-totals.md)

Use **Opening and closing cords** to show that Huánuco repeats the two color expressions and the equality within each pair. The relaxed archaeological tests found fewer repeats than expected under the stated shuffle. The local held-out ranking test improved first-place synthetic retrieval with the plan's 30/40/30 blend. Top-five recovery was saturated. Preserve the distinction from historical accuracy. [Controls and interpretation](ranking-and-closure.md)

For the text-to-object part of the demo, open **Texts, names, and what each quipu may record**. Start with the four Chucuito accounts that reuse a single place order, then compare named principals in Angaraes and documented herd categories in Cutusuma. Mangas anchors an independent name and affiliation comparison. Collata adds a possible phonetic reading with a source. Build the panel with `python analysis/documentary_crosswalk.py` after caching the public recitations. [Documentary crosswalk](documentary-crosswalk.md)

For the default segmentation, generate `python analysis/ensemble_segmentation.py` in the [segmentation environment](refined-segmentation.md#show-and-reproduce). Use **Huánuco ratios on proposed blocks** to inspect compatible ratios and missing values. Switch between **14 specialists · learned weights**, **14 specialists · review**, and **Catalog only**. F1 measures agreement with the catalog's boundary annotations. For similarity, inspect the stated distance and cord evidence. For historical interpretation, look for independent documentary or archaeological evidence. [Segmentation results](segmentation-validation.md)

The [14-specialist ensemble](refined-segmentation.md#fourteen-specialists-and-learned-weights) reaches 48.63% exact F1, 47.16% precision, and 50.19% recall on the shared five-fold benchmark. Its review overlay reaches 60.32% precision and 24.90% recall. Use **Compare proposed groups** in **Automatic segmentation and repeated blocks**, then open KH0384 to demonstrate dotted proposals with unavailable catalog boundaries.
