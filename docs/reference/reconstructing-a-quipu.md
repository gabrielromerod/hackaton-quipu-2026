# How to reconstruct a quipu

Open Quipu practical guide. Unofficial English translation prepared November 27, 2026.

[Original Spanish PDF](../../dataset/sources/guides/reconstructing-a-quipu.pdf) · [Source](https://hackatonquipu.com/recursos/guia-reconstruir-un-quipu.pdf)

## Page 1

Download Medium from Open Quipu and open [quipus.sqlite](../../dataset/raw/open-quipu/medium/quipus.sqlite). We will use QU0001 / KH0002 (AS001) to draw a schematic without assuming measurements absent from the database.

### 1. Find the record's cords

```sql
SELECT c.cord_id, c.parent_cord_id, c.okr_level,
       c.recorded_order, c.total_value, c.color_pattern,
       c.okr_classification, c.okr_group_id, c.group_spacing_cm
FROM quipu AS q
JOIN json_each(q.okr_ids) AS kh
JOIN cord AS c ON c.quipu_id = q.quipu_id
              AND c.record_index = CAST(kh.key AS INTEGER) + 1
WHERE q.quipu_id = 'QU0001' AND kh.value = 'KH0002'
ORDER BY c.okr_level, c.parent_cord_id, c.recorded_order, c.cord_id;
```

The query returns 31 cords: 14 at level 1, 16 at level 2, and 1 at level 3. Filtering by KH as well prevents mixing records that share a QU code.

### 2. Draw the primary cord and its branches

Draw the primary cord. Position level-one cords by `recorded_order`. Connect subsidiaries using `parent_cord_id`, ordering those with the same parent. In KH0002, cords #7 and #14 have classification T: they extend upward. Use total values and color codes as labels; an empty value is not zero.

Cord #2 has value 39. Its children have local orders #1 and #2 and values 2 and 1. In the illustration, # indicates order and bold type indicates value.

[Original page 1, including the diagram](../../dataset/sources/guides/images/reconstruction-1.png)

## Page 2

### 3. Separate the groups

`group_spacing_cm` copies `SPACING` from the OKR group and repeats it on its cords. Read it once per group, preserve recorded zeros, and leave empty fields unestimated.

```sql
SELECT okr_group_id, MIN(recorded_order) AS first_cord,
       MAX(recorded_order) AS last_cord, group_spacing_cm
FROM cord
WHERE quipu_id = 'QU0001' AND record_index = 1
  AND okr_level = 1 AND okr_group_id > 0
GROUP BY okr_group_id, group_spacing_cm
ORDER BY first_cord;
```

| OKR group | Level-one orders | Recorded SPACING |
| --------- | ---------------- | ---------------- |
| 1019850   | #1–#6            | 0 cm             |
| 1019851   | #7               | 6.5 cm           |
| 1019852   | #8–#13           | 0 cm             |
| 1019853   | #14              | 40 cm            |

In KH0002, mark 6.5 cm between #7 and the group starting at #8. The last group records 40 cm, but there is no following group in the record.

Check that each subsidiary has an identified parent before drawing its connection. Medium reconstructs structure; for cord lengths or knot positions, consult Large and distinguish missing measurements from recorded values.

Visual record of KH0002: Open Khipu Repository 2.1.0.

[Original page 2](../../dataset/sources/guides/images/reconstruction-2.png)
