# Texts, names, and cord evidence across places

Research run on 2026-11-28. A source can establish what was recorded when it identifies the activity, unit, group, or object. A structural similarity can help find places to look for such evidence.

## One place list, four different measures

Four recitations associated with Chucuito preserve the same first-mention order for seven historically documented main settlements. The documentary crosswalk records the spelling and line of each first mention. Examples include `Chicuito`, `Hilaui`, `Xuli`, and `Çepita`. The mining recitation writes `Yonguyo` where the population and clothing recitations have `Yunguyo`. The names are normalized for lookup, and the original spellings stay visible. This is an alignment of written lists from a shared documentary context. It does not establish the order of cords on a surviving object.

In those four lists, Chucuito appears first, followed by Ácora, Ilave, Juli, Pomata, Yunguyo, and Zepita. The documented measure changes even when that order stays fixed.

| Account               | Chucuito, Anansaya          | Chucuito, Lurinsaya         |
| --------------------- | --------------------------- | --------------------------- |
| Population            | 1,233 Aymaraes and 500 Uros | 1,384 Aymaraes and 347 Uros |
| Clothing tribute      | 83 pieces                   | 83 pieces                   |
| Silver tribute        | 1,418 pesos                 | 1,418 pesos                 |
| People sent to mining | 41                          | 41                          |

The code checks the source line of each value in the table and of the clothing examples from Ácora, Ilave, and Yunguyo. In the clothing account, Ácora assigns 77 and 76 pieces to the two moieties, while Ilave gives 93 pieces jointly and Yunguyo 66 jointly. This is evidence of variable reporting within one document. The shared totals supply no separate values for either moiety. [Population m_23](https://khipufieldguide.com/textosbook/recitations/m_23.html) · [Clothing m_24](https://khipufieldguide.com/textosbook/recitations/m_24.html) · [Silver m_25](https://khipufieldguide.com/textosbook/recitations/m_25.html) · [Mining m_26](https://khipufieldguide.com/textosbook/recitations/m_26.html)

Angaraes uses a different hierarchy. The extract relates settlements to named principals and records both people listed for service and occupied houses of older people and widows. Lilcay records 35 and 30 under Astocacas. The crosswalk checks all 14 figures and retains the edition's place names, including `Vcuchuraea` and `Quinuagua`. The same quantity can stand for people, pesos, houses, or garments, depending on the field attached to it. [Angaraes m_54, lines 1–19](https://www.khipufieldguide.com/textosbook/recitations/m_54.html)

## When an object can be interpreted

- **Cutusuma.** Uhle's field notes and Penn Museum object 36392 support a herd account. The known quantities include 387 ewes and 285 castrated males. Hyland also reports dairy cows in the field notes where the earlier publication described lambs. This is a direct example of a textual witness changing the interpretation of a surviving object. [Hyland, 2014](https://research-repository.st-andrews.ac.uk/bitstream/handle/10023/6639/Hyland_2014_American_Anthropologist.pdf?sequence=1)
- **Anchucaya.** A local khipu specialist's testimony describes a register that repeats a sequence of six differently colored ayllu positions for ten tasks. The order of the groups identifies the task, such as Runa Huacho or Papel. The surviving testimony leaves the color assigned to each named ayllu unspecified. The six-cord count by itself therefore supplies little evidence for a transfer to Santa, where the measured runs consist of repeated identical expressions. [Hyland, 2016](https://doi.org/10.1177/1359183516662677)
- **Mangas.** The board preserves written personal names and cords. The study reports 15 eligible surname cases whose local affiliations and knot directions agree under its reconstruction of the active columns. The most frequent cord construction occurs 14 times across nine surnames. This distinguishes an association with social affiliation from a proposed encoding of each surname. [Hyland, Ware and Clark, 2014](https://doi.org/10.7183/1045-6635.25.2.189)
- **Collata and Cápac Ayllu.** The proposed reading _Yakapar_ in Collata depends partly on a possible link with _paru_. The Cápac Ayllu recitation contains _Palpa Chimo_ in line 6, alongside a separate scholarly proposal about Pacasmayo. These are places to test local phonetic hypotheses. Spelling and physical similarity alone leave the sound values unresolved. [Collata study](https://doi.org/10.1086/691682) · [Cápac Ayllu m_02](https://www.khipufieldguide.com/textosbook/recitations/m_02.html) · [Pärssinen's proposal](https://doi.org/10.4000/books.ifea.837)

## Compare surviving cord catalogs

The same structural measurements were applied to six Santa records, six catalogued objects named in the Puruchuco study, and 29 records with Incahuasi as catalog provenance. A same-color edge uses a pair of consecutive, unambiguous pendants with known, complete Ascher expressions. The six-cord share is the fraction of known-color pendants that belong to a maximal same-color run of exactly six. These selected sets and catalog descriptions limit the comparison.

| Selected archive            | Pendants with known numeric value | Same-color edges | Known-color pendants in runs of six |
| --------------------------- | --------------------------------: | ---------------: | ----------------------------------: |
| Santa                       |                         692 / 824 |        655 / 816 |                           714 / 823 |
| Published Puruchuco objects |                         228 / 393 |          6 / 377 |                             0 / 388 |
| Incahuasi                   |                     2,182 / 3,012 |    1,441 / 2,875 |                          60 / 2,956 |

The result quantifies the local contrast between repeated bands in the selected Santa objects and very few adjacent color repetitions in the selected Puruchuco objects. Corongo is a proposed source for Santa, and the storehouse excavation anchors the Incahuasi context. The particular meanings of individual positions still require supporting evidence. [Santa study](https://doi.org/10.1215/00141801-4260638) · [Puruchuco study](https://pubmed.ncbi.nlm.nih.gov/16099983/) · [Incahuasi excavation](https://doi.org/10.7183/1045-6635.26.4.512)

## How to open the evidence

```sh
python analysis/paper_khipus.py dataset/processed/recitation-cache --download
python analysis/documentary_crosswalk.py
python analysis/closure_study.py
python -m unittest discover -s analysis
python visualization/build.py
```

Run after the primary corpus build. The crosswalk uses five of the documents explored in the [72-recitation keyword audit](documentary-research.md) for its structured checks. It embeds line locators, selected names, scopes and numerical facts. Open **Texts, names, and what each quipu may record** in the offline viewer. [Schema](data-contract.md) · [Evidence handoff](visual-search-handoff.md)
