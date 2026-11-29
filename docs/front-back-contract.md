# Front-end and back-end contract (proposal)

Status: **exporter implemented 2026-11-28** (`analysis/export_api.py`, tested with `analysis/test_export_api.py`). The input it reads, `dataset/processed/visual-search.json`, is produced by `python analysis/run.py` on branch `origin/quipu-evidence-handoff`, which is not yet merged into `main`. Proposed and not yet produced: the catalog fields `closing_echo`, `rank` and `rank_signals`. The field names below are copied from the real output of `python analysis/run.py` on branch `origin/quipu-evidence-handoff` (observed 2026-11-28, Open Quipu revision `00f56d77fd021ead55177dd046c34340638c2609`). Once accepted, this document replaces the visual-search part of [data-contract.md](data-contract.md).

## Principle

The two sides never import each other. The back end (analysis) writes versioned JSON files. The front end (visualization, for example React) only reads them. A static folder is enough; no live server is required because every result is computed beforehand.

```
analysis/ --writes--> dataset/processed/api/v1/  --read by--> visualization/ (React)
```

The existing `visual-search.json` is 19.8 MB because it embeds every cord of every record. A browser should not load it whole, so the back end must split it. This split is the main new piece of work.

## Files

All under `dataset/processed/api/v1/`, UTF-8 JSON, ignored by Git. `null` means unavailable, never zero.

| File                        | Size (estimated)                                          | Contents                                                                                                                                                                                                       |
| --------------------------- | --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `manifest.json`             | tiny                                                      | `schema_version` (integer), `revision`, `okr_version`, `generated_by` (command), `seed`, `permutations`, `palette` (Ascher code to name and hex), file list with SHA-256, `default_record`, `reference_record` |
| `catalog.json`              | about 0.28 MB (measured)                                  | One summary row per record (606 rows), used for lists, search and filters                                                                                                                                      |
| `records/<QU>_<index>.json` | 0.4 KB to 0.7 MB, median 17 KB (measured, without scenes) | Full evidence for one record. Key `QU0448:1` becomes `QU0448_1.json`                                                                                                                                           |
| `findings.json`             | 80 KB                                                     | Controls and corpus diagnostics (null models, p-values, audit). Read-only display                                                                                                                              |
| `metrics.json`              | small                                                     | Each tested rule next to its control, with `verdict` and `exceeds_null` (see below)                                                                                                                            |
| `scenes/<QU>_<KH>.json`     | 40 KB and up                                              | Existing `quipu-scene/0.1`, for drawing. Unchanged                                                                                                                                                             |

Order of loading in the front end: `manifest.json`, then `catalog.json`, then one record file on demand, then its scene on demand.

## `catalog.json`

Array of objects. Fields (existing names from `summary()` in `analysis/run.py`):

| Field                                                  | Type           | Meaning                                                                                             |
| ------------------------------------------------------ | -------------- | --------------------------------------------------------------------------------------------------- |
| `key`                                                  | string         | `QU:record_index`, the primary key everywhere                                                       |
| `quipu_id`, `okr_id`, `alias`, `provenance`, `source`  | string or null | Source identifiers. The modern reference is `QU1001:1`, `okr_id: null`, `source: "event-reference"` |
| `cord_count`, `pendants`, `group_count`                | integer        | Counts of all cords, level-one cords and group runs                                                 |
| `missing_values`, `uncertain_colors`                   | integer        | Level-one cords with no numeric value, and with absent or partial color                             |
| `pair_count`, `full_count`                             | integer        | Windows with status `match`                                                                         |
| `pair_incomplete`, `pair_ruled_out`, `full_incomplete` | integer        | Windows that could not be evaluated, or were excluded by a bound                                    |

Proposed addition (not yet produced): per-record `rank` and `rank_signals` from `rank-experiment.json`. `has_scene` (boolean) is already exported.

Ordering: by `key`. Sorting for display belongs to the front end.

## `records/<key>.json`

