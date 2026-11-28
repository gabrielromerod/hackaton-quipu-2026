# How many colors preserve the contrasts in a quipu?

Research run on 2026-11-28 using Open Quipu revision `00f56d77fd021ead55177dd046c34340638c2609`. The working hypothesis is that a few recurring color distinctions may be sufficient to organize a sequence. The experiment measures the smallest display palette that preserves the recorded contrasts in each object. A separate count examines how many catalog color codes occur as components of complete expressions.

## What the data show

- **473 of 578** archaeological records with at least one complete level-one color expression can be redrawn with at most three display colors while preserving every evaluable adjacent change. The distribution for one through six display colors is **60, 189, 224, 75, 26, 4**. The median number of distinct recorded expressions was five.
- **340 of 438** records with at least one observed color change at a valid catalog boundary need exactly two display colors to preserve all such changes. Of 5,226 evaluable boundaries, 3,869 have a change. The other 1,357 have the same recorded expression on both sides. Physical spacing and catalog membership remain separate evidence.
- **Santa makes the distinction visible.** In KH0327 there are eight recorded expressions. Two display colors preserve the changes at the two catalog boundaries. Three are necessary to preserve all 14 adjacent changes and, consequently, all 15 same-color runs of six. For example, `AB` and `W` meet at orders 6–7, `AB` and `YB` at 54–55, and `W` and `YB` at 84–85. Collapsing any of these three expressions into the same class as one of the others hides a contrast. The other Santa records also retain their six-cord runs under their individual minimal mappings. Five of the six need three display colors and KH0323 needs four. The modern Huánuco reference needs three colors across all pendant adjacencies and two for its catalog boundaries.
- **Two recorded component codes can yield more than two expressions.** Among 483 records in which all complete expressions could be parsed and resolved in the color dictionary, 76 had exactly two component codes. Fifteen of the 76 used those codes in more than two expressions. KH0098 has white `W` and deep yellowish brown `LB`, used as solids, blended in `LB:W`, twisted in `LB-W`, and arranged in successive intervals in `W | LB`. These are catalog codes for observed color, without chemical identification of dyes.

Clindaniel proposes that some Andean color signs were organized through light and dark pairs and combinations, including in the Incahuasi accounting context. Hyland's research in Anchucaya distinguishes same-color bands and repeated sequences of different colors. The present model assigns display classes independently per object. Nonadjacent expressions can share a class. The historical meanings of those contrasts and the existence of a fixed palette across Andean communities remain open questions. [Clindaniel, chapter 4](https://dash.harvard.edu/entities/publication/9d33330d-3b2b-4fec-a8f1-91c310ba2034) · [Hyland's Anchucaya study](https://doi.org/10.1177/1359183516662677)

## How it works

Treat each full catalog expression as one vertex. Connect two vertices when unequal expressions occur at neighboring recorded positions. Identical expressions always share a display color. An edge requires distinct display colors for the two expressions. A two-color traversal and an exact search that prioritizes the most constrained vertex find the smallest palette. The boundary-only calculation takes just edges between different valid catalog groups. Missing and partial colors, gaps, and tied ordinals interrupt comparisons. The calculation uses level-one cords and preserves full expressions and the original data.

In a separate order control, require at least 20 evaluable neighboring pairs and at least three distinct recorded expressions. Of 344 eligible records, 54 preserve all contrasts with at most two display colors. Permuting expression order inside each record while keeping its frequency distribution and unavailable positions fixed gives an average of 21.01 across 199 runs (seed 1673). None reaches 54, for an empirical upper-tail p of 0.005 with the plus-one correction. This conditional comparison demonstrates that ordering affects palette size. Since shuffling breaks runs, an alternative historical process that also produces bands could yield different expectations.

## Reproduce and show it

```sh
python analysis/run.py --permutations 999 --seed 1549
python analysis/color_contrast.py
python visualization/build.py
```

`dataset/processed/color-contrast.json` records the input SHA-256, per-record maps and comparison counts. Open the local `visual-search.html`, find KH0327, and choose **Display colors → Minimum contrast palette**. Compare it with **Recorded expressions**. Pendant tooltips retain the original expression and show the display class in palette mode. If the documentary comparison is also built, select a Santa series to see the exact same six cords under both palettes. [Analysis commands](../analysis/README.md) · [Visual search contract](data-contract.md)
