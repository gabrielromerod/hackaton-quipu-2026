# Resources

Source: [official resource section](https://hackatonquipu.com/bases#recursos), captured November 27, 2026. Unofficial English translation with local file links. Download links refer to Open Quipu commit `00f56d77fd021ead55177dd046c34340638c2609`.

Explore the challenge corpus with Open Quipu. Start with Small to look for patterns, or use Medium to reconstruct the branches of a quipu.

## Small

37,526 level-one cords in a simple table, with order, value, color, and recorded group spacing.

- [Small SQLite](../../dataset/raw/open-quipu/small/quipus.sqlite): All tables in this edition in one file for SQL queries.
- [Small: cords CSV](../../dataset/raw/open-quipu/small/cords.csv): One row per cord. Open it in a spreadsheet or notebook.
- [Small: quipus CSV](../../dataset/raw/open-quipu/small/quipus.csv): List of QU identifiers, without cord rows.

## Medium

600 inventory records and 52,706 cords. Includes subsidiaries, links, and spacing for reconstructing quipus.

- [Medium SQLite](../../dataset/raw/open-quipu/medium/quipus.sqlite): All tables in this edition in one file for SQL queries.
- [Medium: cords CSV](../../dataset/raw/open-quipu/medium/cords.csv): One row per cord. Open it in a spreadsheet or notebook.
- [Medium: quipus CSV](../../dataset/raw/open-quipu/medium/quipus.csv): One row per quipu, with KH codes and inventory information.

## Large

Includes Medium, original OKR tables, and the KH registry. Use it to inspect measurements and compare sources.

- [Large SQLite](../../dataset/raw/open-quipu/large/quipus.sqlite): All tables in this edition in one file for SQL queries.
- [CSV tables](../../dataset/raw/open-quipu/large/csv/): One file per table, including knots, colors, and source measurements.

## Guides and documentation

- **How to reconstruct a quipu:** [English Markdown](reconstructing-a-quipu.md), [local original PDF](../../dataset/sources/guides/reconstructing-a-quipu.pdf), [source PDF](https://hackatonquipu.com/recursos/guia-reconstruir-un-quipu.pdf). A practical guide to drawing cords, branches, and groups from SQLite, using KH0002 as an example.
- **Huánuco Quipu, by Alejo Rojas:** [English Markdown](huanuco-quipu.md), [local original PDF](../../dataset/sources/guides/huanuco-quipu.pdf), [source PDF](https://hackatonquipu.com/recursos/huanuco/presentation.pdf). Eight slides about the 1549 inspection, the services described, and their representation in the reconstruction.
- [open-quipu/quipus on GitHub](https://github.com/open-quipu/quipus): Repository with published files, schema, and sample queries. The [upstream README](../../dataset/raw/open-quipu/README.md) is also available locally.

All three editions include recorded group spacing in `group_spacing_cm`. Read it once per group; an empty field does not mean zero.

Open Quipu files are under the MIT license and are based on [Open Khipu Repository 2.1.0](https://doi.org/10.5281/zenodo.18025748). For participation in the challenge, consult [section 8 of the rules](event-rules.md#8-intellectual-property-data-and-openness).

[Read the model guide](huanuco-model.md) · [Huánuco reference-record data](https://hackatonquipu.com/bases#ficha-huanuco)

## Your first query

Use Small in CSV or SQLite. In CSV, filter QU0291 / KH0304 and sort by `recorded_order` and `cord_id`. In SQLite, run this query to view the first eight cords of Puruchuco:

```sql
SELECT recorded_order, color_pattern, total_value,
       okr_group_id, group_spacing_cm
FROM cord
WHERE quipu_id = 'QU0291' AND okr_id = 'KH0304'
ORDER BY recorded_order, cord_id
LIMIT 8;
```

The first cord has value 1. The second is empty: do not count it as zero. Preserve order within each KH record. Use Medium to follow parent and subsidiary cords, or Large to inspect original measurements.

In your demo, show what you evaluated, what matched, and what could not be evaluated. This record helps you learn to read the data; it is not presented here as a match for Huánuco.

## Supplementary references

Use these to consult an individual record or compare records. To compare challenge results, start with the official corpus above.

- [Khipu Field Guide](https://www.khipufieldguide.com/databook/excel_khipus/): Excel records for individual quipus.
- [Ascher Databooks, Cornell](https://courses.cit.cornell.edu/quipu/): Original descriptions, codes, and photographs.
- [Khipu Database Project, Harvard](https://web.archive.org/web/20200205073605/http:/khipukamayuq.fas.harvard.edu/Khipu-Data-Tables.html): Historical archive of records by Urton and collaborators.
- [Open Khipu Repository, Issue #1](https://github.com/khipulab/open-khipu-repository/issues/1): Discussion of recovered historical records and alternative measurements. This is not another version of the challenge dataset.