| Field                                           | Meaning                                                                                                                                                                                                                                                                                                                                                 |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| everything in the catalog row                   | Same names and types                                                                                                                                                                                                                                                                                                                                    |
| `museum`, `image_url`, `okr_id`, `record_index` | Source record metadata                                                                                                                                                                                                                                                                                                                                  |
| `groups[]`                                      | Ordered contiguous level-one runs. `index` (zero based), `number` (one based), `source_group_id`, `first_order`, `last_order`, `cord_ids` (authoritative order), `size`, `known_values`, `observed_sum`, `total` (null if any value is missing), `complete_colors`, `color_diversity`, `spacing_status`, `spacing_cm` (read once per group), `issues[]` |
| `cords[]`                                       | `cord_id`, `recorded_order`, `total_value`, `value_status`, `color_pattern`, `color_status`, `okr_level`, `parent_cord_id`, `okr_classification`, `okr_group_id`, `group_spacing_cm`, optional `source_measurement`                                                                                                                                     |
| `pair_windows[]`                                | `groups` (indexes into `groups[]`), `status`, `totals`, `first_share`, `error`, `share_bound`, `boundary_color_change`, `profiles[]`                                                                                                                                                                                                                    |
| `full_windows[]`                                | `groups`, `status`, `totals`, `state_total`, `local_total`, `profile_errors`, `profiles[]`                                                                                                                                                                                                                                                              |
| `neighbors[]`                                   | Up to five: `record`, `score`, `terms` (feature, contribution)                                                                                                                                                                                                                                                                                          |

Enumerations the front end must handle (unknown values must be shown as-is, never crash):

- `value_status`: `available`, `no_knots`, `omitted_knots`, `invalid_contribution`
- `color_status`: `complete`, `partial`, `absent`
- `spacing_status`: `available`, `unavailable`, `conflict`, `illustrative`, `not_applicable`
- window `status`: `match`, `incomplete`, `outside_tolerance`, `below_minimum` (pairs only), `ruled_out_incomplete` (pairs only)
- group `issues`: `missing_group`, `fragmented_group`, `tied_order`, `order_gap_inside_group`

Proposed addition: `evidence[]`, one flat list the interface can highlight directly, so the front end never recomputes a rule:

```json
{
  "rule": "pair",
  "status": "match",
  "cord_ids": ["okr:cord:3046350", "okr:cord:3046351"],
  "group_indexes": [4, 5],
  "summary": "70 and 61, first share 53.44%",
  "missing_cord_ids": []
}
```

## `metrics.json`

Produced by `analysis/export_metrics.py` from `findings.json` and, when present, `documentary-patterns.json`, `archive-retrieval.json` `closure-study.json`, `rank-experiment.json` and `segmentation.json`. Nothing is recomputed. `experiments[]` entries have `id`, `role` (`method` or `control`), `kind` (`null_comparison`, `rank_check`, `retrieval`, `benchmark` or `benchmark_f1`) and, for a null comparison, `observed`, `null` (`mean`, `low`, `high`, `minimum`, `maximum`; low and high are the 2.5th and 97.5th percentiles), `p_upper` and `exceeds_null`. Methods carry `verdict`: `works`, `partial`, `fails` or `not_evaluable`. The rules that assign a verdict are listed in `verdict_rules` and in the module, so they can be audited. A verdict says whether a rule behaved as a pattern detector, never what a quipu means. Experiments present on 2026-11-28: `pair_huanuco`, `balance_50` and `asymmetric_70` (controls), `full_template`, `color_groups`, `santa_fourth_position`, `huanuco_extractor_order`, `closing_echo` (variant `singleton_end` of the closure study), `rank_synthetic`, `segmentation`, `incahuasi_pairs`, `color_retrieval`. UI wording for each lives in the front end (`js/copy.js`); the numbers come from this file.

`evidence[]` rows in a record now also carry `totals`, `first_share`, `state_total` and `local_total` (null when not applicable), so the interface composes its own text. `summary` stays as an English convenience string and is not shown.

