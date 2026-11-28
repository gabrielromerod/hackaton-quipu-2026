# Level 1 visual search handoff

The goal is a visual search for quipus. Someone opens a quipu, sees the cords in catalog order, and clicks a highlighted group to understand why it matched a rule and which values are missing. The current working copy already has the analysis and an offline prototype. The next pass should make this evidence easier to see and test what particular patterns might mean.

## The three findings to keep

1. **Huánuco gives us the comparison rule.** In **KH0463**, two neighboring groups sum to **70 and 61**. The first accounts for **53.44%** of their combined total, close to the Huánuco reference of **53.33%**. The same rule found 344 matches in 130 records. Simple balance also produces many matches, and the full Huánuco template matched none of the four windows with all required values. Use the wording “compatible with the Huánuco pair rule.” Keep a blank cord value visible as unavailable, as on cord #1 in KH0463. [Organizers' reference](https://hackatonquipu.com/bases#ficha-huanuco)
2. **Santa shows what color is useful for.** In **KH0327**, each change of color can mark the start of another six-cord series. The first two series are `4, 3, 2, 47, 5, 12` and `4, 2, 5, 52, 12, 8`. Both peak at the fourth cord even though their colors differ. Across six Santa quipus, this happens in **61 of 69** series with complete values and a single largest value, versus **37 of 115** elsewhere. Reordering positions by quipu rarely reproduced the concentration. Color helps find the rows. The meaning of the fourth position remains open. [Published Santa and Corongo comparison](https://doi.org/10.1215/00141801-4260638)
3. **Incahuasi checks that the search can find a documented relationship.** Three published quipu pairs appeared first in both search directions when ranked by similarity of their recorded numbers. **KH0502 and KH0514** share the sequence **3,317, 114, 370, 2,089**, in order, with intervening cords allowed. That is a concrete example for a side-by-side comparison. The test covers three pairs from one archive. [Published excavation and quipu study](https://doi.org/10.7183/1045-6635.26.4.512) · [Urton's comparison of this pair, Table 3](https://cdn-cms.f-static.com/uploads/410535/normal_5c089c5c8c5f3.pdf#page=51)

## What to do next

- **Visualization.** Open the modern Huánuco reference, show the match and the missing value in KH0463, then switch to the two six-cord series in KH0327. Make catalog groups, color runs, and missing values easy to tell apart. If there is time, add a side-by-side Incahuasi view using the existing alignment export. Carry selections across views by record key and full cord ID.
- **Interpretation.** Look for a field in the Corongo study that could account for the fourth Santa position. Its 133 groups and our 119 same-color runs use different rules for splitting the cords. Check any proposed correspondence against a specific passage and further examples. Angaraes shows what good documentary evidence looks like. Its transcription identifies Lilcay and distinguishes 35 tributaries from 30 other houses. A corresponding physical quipu remains unidentified. [Angaraes transcription, lines 2–19](https://www.khipufieldguide.com/textosbook/recitations/m_54.html)

## Continue from the code

This handoff can be shared on its own. To reproduce the results, also carry over the analysis and viewer source files from the working copy. With those files present, use Python 3.11 or later from the repository root. The analysis uses Open Quipu revision `00f56d77fd021ead55177dd046c34340638c2609` (OKR 2.1.0).

```sh
python analysis/run.py --permutations 999 --seed 1549
python analysis/audit_pair_matches.py
python analysis/branch_similarity.py
python analysis/documentary_patterns.py
python analysis/archive_retrieval.py
python -m unittest discover -s analysis
python visualization/build.py
```

Open `dataset/processed/visual-search.html` in a browser. Incahuasi's paired cord positions are in `dataset/processed/archive-retrieval.json`. The optional command `python analysis/paper_khipus.py dataset/processed/recitation-cache --download` analyzes the 72 public Spanish documentary recitations and ranks documents by shared search words with TF–IDF. Keep generated data, downloaded texts, and HTML builds in the ignored `dataset/processed/` directory. [Dataset guide](../dataset/README.md)

The working copy also contains detailed notes in `docs/visual-search-findings.md`, `docs/documentary-research.md`, and `docs/incahuasi-sequence-validation.md`. When integrating the viewer, use the [data contract](data-contract.md) for file formats and keep each cord's original value, color, order, and parent traceable.
