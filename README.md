<div align="center">

# Quipu · Patterns in the knots

### Ancient records. Modern analysis. Evidence you can trace.

**Global Quipu Hackathon 2026**<br>
November 27–29 · Cusco, Peru & online

[![Event](https://img.shields.io/badge/Hackathon-Quipu_2026-A8481A?style=flat-square)](https://hackatonquipu.com/)
[![Corpus](https://img.shields.io/badge/Corpus-Open_Quipu-2F5D46?style=flat-square)](dataset/README.md)
[![Data](https://img.shields.io/badge/Data-SQLite_%2B_CSV-365D73?style=flat-square)](#the-corpus)
[![Status](https://img.shields.io/badge/Status-Research_setup-C38A36?style=flat-square)](#project-status)
[![License](https://img.shields.io/badge/Code_license-MIT-2F5D46?style=flat-square)](LICENSE)

**Exploring structural, numerical, and color patterns in archaeological quipus through the Huánuco ethnohistorical model.**

A research workspace connecting source records, reproducible analysis, and visual explanation. Every candidate should come with evidence; every conclusion should make its limits clear.

**[The challenge](#the-challenge)** · **[Research approach](#research-approach)** · **[Get started](#get-started)** · **[Team](#team)** · **[Documentation](#documentation)**

</div>

---

## The challenge

The hackathon asks teams to investigate how archaeological quipus compare with an ethnohistorical reference model developed by **Alejo Rojas**. The task is to identify compatible patterns, explain the strongest candidates, and test whether the observed similarities could arise by chance.

This repository brings the corpus and reference material into one organized workspace, with separate areas for **analysis** and **visualization**.

| Guiding question                   | What the evidence should show                                                                    |
| ---------------------------------- | ------------------------------------------------------------------------------------------------ |
| **Recognize patterns**             | Which records have structures, values, and color sequences compatible with the model?            |
| **Find representative candidates** | Which five quipus best represent the model's genre, and why do they rank above the alternatives? |
| **Test the finding**               | Does the pattern survive validation and comparison with appropriate controls?                    |

The submission declares Level 2 as its main question and uses Level 3 controls to test the evidence. The React group
viewer also supports Level 1 inspection. See the [event rules](docs/reference/event-rules.md) for the full challenge and
evaluation criteria.

### The Huánuco reference

The reference is based on a 1549 account of labor services provided by the Chupaychos of Huánuco. The modern reconstruction describes two service blocks:

| Block              | Recorded reconstruction     |
| ------------------ | --------------------------- |
| **State services** | `(800 + 700) + 500 = 2,000` |
| **Local services** | `(800 + 580) + 500 = 1,880` |

That difference matters. The hypothesis proposes two blocks of 2,000, but the modern record preserves a local subtotal of 1,880. Our analysis must preserve the evidence and account for uncertainty.

**A structural match is evidence of compatibility, not a translation of a quipu's historical meaning.**

Read the [model guide](docs/reference/huanuco-model.md) and the [Huánuco presentation](docs/reference/huanuco-quipu.md).

## Research approach

The pipeline audits the three editions, evaluates positional and numerical rules, and provides evidence to the local visual search through a documented data contract.

```mermaid
flowchart LR
    S[("Open Quipu<br/>SQLite + CSV")]
    M["Huánuco<br/>reference model"]
    A["Analysis<br/>Patterns · candidates · controls"]
    R["Documented results<br/>Provenance · uncertainty"]
    V["Visualization<br/>Inspect · compare · explain"]

    S --> A
    M --> A
    A --> R
    R --> V

    classDef source fill:#F5EBDD,stroke:#A8481A,color:#30261F;
    classDef research fill:#E3EDD9,stroke:#2F5D46,color:#14271F;
    classDef display fill:#E5EEF3,stroke:#365D73,color:#182D39;
    class S,M source;
    class A,R research;
    class V display;
```

1. **Read the records.** Preserve source identifiers, cord order, hierarchy, color codes, and missing values.
2. **Define the comparison.** Document similarity rules and thresholds before ranking candidates.
3. **Validate the result.** Compare findings against controls, record uncertainty, and report unevaluable cases.
4. **Make the evidence visible.** Show the cords, values, and assumptions behind each result.

| Workspace                                | Responsibility                                                             |
| ---------------------------------------- | -------------------------------------------------------------------------- |
| [Analysis](analysis/README.md)           | Data preparation, model comparison, candidate ranking, and validation      |
| [Visualization](visualization/README.md) | Quipu drawings, comparisons, charts, and the demonstration interface       |
| [Data contract](docs/data-contract.md)   | The documented boundary between analytical outputs and visual presentation |

## The corpus

Three editions of **Open Quipu**, based on **Open Khipu Repository 2.1.0**, provide different levels of detail.

| Edition    | Contents                                               | Best suited to                                                 |
| ---------- | ------------------------------------------------------ | -------------------------------------------------------------- |
| **Small**  | 37,526 level-one cords                                 | First queries and sequence comparisons                         |
| **Medium** | 600 inventory entries and 52,706 cords                 | Cord hierarchies, subsidiary relationships, and reconstruction |
| **Large**  | Medium plus original source tables and the KH registry | Measurements, source inspection, and cross-checking            |

**Pinned source revision:** `00f56d77fd021ead55177dd046c34340638c2609`

Preserve these distinctions throughout the work:

- **Missing is not zero.** Empty values remain unknown.
- **QU and KH identify different things.** Inventory entries and source records must remain traceable.
- **Spacing belongs to a group.** Read `group_spacing_cm` once per group, even when repeated across cords.
- **The model is a separate reference.** The modern Huánuco reproduction is independent of the archaeological corpus.

[Dataset guide](dataset/README.md) · [Resources and local files](docs/reference/resources.md) · [Upstream repository](https://github.com/open-quipu/quipus) · [OKR source DOI](https://doi.org/10.5281/zenodo.18025748)

## Project status

**Analysis, viewers and deliverables · November 28, 2026**

| Area                      | Current state                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Corpus                    | Three editions organized locally; upstream checksums and SQLite integrity verified during setup                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Reference library         | Event rules, model notes, and English translations of both PDF guides                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Repository                | Separate analysis and visualization workspaces, contributor guidance, and data-contract conventions                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Visual reconstruction     | Provenance-labeled scene builder and renderer for all 588 QU/KH records, checked against the source for every record; see the [research note](docs/research/2026-11-27-quipu-visual-reconstruction.md) and the [audit](docs/research/2026-11-28-quipu-pipeline-audit.md)                                                                                                                                                                                                                                                |
| Analysis pipeline         | Edition audit, pair and full-pattern rules, TF-IDF retrieval, 999-permutation controls, placebos, closure and branch studies, and a five-candidate ranking; see the [findings](docs/visual-search-findings.md) and the [final paper](presentation/README.md)                                                                                                                                                                                                                                                            |
| Offline visual search     | Cord, group, hierarchy and missing-data inspection built by `visualization/build.py`                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 3D catalog                | `python3 visualization/serve_3d.py` serves all 588 records in 3D with catalog group outlines, group matching and a Huánuco comparison page; its similarity reports are precomputed and their generator is not yet in the repository                                                                                                                                                                                                                                                                                     |
| Specificity and status    | [Branch inventory, verified claims and the specificity follow-up](docs/research/2026-11-28-analysis-status-and-specificity.md): the pair signal is a symmetric peak at 50/50, not the Huánuco proportions; run with `python3 analysis/huanuco_specificity.py`                                                                                                                                                                                                                                                           |
| Visualization application | `quipu_renderer` package: SVG and PNG drawings (measured, schematic, printable and illustrated layouts), glTF 3D export and a standalone Three.js viewer that builds the quipu cord by cord, with an inspector for every cord and knot and similarity sets; full demo interface not implemented                                                                                                                                                                                                                         |
| Results and demo          | [Final deliverables](presentation/README.md): English paper, 5-minute pitch in English and Spanish, and a progress log generated from Git                                                                                                                                                                                                                                                                                                                                                                               |
| Slides and paper (PDF)    | [Release `deliverables-2026-11-29`](https://github.com/gabrielromerod/hackaton-quipu-2026/releases/tag/deliverables-2026-11-29): [pitch in Spanish](https://github.com/gabrielromerod/hackaton-quipu-2026/releases/download/deliverables-2026-11-29/pitch-es.pdf), [pitch in English](https://github.com/gabrielromerod/hackaton-quipu-2026/releases/download/deliverables-2026-11-29/pitch-en.pdf), [paper](https://github.com/gabrielromerod/hackaton-quipu-2026/releases/download/deliverables-2026-11-29/paper.pdf) |

## Get started

**Jury demo:** run the [React 3D viewer](visualization/react-viewer/README.md#run) with the local data server and open
[QU0124 / KH0127](http://127.0.0.1:5173/#/QU0124_KH0127). In the portable Windows ZIP, `START-HERE.cmd` starts the
[original local viewer](visualization/README.md#portable-windows-package).

### 1. Read the project context

Start with the [documentation index](docs/README.md), [reference model](docs/reference/huanuco-model.md), and [working instructions](AGENTS.md).

### 2. Prepare the local corpus

A fresh clone includes the pinned corpus under `dataset/raw/open-quipu/`, original PDFs, guide images, and the
`visual-search.json` and `group-patterns.json` reports under `dataset/processed/`. See the [dataset guide](dataset/README.md)
for provenance and the [submission review](presentation/README.md#submission-review) for the pending publication permission.

Verify the included corpus from the repository root:

```sh
(cd dataset/raw/open-quipu && shasum -a 256 -c SHA256SUMS)
```

### 3. Explore a record

With the SQLite CLI installed:

```sh
sqlite3 dataset/raw/open-quipu/small/quipus.sqlite
```

Then inspect the first eight cords of QU0291 / KH0304:

```sql
SELECT recorded_order, color_pattern, total_value,
       okr_group_id, group_spacing_cm
FROM cord
WHERE quipu_id = 'QU0291' AND okr_id = 'KH0304'
ORDER BY recorded_order, cord_id
LIMIT 8;
```

This is a reading example, not a validated match for Huánuco. For parent and subsidiary relationships, continue with [How to reconstruct a quipu](docs/reference/reconstructing-a-quipu.md).

### 4. Reconstruct and draw a quipu

With Python 3.10 or later (standard library only), from the repository root:

```sh
python3 analysis/reconstruction/build_scene.py QU0001 KH0002
python3 visualization/quipu_renderer dataset/processed/reconstruction/scenes/QU0001_KH0002.json \
  -o dataset/processed/reconstruction/scenes/QU0001_KH0002_3d.html
python3 visualization/quipu_renderer dataset/processed/reconstruction/scenes/QU0001_KH0002.json \
  -o dataset/processed/reconstruction/scenes/QU0001_KH0002_spaced.svg --layout spaced
python3 -m unittest discover -s analysis/reconstruction -p 'test_*.py'
```

The first command writes a provenance-labeled scene; the next two draw it as a 3D viewer page and a printable drawing. See the [analysis README](analysis/README.md) and the [visualization README](visualization/README.md) for every layout and option.

### 5. Build the visual search

From the repository root, use the [segmentation environment](docs/refined-segmentation.md#show-and-reproduce) to generate the default 14-specialist boundary proposals and build the viewer:

```sh
python analysis/run.py --permutations 999 --seed 1549
python analysis/audit_pair_matches.py
python analysis/ensemble_segmentation.py
python visualization/build.py
```

Open `dataset/processed/visual-search.html` in a browser. The standard-library corpus build supplies the catalog rules. The specialist step uses the analysis dependencies, and the finished HTML works offline. For details see the [analysis workspace](analysis/README.md), [visualization workspace](visualization/README.md), and [results](docs/visual-search-findings.md).

### 6. Format before committing

Prettier formats Markdown, HTML, CSS, JavaScript and JSON (Node.js and npm required):

```sh
npm ci
npm run format:check
```

Use `analysis/` for research logic and `visualization/` for presentation.

## Repository map

```text
hackaton-quipu-2026/
├── README.md                      Project overview
├── AGENTS.md                      Working conventions
├── package.json                   Prettier formatting (with .prettierrc, .prettierignore)
├── analysis/
│   └── reconstruction/            Corpus profile, experiments, scene builder, tests
├── visualization/
│   └── quipu_renderer/            SVG, PNG, glTF renderer · web/ holds the 3D viewer
├── presentation/                  Paper, bilingual pitch and progress log (LaTeX, Tectonic)
├── docs/
│   ├── README.md                  Documentation index
│   ├── data-contract.md           Analysis-to-visualization boundary
│   ├── reference/                 Rules, model, resources, and guides
│   ├── research/                  Dated research notes
│   └── decisions/                 Dated project decisions
└── dataset/
    ├── README.md                  Provenance and local setup
    ├── raw/open-quipu/            Original corpus · tracked
    ├── sources/guides/            Source PDFs and images · tracked
    └── processed/                 Generated outputs · local only
```

## Team

| Member                                        | Connect                                                                                                                     |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| **Renzo Josimar Felix Aponte**                | [LinkedIn](https://pe.linkedin.com/in/renzo-josimar-felix-aponte-85b858352) · [GitHub](https://github.com/RenzoFelixAponte) |
| **Christian Maxim Ricardo Frisancho Mayorga** | [LinkedIn](https://pe.linkedin.com/in/christian-frisancho-41198428b) · [GitHub](https://github.com/ChristianFrisancho)      |
| **Gabriel Eduardo Romero Diez**               | [LinkedIn](https://www.linkedin.com/in/gabriel-eduardo-romero-diez) · [GitHub](https://github.com/gabrielromerod)           |
| **Juan Aquino Espinoza**                      | [LinkedIn](https://pe.linkedin.com/in/juan-aquino-espinoza-300319315) · [GitHub](https://github.com/Lavacacharles)          |

## Documentation

| Read this                                                        | To understand                                                           |
| ---------------------------------------------------------------- | ----------------------------------------------------------------------- |
| [Event rules](docs/reference/event-rules.md)                     | Research questions, deliverables, scoring, and participation conditions |
| [Huánuco model](docs/reference/huanuco-model.md)                 | The historical reference, reconstruction, and limits                    |
| [Resources](docs/reference/resources.md)                         | Corpus editions, local files, guides, and supplementary references      |
| [Reconstruction guide](docs/reference/reconstructing-a-quipu.md) | Cord order, branches, groups, and SQL examples                          |
| [Huánuco presentation](docs/reference/huanuco-quipu.md)          | An English rendering of Alejo Rojas's eight-slide presentation          |
| [Final deliverables](presentation/README.md)                     | Paper, pitch, speaker scripts, progress log and how to build them       |
| [Working instructions](AGENTS.md)                                | Monorepo conventions, planning, validation, and documentation updates   |

Project documentation is written in English. Translated references are unofficial working copies; original documents, names, identifiers, and research values retain their source content.

## Acknowledgments and responsible use

This work builds on **Alejo Rojas's ethnohistorical model**, the **Open Quipu** research editions, and **Open Khipu Repository 2.1.0** and its contributors. The reference library also points to the Khipu Field Guide and historical research collections.

**AI assistance:** OpenAI Codex assisted with resource acquisition, PDF-to-Markdown conversion, English translation, repository organization, contributor guidance, source review, corpus auditing, statistical analysis, retrieval, documentary recitation analysis, the _Textos Andinos III_ editorial evidence dossier, segmentation and its validation, visual search implementation, tests, the submission audit, the timed Spanish pitch, paper corrections, the React navigation fix, and documentation. Claude Code (Anthropic) assisted with the dataset profiling, literature review, inference experiments, reconstruction scene builder, SVG and PNG renderer (including printable and illustrated layouts), glTF 3D exporter and viewer (including its playback, inspector and keyboard controls), the pipeline accuracy audit and corpus-wide validation, Prettier formatting setup, the final paper, bilingual pitch, speaker scripts and progress-log generator in `presentation/`, tests, and related documentation in `analysis/reconstruction/`, `visualization/quipu_renderer/`, `visualization/tests/`, `docs/research/`, and `docs/decisions/`. The team is responsible for reviewing and explaining these modules. Claude Code (Anthropic) also assisted with `analysis/export_api.py`, `analysis/export_metrics.py`, `visualization/serve.py`, their tests and fixtures, `visualization/evidence-viewer/`, and `docs/front-back-contract.md`. Claude Code also inventoried the team's branches, merged them, checked the reported findings against the code and committed outputs, and wrote and ran the Huánuco specificity study and its status note; the team reviews these before the pitch. Claude Code also assisted with the React port of the 3D viewer in `visualization/react-viewer/` and the narrated demo video in `visualization/demo-video/`.

OpenAI Codex also assisted with the SQLite-backed 3D catalog, catalog group overlays, source color display, full-record match previews, and their validation.

Project code is released under the [MIT License](LICENSE). Source materials retain their own licenses and the event's applicable [data-use conditions](docs/reference/event-rules.md#8-intellectual-property-data-and-openness). The repository's code license does not replace those conditions.

---

<div align="center">

**Follow the cords. Show the evidence.**

<sub>Global Quipu Hackathon 2026 · Cusco & online</sub>

</div>