## 3D pages

Not a file of the export. Upward cords (`direction: up`) are omitted unless `top=1` is added. `visualization/serve.py` answers `GET /render3d?key=<QU:n>` with a standalone HTML page, highlighting the cords of the record's matching windows (`evidence[]`, `group_indexes` converted to recorded-order ranges). Status codes: 400 invalid key, 404 record not exported, 413 more than 1,200 cords (add `force=1`), 422 record without a KH identifier, 500 scene build failure. A front end hosted without this server cannot show 3D.

## Semantics the front end must keep

- A missing value is **not zero**. Show `?` for a missing value and `–` for a cord with no knots.
- `group_spacing_cm` and `spacing_cm` are one value per group, not per cord.
- Say "compatible with the Huánuco pair rule", not "decoded" or "translated". A match is a compatible structure.
- Keep QU and KH identifiers visible so every result can be traced to its source record.
- Preserve conflicting source statements. Do not correct 580 to 700 for the Huánuco reference.

## Responsibility split

| Back end (analysis)                                           | Front end (visualization)                                    |
| ------------------------------------------------------------- | ------------------------------------------------------------ |
| Segmentation into groups, sums, windows, null models, ranking | Lists, filters, sorting, drawing, highlighting, explanations |
| Statuses and enumerations                                     | Display of each status, including unknown ones               |
| `evidence[]` and the files above                              | Reading them without recomputing a rule                      |
| Versioning and the checksum manifest                          | Refusing a `schema_version` it does not know                 |
| Parameters, seed, command                                     | Showing parameters next to every result                      |

## How to produce and check the files

```sh
python analysis/export_api.py                       # reads dataset/processed/visual-search.json
python analysis/export_api.py --input analysis/fixtures/visual-search-sample.json --output <folder>
python -m unittest discover -s analysis
```

The exporter validates its own output (checksums, unknown cord IDs, group indexes) and fails without replacing the previous export. It refuses to write into a folder that is not a previous export. `analysis/fixtures/visual-search-sample.json` holds two records, `QU1001:1` and `QU0448:1`, taken from a run with 19 permutations, so its `findings` are not publishable numbers. Observed on 2026-11-28 with the full run (999 permutations, seed 1549): 606 records exported in about 6 s, 23 MB in total; 346 pair matches in 131 records, which is the 344 matches in 130 archaeological records of the [visual search findings](https://github.com/gabrielromerod/hackaton-quipu-2026/tree/quipu-evidence-handoff) plus the modern reference.

## What is still needed

1. **Exporter (back end):** `analysis/export_api.py`, which reads the existing result and writes the files above. It is a few dozen lines and does not change any scoring.
2. **Contract test (back end):** checks that every record file has the required fields and types, that every `groups[].cord_ids` entry exists in `cords[]`, and that the manifest hashes match. A change to a field must update this test, this document and the front end together.
3. **Two fixtures (both):** `QU1001:1` (the reference with the 580 discrepancy) and `QU0448:1` (KH0463, a pair match with a missing value). The front end builds against these before the real run exists.
4. **Serving (front end):** copy or link `dataset/processed/api/v1/` into the front end's static folder, or run `python -m http.server` from `dataset/processed/`. No CORS setup is needed for same-origin static files.
5. **Decision record:** [Spanish, dependency-free viewer](decisions/2026-11-28-spanish-evidence-viewer.md). A React front end would need its own record.
6. **Data check:** before any public deployment, check the [data-use conditions](reference/event-rules.md#8-intellectual-property-data-and-openness). Record files contain corpus rows.

## Open questions

- Is the ranking (`rank-experiment.json` on the handoff branch) part of the demo? If so, its fields join the catalog row.
- Does the front end draw with the Python renderer (SVG and glTF files) or in the browser (for example Three.js from the `.glb`)? The first needs `renders/` files in the contract, and the second only the scene.
- The closing-echo test now comes from the closure study on the merged branch; `analysis/closing_echo.py` from an earlier draft is not in this repository.
