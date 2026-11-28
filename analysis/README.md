# Analysis workspace

Own data preparation, model comparison, candidate ranking, and validation here. The first implemented module is visual reconstruction; model comparison and ranking are not implemented yet.

Before implementing an experiment, identify its primary research question, input revision, expected output, assumptions, and validation procedure. Consult the [reference model](../docs/reference/huanuco-model.md) and [dataset guide](../dataset/README.md).

Read immutable inputs from `dataset/raw/open-quipu/`. Write derived outputs to `dataset/processed/`, with parameters, random seeds, source identifiers, and reproduction commands. Document any consumer-facing schema in the [data contract](../docs/data-contract.md).

Add source modules, notebooks, tests, and a workspace dependency manifest only as they become necessary. Keep reusable research logic in modules and use notebooks for exploration and explanation. When adding the first implementation, document exact environment setup, run, and validation commands here.

## Visual reconstruction (`reconstruction/`)

Builds provenance-labeled `quipu-scene/0.1` JSON files from the Large edition. Rationale: [research note](../docs/research/2026-11-27-quipu-visual-reconstruction.md) and [decision](../docs/decisions/2026-11-27-procedural-quipu-reconstruction.md).

Requirements: Python 3.10 or later with the standard library only (verified with Python 3.14.4). No install step. Run from the repository root:

```sh
python3 analysis/reconstruction/profile_corpus.py         # dataset profile -> dataset/processed/reconstruction/profile.json
python3 analysis/reconstruction/experiments.py            # inference-rule experiments E1–E4 -> experiments.json
python3 analysis/reconstruction/build_scene.py QU0001 KH0002   # scene -> dataset/processed/reconstruction/scenes/
python3 -m unittest discover -s analysis/reconstruction -p 'test_*.py'
```

| Module                   | Role                                                                                                                                  |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| `corpus.py`              | Read-only connections, repository-relative paths, namespace-to-table mapping. Set `OPEN_QUIPU_DIR` to use another copy of the corpus. |
| `colors.py`              | Parses Ascher color expressions and resolves them against `okr_ascher_color_dc`                                                       |
| `profile_corpus.py`      | Edition comparison, field completeness, fidelity tiers                                                                                |
| `experiments.py`         | Deterministic validation of layout and imputation rules                                                                               |
| `build_scene.py`         | Record-to-scene producer                                                                                                              |
| `test_reconstruction.py` | Regression tests against the organizers' KH0002 example                                                                               |

## API export (`export_api.py`)

Also writes `metrics.json` through `export_metrics.py`. Splits `dataset/processed/visual-search.json` into the small versioned files the front end reads (`dataset/processed/api/v1/`). It copies results and applies no rule. Contract: [front-back-contract.md](../docs/front-back-contract.md).

```sh
python3 analysis/export_api.py
python3 -m unittest discover -s analysis -p 'test_export_api.py'
```
