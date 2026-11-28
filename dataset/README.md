# Dataset

Research inputs are included in version control: the pinned corpus, original PDFs, and rendered guide images. Generated outputs under `processed/` remain ignored.

```text
dataset/
├── README.md
├── raw/open-quipu/       Original downloaded snapshot
│   ├── small/           Level-one cords
│   ├── medium/          Inventory and all recorded cord levels
│   ├── large/           Medium plus source tables
│   ├── README.md        Upstream English documentation
│   ├── LICENSE
│   ├── LICENSE-OKR.txt
│   └── SHA256SUMS
├── sources/guides/      Original PDFs and rendered page images
└── processed/           Generated analysis outputs
```

| Edition | Contents | Local files |
| --- | --- | --- |
| Small | 37,526 level-one cords; 600 inventory identifiers | [SQLite](raw/open-quipu/small/quipus.sqlite), [cords](raw/open-quipu/small/cords.csv), [inventory](raw/open-quipu/small/quipus.csv) |
| Medium | 600 inventory entries; 52,706 cords across recorded levels | [SQLite](raw/open-quipu/medium/quipus.sqlite), [cords](raw/open-quipu/medium/cords.csv), [inventory](raw/open-quipu/medium/quipus.csv) |
| Large | Medium plus original source tables and the KH registry | [SQLite](raw/open-quipu/large/quipus.sqlite), [CSV tables](raw/open-quipu/large/csv/) |

## Provenance and verification

Source: [Open Quipu](https://github.com/open-quipu/quipus), commit `00f56d77fd021ead55177dd046c34340638c2609`, based on [Open Khipu Repository 2.1.0](https://doi.org/10.5281/zenodo.18025748). The upstream README and licenses remain unchanged.

The downloaded `quipus-main.zip` was extracted locally and renamed to `raw/open-quipu/`. That snapshot is included in a fresh checkout, together with the original PDFs and guide images. The [resource index](../docs/reference/resources.md) links to both tracked files and upstream sources.

From the repository root:

```sh
(cd dataset/raw/open-quipu && shasum -a 256 -c SHA256SUMS)
```

Missing values are not zero. Read `group_spacing_cm` once per group. CSV files use UTF-8 with BOM; an empty cell may represent SQL NULL or an empty source string. Use SQLite when that distinction matters.

## Guides and use conditions

English translations live in [docs/reference](../docs/README.md). Original Spanish PDFs and page images remain in `sources/guides/` for traceability. Store reproducible results in `processed/`, with the provenance required by the [data contract](../docs/data-contract.md).

Respect [section 8 of the event rules](../docs/reference/event-rules.md#8-intellectual-property-data-and-openness). Do not redistribute event materials outside the event without written authorization. Links to the included corpus and guides work directly after cloning.
