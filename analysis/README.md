# Analysis workspace

This workspace audits the three Open Quipu editions, evaluates Huánuco rules on Medium, compares documentary evidence with recorded cords, and produces reconstruction scenes and visual search data. The [specificity study](#huánuco-specificity-study-huanuco_specificitypy) re-implements the pair rule on its own and tests whether the signal is specific to Huánuco.

Before implementing an experiment, identify its primary research question, input revision, expected output, assumptions, and validation procedure. Consult the [reference model](../docs/reference/huanuco-model.md) and [dataset guide](../dataset/README.md).

Read immutable inputs from `dataset/raw/open-quipu/`. Write derived outputs to `dataset/processed/`, with parameters, random seeds, source identifiers, and reproduction commands. Document any consumer-facing schema in the [data contract](../docs/data-contract.md).

Add source modules, notebooks, tests, and a workspace dependency manifest only as they become necessary. Keep reusable research logic in modules and use notebooks for exploration and explanation. When adding the first implementation, document exact environment setup, run, and validation commands here.

## Huánuco specificity study (`huanuco_specificity.py`)

Asks whether the pair signal reported on branch `quipu-evidence-handoff` is specific to the Huánuco proportions or is
generic balance. Self-contained: it reads the Medium edition, takes groups from the catalog (`okr_group_id`, never
inferred), re-implements the pair rule and checks that it reproduces the team's published counts. Results and their
limits: [status note](../docs/research/2026-11-28-analysis-status-and-specificity.md).

Requirements: Python 3.10 or later, standard library only (verified with Python 3.14.4). From the repository root:

```sh
python3 analysis/huanuco_specificity.py     # 9,999 shuffles, seed 1552, about 95 s -> dataset/processed/huanuco-specificity.json
python3 -m unittest discover -s analysis -p "test_huanuco_specificity.py"
```

## Visual reconstruction (`reconstruction/`)

Builds provenance-labeled `quipu-scene/0.2` JSON files from the Large edition. Rationale: [research note](../docs/research/2026-11-27-quipu-visual-reconstruction.md) and [decision](../docs/decisions/2026-11-27-procedural-quipu-reconstruction.md). The pipeline was audited against the source on 2026-11-28: [report](../docs/research/2026-11-28-quipu-pipeline-audit.md).

Requirements: Python 3.10 or later with the standard library only (verified with Python 3.14.4). No install step. Run from the repository root:

```sh
python3 analysis/reconstruction/profile_corpus.py         # dataset profile -> dataset/processed/reconstruction/profile.json
python3 analysis/reconstruction/experiments.py            # inference-rule experiments E1–E4 -> experiments.json
python3 analysis/reconstruction/build_scene.py QU0001 KH0002   # scene -> dataset/processed/reconstruction/scenes/
python3 analysis/reconstruction/validate_corpus.py         # every record, source to 3D -> validation.json (about 90 s)
python3 -m unittest discover -s analysis/reconstruction -p 'test_*.py'
```

| Module                      | Role                                                                                                                                  |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `corpus.py`                 | Read-only connections, repository-relative paths, namespace-to-table mapping. Set `OPEN_QUIPU_DIR` to use another copy of the corpus. |
| `colors.py`                 | Parses Ascher color expressions and resolves them against `okr_ascher_color_dc`                                                       |
| `profile_corpus.py`         | Edition comparison, field completeness, fidelity tiers                                                                                |
| `experiments.py`            | Deterministic validation of layout and imputation rules                                                                               |
| `build_scene.py`            | Record-to-scene producer; raises `RecordNotFound` for an unknown or empty record                                                      |
| `validate_corpus.py`        | Corpus-wide check: cords, values and knots against the source, scene validity, 3D draw ranges, coverage counts and timings            |
| `test_reconstruction.py`    | Regression tests against the organizers' KH0002 example                                                                               |
| `test_pipeline_fidelity.py` | Five records checked against independent SQL; knot reading, color bands, scene validation, scene-to-model consistency                 |

## API export (`export_api.py`)

Also writes `metrics.json` through `export_metrics.py`. Splits `dataset/processed/visual-search.json` into the small versioned files the front end reads (`dataset/processed/api/v1/`). It copies results and applies no rule. Contract: [front-back-contract.md](../docs/front-back-contract.md).

```sh
python3 analysis/export_api.py
python3 -m unittest discover -s analysis -p 'test_export_api.py'
```

## Huánuco visual search

Run from the repository root. The corpus preparation and visualization build use the standard library. Use the [segmentation environment](../docs/refined-segmentation.md#show-and-reproduce) for the default boundary proposal step. The completed run used Python 3.14.

```sh
python analysis/run.py --permutations 999 --seed 1549
python analysis/audit_pair_matches.py
python analysis/nested_totals.py
python analysis/archive_retrieval.py
python analysis/branch_similarity.py
python analysis/documentary_patterns.py
python analysis/color_contrast.py
python analysis/closure_study.py
python analysis/rank_experiment.py
python analysis/ensemble_segmentation.py
python -m unittest discover -s analysis -v
python visualization/build.py
```

The first command writes `dataset/processed/findings.json` and `dataset/processed/visual-search.json`. The audit writes `pair-audit.json` with the two follow-up cases. The final command builds an offline HTML file. Read the [results and demo script](../docs/visual-search-findings.md), [pair-rule audit](../docs/pair-rule-audit.md), and [data contract](../docs/data-contract.md).

The archive benchmark writes ranked published pairs and their cord alignments to `archive-retrieval.json`. See the [Incahuasi validation](../docs/incahuasi-sequence-validation.md).

The documentary comparison writes `documentary-patterns.json`. To audit the public paper recitations, run `python analysis/paper_khipus.py dataset/processed/recitation-cache --download` once and repeat without `--download` to reproduce from the cache. The [documentary research report](../docs/documentary-research.md) describes provenance, comparisons, and controls.

The minimum palette study writes `color-contrast.json` for the optional display mode. See [color contrast](../docs/color-contrast.md) for the definitions, the order control, and the distinction between display colors and recorded color components.

The nested totals study uses the pair audit to identify the published Pachacamac grouping. It writes `nested-totals.json` with the Huánuco comparison, conditional values and ranges, and the published alignment checked against the pinned Puruchuco records. [Method and examples](../docs/nested-totals.md)

The closure and ranking studies write `closure-study.json` and `rank-experiment.json`. The former compares opening and ending color motifs against within-record shuffles. The latter evaluates a fixed blend and a training-selected blend on held-out simulated matches. [Results and benchmark scope](../docs/ranking-and-closure.md)

After building the recitation cache, run `python analysis/documentary_crosswalk.py` to produce the text-and-object comparison for the viewer. It stores recitation hashes and line locators, selected evidence on units and names, and portable archive statistics. [Documentary crosswalk](../docs/documentary-crosswalk.md)

Run `python analysis/segmentation.py` after the primary corpus build to compare boundary detection methods and expose their held-out predictions. [Automatic segmentation validation](../docs/segmentation-validation.md)

The optional refined segmentation experiment uses scikit-learn for boosted trees and grouped cross-validation. It adds source cord and knot features and writes `refined-segmentation.json`. [Dependency setup and results](../docs/refined-segmentation.md)

With the same environment, run `python analysis/context_segmentation.py --cross-calibrate` to compare the held-out four-model ensemble and generate its viewer overlays. Run without the flag to reproduce the wider-context comparison. [Cross-calibration results](../docs/refined-segmentation.md#cross-calibration-and-how-much-segmentation-is-needed)

Run `python analysis/stack_segmentation.py` with the [optional XGBoost dependency](../docs/refined-segmentation.md#show-and-reproduce) to reproduce the nested comparison of six expert signals and confidence tiers. It verifies the existing ensemble's input hash and writes `stacked-segmentation.json`. [Stacking benchmark](../docs/refined-segmentation.md#stacked-expert-scores-and-decision-tiers)

Run `python analysis/ensemble_segmentation.py` to generate the viewer's default boundary proposals. It exports the learned-weight and review overlays, Huánuco pair evidence, and the comparison with equal weights and earlier models. [Specialist comparison and reproduction](../docs/refined-segmentation.md#fourteen-specialists-and-learned-weights)
