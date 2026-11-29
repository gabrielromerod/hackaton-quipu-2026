# Default to segmentation with learned expert weights

Date 2026-11-28. Status current.

## Context

The visual search needs a default for proposing boundaries in recorded cord order. The comparison on 36,674 labeled adjacent pairs reached 48.63% exact F1 with fourteen experts and learned weights, compared with 46.41% for the six-expert comparator. [Benchmark](../refined-segmentation.md#fourteen-specialists-and-learned-weights)

## Decision

The specialist report supplies the default diagram overlay and a stricter review overlay. Use the QU-held-out predictions and calibration thresholds that produced the benchmark. Records with an eligible adjacency and unavailable boundary labels receive proposals from the same outer-fold prediction route. They contribute only predictions. Run pair checks on the proposed blocks with the shared Huánuco rule and show the original cord IDs and recorded values.

## Tradeoffs and validation

Review mode proposes fewer cuts and raises the share that agrees with catalog annotations. The diagram indicates agreement, proposals inside a documented group, and proposals without catalog labels. The rule panel keeps proposed blocks and catalog groups identifiable, with missing values explicit. The viewer validates the report schema and the paired corpus hash before embedding the results. [Consumer contract](../data-contract.md) · [Build and inspection](../../visualization/README.md)
