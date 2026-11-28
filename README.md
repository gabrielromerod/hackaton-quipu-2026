# Global Quipu Hackathon 2026

A research monorepo for comparing archaeological quipu records with the Huánuco ethnohistorical model. Analysis and visualization are separate workspaces sharing documented data contracts.

**Current status:** source data and reference documents are available locally. No analysis pipeline or visualization application has been implemented yet.

## Start here

1. Read [AGENTS.md](AGENTS.md) for the working conventions.
2. Review the [documentation index](docs/README.md), [event rules](docs/reference/event-rules.md), and [resources](docs/reference/resources.md).
3. Choose the research question and record a short plan before implementation.
4. Work in [analysis/](analysis/README.md) or [visualization/](visualization/README.md).

## Repository map

| Path | Responsibility |
| --- | --- |
| `analysis/` | Reproducible data preparation, scoring, validation, and research notebooks |
| `visualization/` | Exploratory views, charts, and the demonstration interface |
| `docs/` | Current documentation, reference translations, decisions, and data contracts |
| `dataset/raw/open-quipu/` | Unmodified Small, Medium, and Large source editions; local only |
| `dataset/sources/guides/` | Original Spanish PDFs and page images; local only |
| `dataset/processed/` | Reproducible analysis outputs; local only |

See the [dataset guide](dataset/README.md) for local files and provenance. Downloaded data, original PDFs, and generated artifacts are excluded from Git. A fresh clone needs the authorized source files before those links work.

## Data and reproducibility

The local Open Quipu snapshot is commit `00f56d77fd021ead55177dd046c34340638c2609`, based on Open Khipu Repository 2.1.0. Small contains 37,526 cords; Medium contains 600 inventory entries and 52,706 cords. Preserve missing values and distinguish QU inventory identifiers from KH source records.

Verify the downloaded snapshot from the repository root:

```sh
(cd dataset/raw/open-quipu && shasum -a 256 -c SHA256SUMS)
```

No runtime or package manager has been selected. Add installation, execution, and validation commands here when an implementation is introduced; do not document nonexistent commands.

## Language and sources

Project documentation, code comments, identifiers, and interface copy use English. Reference Markdown files are unofficial English translations. Original PDFs, historical names, dataset values, identifiers, and licenses retain their source content for traceability.

## AI assistance

OpenAI Codex assisted with resource acquisition, PDF-to-Markdown conversion, English translation, repository organization, and contributor guidance. Update this declaration as AI tools are used for analysis or implementation.

## License and event conditions

Project code is covered by [MIT](LICENSE). Source data retains its own licenses in `dataset/raw/open-quipu/`. The event's additional conditions are recorded in [section 8 of the rules](docs/reference/event-rules.md#8-intellectual-property-data-and-openness); do not assume the project's license grants redistribution rights to every source artifact.
