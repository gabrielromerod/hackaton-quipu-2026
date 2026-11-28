# The Huánuco reference model

Unofficial English translation of the model and project examples on the [event page](https://hackatonquipu.com/bases#modelo), captured November 27, 2026.

In 1549, a colonial document recorded the services that the Chupaychos of Huánuco provided to the Inca: farming, building, and weaving. The model proposes that this record was organized into two blocks:

- State services: (800 + 700) + 500 = 2,000.
- Local services: (800 + 580) + 500 = 1,880.

The hypothesis expects two blocks of 2,000. The reference record is not symmetrical: the local segment totals 580, not 700. Look for comparable structures. Do not force the data to match.

## Reference record QU1001

This modern Huánuco reproduction, previously identified as QU10001, is independent of the archaeological corpus. It uses the Medium schema and preserves values and Ascher color codes, including subsidiaries 3.1 and 4.1.

The [presentation](huanuco-quipu.md) relates the 1549 testimony to service categories and shows the proposed model of two blocks of 2,000. The downloadable record retains reconstruction values with subtotals of 2,000 and 1,880.

| Source file                                                                                   | Contents                                                                                                                |
| --------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| [Huánuco SQLite](https://hackatonquipu.com/recursos/huanuco/quipus.sqlite)                    | Inventory, 28 cords, and spacing view in one file for SQL                                                               |
| [Cords CSV](https://hackatonquipu.com/recursos/huanuco/cords.csv)                             | Order, value, color, and parent cord where applicable; illustrative spacing repeated on level-one cords in each group   |
| [Inventory CSV](https://hackatonquipu.com/recursos/huanuco/quipus.csv)                        | One row identifying QU1001, linked to cords by `quipu_id`                                                               |
| [Model group spacing CSV](https://hackatonquipu.com/recursos/huanuco/model_group_spacing.csv) | One row per group, with first and last cord order and illustrative distance to the next group; the last has no distance |
| [Diagram](https://hackatonquipu.com/recursos/huanuco/diagram-es.png)                          | Order, branches, color, and illustrative spacing of 2, 4, 2, 3, 6, and 2 cm                                             |

These model data links remain remote and are separate from the locally downloaded archaeological corpus.

The modern record has no KH code. Spacing from 2 to 6 cm is illustrative: the source shows separations but does not record measurements. `group_spacing_cm` describes the distance after the group and repeats on its level-one cords. Read it once per group.

The diagram groups cords 1–2, 3–6, and 25 into the state segment, and cords 7–12, 13–21, and 26 into the local segment. Other rows remain in the record but are excluded from those sums.

The value 4,000 is an administrative reference: four waranqas, nominal groups of one thousand domestic units, two on each side of the Huallaga. This geographic division is not equivalent to the reconstruction's state/local service division.

Sources: [1549 inspection excerpt in English](https://worldhistorycommons.org/report-general-inspection-chupaychu#doc-text) and [John V. Murra's study of mit'a and waranqas](https://chungara.cl/Vols/1983/Vol10/La_mit%27a_al_Tawaitinsuyu.pdf).

## What to look for

- **Position:** preserve pendant-cord order within each record. Ordinal order and attachment distance are different measures; inspect gaps and repeated values before forming blocks.
- **Value:** sum by block and compare proportions with the total. Mark a block incomplete if a value is missing; an empty field is not zero.
- **Color:** look for repetition and contrast between groups. The reconstruction contains series of three. Compare code sequences without assuming a color always means a particular service.

## Getting started

1. Find candidates. Define similarity before searching the corpus, for example two contiguous blocks each totaling roughly half the whole, with a comparable subdivision.
2. Explain selection. For question two, show your five best candidates, identifying cords, values, color patterns, and missing data that support the ranking.
3. Test it. If the hypothesis depends on order, repeatedly shuffle cords within each record, keeping each cord's attributes together. Apply the same rule to real and shuffled data. Compare matches and report cases that could not be evaluated.

Choose one primary question. A match supports a compatible structure; it is not a translation or proof that the quipu recorded the same thing.

## Project examples

A small application or reproducible notebook is sufficient if it demonstrates evidence.

- **Visual search:** draw cords in recorded order and highlight groups matching a Huánuco rule. In the demo, open a quipu and show matching cords and missing data.
- **Top-five ranking:** compare proportions, positions, and color patterns. Explain scoring without turning empty values into zeros. Compare fifth and sixth place and identify the evidence that changes their order.
- **Validation notebook:** apply the same rule to original and shuffled order. Plot how many matches appear under each condition.
