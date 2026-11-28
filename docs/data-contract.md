# Analysis-to-visualization data contract

Status: one schema implemented (`quipu-scene/0.1`, below); other outputs follow the conventions in this section.

Analysis owns the derivation of results. Visualization owns their presentation. Before connecting them, document each output's filename, format, schema version, field names and types, null semantics, units, identifier relationships, and ordering.

Every reproducible result must identify its source edition and revision, research question, filtering and scoring parameters, random seed when applicable, and generation command. Keep original QU identifiers, KH record identifiers, and cord identifiers where relevant. Explicitly describe record boundaries and hierarchical relationships.

Schema changes must update the producer, consumer, examples, validation, and this document together. Keep generated data in `dataset/processed/`; do not commit restricted source data through a derived output. Introduce only the fields actually needed by the implementation.

## `quipu-scene/0.1`

Status: implemented 2026-11-27. Producer: [`analysis/reconstruction/build_scene.py`](../analysis/reconstruction/build_scene.py). Consumer: [`visualization/quipu-renderer/render_svg.py`](../visualization/quipu-renderer/render_svg.py). Rationale: [research note](research/2026-11-27-quipu-visual-reconstruction.md).

One UTF-8 JSON file per QU/KH record, written to `dataset/processed/reconstruction/scenes/<QU>_<KH>.json` (ignored by Git). Lengths and positions are in centimetres. `null` means not recorded, never zero.

| Field | Type | Meaning |
| --- | --- | --- |
| `schema_version`, `corpus_revision`, `generated_by` | string | Contract version, Open Quipu commit, reproduction command |
| `record` | object | `quipu_id`, `okr_id`, `record_index`, `alias`, `museum`, `provenance`, `image_url`, `source_namespace` (`okr` or `as1_as9`) |
| `primary_cord` | object | `length_cm`, `length_source` (`recorded` or `extent_of_groups`) |
| `groups[]` | array | Groups attached to the primary cord, in source `ORDINAL` order: `group_id`, `ordinal`, `cord_count`, `first_order`, `last_order`, `start_cm`, `end_cm`, `position_source` (`recorded` or `ordinal_fallback`), `spacing_after_cm` (recorded `SPACING`, read once per group) |
| `cords[]` | array | One per Medium cord, ordered by level, parent and `recorded_order` |
| `cords[].cord_id`, `parent_cord_id`, `level`, `order`, `classification`, `group_id` | | Copied from Medium |
| `cords[].direction` | `up` or `down` | `up` when classification is `T` or level is negative |
| `cords[].value`, `value_status` | int or null, string | Copied; never imputed |
| `cords[].color` | object | `expression`, `status`, `resolved`, `intervals[]` with `mode` (`solid`, `mottled`, `barber_pole`, `other`) and `components[]` (`code`, `hex` or null, `description`) |
| `cords[].attachment` | object | `side` (`R`, `V`, `H` or null), `position_cm` (on the primary cord for roots, on the parent for subsidiaries), `position_source` (`recorded`, `interpolated_in_group`, `group_start`, `ordinal_fallback`) |
| `cords[].length_cm`, `length_source` | number, string | `recorded`, `imputed_group_median`, `imputed_record_median`, `imputed_global_median` |
| `cords[].twist` | `S`, `Z` or null | Cord ply direction |
| `cords[].knots[]` | array | `type`, `direction` (S/Z or null), `turns`, `value_type`, `cluster_id`, `position_cm` (from the attachment point), `position_source` (`recorded`, `spread_in_cluster`, `missing`) |
| `cords[].sum_check` | object or null | `children_sum`, `equals_value` (null when not evaluable). Diagnostic only |
| `provenance_counts` | object | Counts of each source label in the record |
| `conventions` | object | Drawing constants used for inferred quantities |
