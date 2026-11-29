# Nested totals and partial values

Research run on 2026-11-28. An additive relationship can be checked in two directions. Add the detail to calculate a total. Start with an independently recorded total and subtract the known detail to constrain what is missing. Repeat the same operation at each level of a documented grouping. A group with one unknown can produce a conditional exact value. Several unknowns can share a residual, with a range for each individual value.

## Huánuco

The supplied slide proposes a total of 4,000, with two blocks of 2,000. The modern reconstruction's compared pendants reproduce the state block but give 1,880 for the local block. The hierarchy follows the slide's categories and the organizers' comparison scope.

| Level          | Calculation from the compared pendants     | Amount in the proposal |
| -------------- | ------------------------------------------ | ---------------------: |
| State work     | `800 + 300 + 400 = 1,500`                  |                  1,500 |
| State block    | `1,500 + 500 = 2,000`                      |                  2,000 |
| Local work     | `360 + 440 + 240 + 180 + 40 + 120 = 1,380` |                  1,500 |
| Local block    | `1,380 + 500 = 1,880`                      |                  2,000 |
| Compared total | `2,000 + 1,880 = 3,880`                    |                  4,000 |

Starting with the proposed 4,000 and the known state block gives an expected local block of 2,000. The compared pendants are all recorded, so the remaining difference of 120 is a disagreement between the model and those values. The comparison excludes pendants #22–24 and subsidiaries #3.1 and #4.1 under the organizers' scope. The nominal four waranqas are a separate historical context. [Huánuco reference](reference/huanuco-model.md) · [Organizer model](https://hackatonquipu.com/bases#modelo)

## Two archaeological applications

- **Pachacamac (KH0172, AS156).** Summary cord #2 has 350 and the aligned details total 300 in available values. Only #18 is unavailable. If the published alignment is additive, #18 must account for 50. Under summary #6, the known details add to 256 and the summary is 360. The unavailable values on #51 and #55 must add to 104. Each can range from 0 to 104 under the nonnegative assumption. Their ranges are joint constraints, and 52 each is one possible split. All three original fields remain unavailable in the catalog. [Ascher and Ascher, AS156](https://courses.cit.cornell.edu/quipu/data/as156.pdf#page=6) · [Detailed record audit](pair-rule-audit.md)
- **Puruchuco (UR068 → UR067).** Urton and Brezine identify a hierarchy of quipus that supports summation upward and partition downward. Their published alignment gives three nested 20-cord sections on UR068 and a corresponding section on UR067. The pinned catalog reproduces 11 exact equations across 13 alignments with all four values recorded. At UR067 #25, UR068 orders #26, #46, and #66 give `56 + 57 + 43 = 156`. At #29, `1,213 + 1,236 + 459 = 2,908` and the other quipu records 2,904. The second discrepancy is 162 versus 161 at #31. Seven other alignments have at least one value unavailable in the pinned catalog. The source records introduce UR067 as from Huaquerones, while the publication discusses it as part of the Puruchuco archive. The comparison keys on the published object aliases and preserves the catalog metadata. [Urton and Brezine, _Science_](https://pubmed.ncbi.nlm.nih.gov/16099983/) · [Urton, published account and discrepancies](https://repositoriodigital.bnp.gob.pe/bnp/recursos/2/html/el-imperio-inka/304/)

## Algorithm and display

The input is a tree of hypothesized or documented sums with unchanged source values and cord references. Each internal node represents the sum of its children. A known leaf starts with an exact interval. An unavailable leaf starts with the whole nonnegative integer range. In the upward pass, add children's lower bounds and add their upper bounds. Intersect the resulting interval with any stated total and flag an empty intersection. In the downward pass, subtract the siblings' possible contribution from the parent's interval and intersect with the child's current bounds. With no feasible root, retain the observed subtotals and flag the conflicting equations. Published summary values and proposed model values have distinct labels. The same cord should contribute to detail only once within a calculation. A physical subsidiary attachment by itself supplies no equation.

Run after the primary corpus build:

```sh
python analysis/audit_pair_matches.py
python analysis/nested_totals.py
python -m unittest discover -s analysis
python visualization/build.py
```

Open **Totals and partials** in the offline search. Select an example, pick a level, and switch the direction. The viewer highlights the corresponding cords. In Puruchuco it can move between the contributing cords on UR068 and the compared total on UR067. [Data contract](data-contract.md)
