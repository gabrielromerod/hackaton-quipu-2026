# Open Quipu Research Database

Open Quipu is a research database for citing, comparing, and reconstructing quipu records from Open Khipu Repository (OKR) 2.1.0. The three editions let researchers start with a flat table, work with the full curated inventory, or inspect the upstream records behind it.

## Choose an edition

| Edition | Best for | Contents | Downloads |
| --- | --- | --- | --- |
| **Small** | First queries, spreadsheets, and simple pattern comparisons | **37,526 level-one cords** with order, value, color, group ID, and recorded spacing, plus a one-column inventory of QU IDs. | [SQLite](https://github.com/open-quipu/quipus/raw/refs/heads/main/small/quipus.sqlite) · [Cords CSV](https://github.com/open-quipu/quipus/raw/refs/heads/main/small/cords.csv) · [Quipu IDs CSV](https://github.com/open-quipu/quipus/raw/refs/heads/main/small/quipus.csv) |
| **Medium** | Related cords, reconstruction, and research across the curated inventory | The canonical `quipu` and `cord` tables: **600 inventory entries and 52,706 cords** across all recorded levels. | [SQLite](https://github.com/open-quipu/quipus/raw/refs/heads/main/medium/quipus.sqlite) · [Quipus CSV](https://github.com/open-quipu/quipus/raw/refs/heads/main/medium/quipus.csv) · [Cords CSV](https://github.com/open-quipu/quipus/raw/refs/heads/main/medium/cords.csv) |
| **Large** | Auditing or working directly with source measurements and metadata | Medium plus every data table from both upstream SQLite files, the **702-entry KH registry**, and curation cross-references. | [SQLite](https://github.com/open-quipu/quipus/raw/refs/heads/main/large/quipus.sqlite) · [CSV tables](./large/csv/) |

In all three editions, **`quipu.quipu_id` is the primary key**. It uses `QU` followed by four digits, such as `QU0001`. The `cord` table uses `cord_id` as its row key and `quipu_id` to link each cord to its quipu. OKR identifiers such as `KH0002` remain available for source citation.

CSVs use UTF-8 with a BOM. An empty CSV cell can represent SQL `NULL` or a source empty string; use SQLite if you need to distinguish them. [SHA-256 checksums](./SHA256SUMS) cover all downloads.

## Small: your first query

Open `small/quipus.sqlite` with a SQLite viewer or `sqlite3 small/quipus.sqlite`. Here are the recorded orders, values, colors, and groups of the 14 level-one cords of `KH0002`:

```sql
SELECT recorded_order, total_value, color_pattern, okr_group_id, group_spacing_cm
FROM cord
WHERE okr_id = 'KH0002'
ORDER BY recorded_order, cord_id;
```

Small omits other cord levels and keeps rows with missing values. Filter by both `quipu_id` and `okr_id` to keep distinct records separate when comparing sequences. `group_spacing_cm` is the recorded spacing for the group, repeated on its cords; read it once per `okr_group_id` within the record.

## Medium: the research schema

Open `medium/quipus.sqlite`. This query joins the inventory to the cord table and identifies the record independently of its position in the quipu's list of OKR IDs:

```sql
SELECT c.recorded_order, c.total_value, c.color_pattern
FROM quipu AS q
JOIN json_each(q.okr_ids) AS kh
JOIN cord AS c
  ON c.quipu_id = q.quipu_id
 AND c.record_index = CAST(kh.key AS INTEGER) + 1
WHERE kh.value = 'KH0002' AND c.okr_level = 1
ORDER BY c.recorded_order, c.cord_id;
```

Remove the level filter to retrieve all 31 cords of `KH0002`, and use `parent_cord_id` to follow its branches. Medium retains inventory entries with no assignable cords. The [SQL schema](https://github.com/open-quipu/quipus-processing/blob/main/schema.sql) defines field types, keys, and constraints.

### `quipu` · one row per inventory entry

| Field | Meaning |
| --- | --- |
| `quipu_id` | Open Quipu inventory identifier; primary key. |
| `alias`, `museum`, `provenance` | Recorded alternate name, holding institution, and provenance. |
| `okr_ids` | Ordered JSON array of public OKR record identifiers. One QU entry can refer to more than one KH record. |
| `image_url` | Reference image URL, when available. |

### `cord` · one row per documented cord

| Field | Meaning |
| --- | --- |
| `cord_id` | Primary key; namespaced cord identifier from the source files. |
| `quipu_id`, `record_index` | Inventory entry and one-based index into its `okr_ids` array. |
| `recorded_order` | Source ordinal. For subsidiaries, compare ordinals among cords with the same parent. |
| `okr_level`, `parent_cord_id` | Source cord level and the ID of the related parent cord when resolved. |
| `total_value`, `value_status` | Derived sum of accepted knot contributions. Status: `available`, `no_knots`, `omitted_knots`, or `invalid_contribution`. An absent sum is not zero. |
| `color_pattern`, `color_status` | Recorded color expressions. Status: `complete`, `partial`, or `absent`. `\|` separates distinct expressions. |
| `okr_classification` | Cord classification recorded in the OKR, when available. |
| `okr_group_id`, `group_spacing_cm` | Source `CLUSTER_ID` and the referenced group's `SPACING`, in centimeters. Spacing is a group attribute repeated on its cords; read it once per group. A recorded zero remains zero. |

## Large: work with the source records

Large contains all 32 upstream tables (25 in `khipu.db` and 7 in `AS1-AS9.db`). Table names start with `okr_` or `as1_as9_` to keep the source files separate. Their columns and values are preserved, including knot positions, color intervals, physical measurements, original notes, and lookup codes. Source rows outside Medium's curated selection are also available. The copies preserve data, not the original indexes or constraints. Standalone spreadsheets, images, and other non-SQLite archival files remain in the [upstream OKR release](https://doi.org/10.5281/zenodo.18025748).

Source tables with a quipu association also expose `quipu_id` as a foreign key to the research inventory. The build uses a source row's `KHIPU_ID` where available and follows the source cord for knots and knot groups. If the source record is outside the inventory or cannot be assigned to a single QU entry, `quipu_id` is `NULL` and the original row stays available. Lookup tables keep their original identifiers.

| Additional table | Contents |
| --- | --- |
| `source_manifest` | Source file paths and SHA-256 hashes. |
| `source_record` | Cross-reference from assignable curated records to their file namespaces, numeric OKR IDs, and public KH codes. |
| `accepted_knot`, `accepted_color` | Curation inputs used for Medium's derived values and color patterns. |
| `okr_registry` | The complete published KH identifier registry. |

For example, `KH0002` is stored in the `as1_as9` supplement and maps to `QU0001`. Its source cord lengths and attachment positions can be queried directly by QU:

```sql
SELECT CORD_ID, CORD_LEVEL, CORD_LENGTH, ATTACH_POS
FROM as1_as9_cord
WHERE quipu_id = 'QU0001'
ORDER BY CORD_LEVEL, CORD_ORDINAL, CORD_ID;
```

## Provenance and citation

The measurements come from [Open Khipu Repository 2.1.0](https://doi.org/10.5281/zenodo.18025748) and its contributors. This edition uses the curatorial selection developed by Alejo Rojas for Ecosistema del Quipu. Image links point to [Khipu Field Guide](https://www.khipufieldguide.com/); the images are not distributed here.

When citing this database, include the [Open Quipu repository](https://github.com/open-quipu/quipus), the edition and Git commit used, and the upstream OKR DOI. The code and inputs needed to regenerate the editions are in [`open-quipu/quipus-processing`](https://github.com/open-quipu/quipus-processing).

Licensed under [MIT](./LICENSE). The [original OKR license notice](./LICENSE-OKR.txt) is retained.
