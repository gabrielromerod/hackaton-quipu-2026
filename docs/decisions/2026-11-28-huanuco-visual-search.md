# Define Huánuco evidence for the visual search

Date 2026-11-28. Status current.

## Context

Level 1 visual search requires a rule that identifies particular cords and an inspectable reason for incomplete evidence. The modern reference contains two adjacent group pairs and two final singleton contributions, with an intervening group excluded from the model sums. The curated corpus includes ordinal ties, missing values and multiple KH records for some QU entries.

## Decision

Use contiguous source group runs in Medium. Exclude ambiguous windows from numeric evaluation and keep all source cords visible in the relevant record. Use a scale-free pair rule as the main highlight and a full six-group template as a stricter check. Report the modern reference and archaeological results independently. Use Large for the primary source join and color dictionary and Small for a complete cross-edition consistency check.

Keep retrieval as an exploratory navigation mode using an in-memory inverted index. Render the precomputed evidence in one offline HTML file. The generated data remains local.

## Tradeoffs and validation

The pair rule covers more of the corpus than the strict template. Its specificity is tested through record-scoped permutations, sensitivity ranges and supplementary placebo bands. Coverage varies across records, and positional ambiguity can prevent evaluation. The source-backed model transcription is checked for both 2,000 and 1,880 totals. The edition audit, sparse/exhaustive retrieval comparison and unit checks are reproducible from the [analysis workspace](../../analysis/README.md). See the [results](../visual-search-findings.md) and [data contract](../data-contract.md) for exact thresholds and output fields.

The follow-up [pair audit](../pair-rule-audit.md) inspects ordered tuples and potential internal totals. The original pair result remains individually traceable. These audit modes expose competing explanations for a ratio match and retain the explicit source observations and incomplete values.

The [documentary comparison](../documentary-research.md) adds optional visual evidence for exact cord IDs. Same-color runs are shown independently of catalog groups. The offline build pairs the documentary output with its source hash and preserves source links. The public paper recitation analysis produces a separate report for research without embedding the cached transcriptions.

The [color contrast experiment](../color-contrast.md) lets the local viewer display the smallest palette that retains observed changes between neighboring pendants. Its class assignments are local to each record. Cord details retain source expressions and the build checks that the color study matches the core data hash.

The [nested totals calculation](../nested-totals.md) uses documented groups and explicit hypothetical targets. Its upward sums and downward bounds remain attributable to these constraints. The viewer shows the recorded values and source references alongside discrepancies.

The guided viewer opens the existing evidence modes directly and navigates published pairs by cord IDs. The [closure and ranking studies](../ranking-and-closure.md) retain separate outputs. Closure is a documented motif of the reference and a corpus experiment. The combined ranking has synthetic evaluation, with corpus windows shown as provisional evidence.

The [documentary crosswalk](../documentary-crosswalk.md) links a structured selection of written lists and historical cases to source locators. Textual interpretations stay explicit and separate from rankings based on the cords.

The [segmentation study](../segmentation-validation.md) joins observable features for boundary prediction, with catalog agreement tested on held-out QU units. The overlay preserves the recorded groups. A separate seriation test highlights a different organizing pattern and identifies its published context.

The [refined segmentation study](../refined-segmentation.md) adds optional boosted-tree training and a sequence decoder. The data contract gives the viewer two inspectable out-of-fold overlays. The optional dependencies belong to the training experiment, while the viewer reads its precomputed results.

The [cross-calibrated ensemble](../refined-segmentation.md#cross-calibration-and-how-much-segmentation-is-needed) improves exact catalog boundary agreement on the same folds. The viewer offers it as a separate overlay alongside an ensemble review mode. The catalog remains directly inspectable, with proposals presented as such.
