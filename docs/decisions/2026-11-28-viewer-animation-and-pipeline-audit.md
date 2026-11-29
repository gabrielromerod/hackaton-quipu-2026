# Viewer animation and pipeline accuracy audit

Date: 2026-11-28. Status: accepted. Full report: [pipeline and viewer audit](../research/2026-11-28-quipu-pipeline-audit.md).

## Context

The 3D viewer showed a finished model only: no way to follow a quipu cord by cord, and clicking a cord gave its record but not its knots. An audit of the pipeline against the Open Quipu Large SQLite tables found source observations that the scene builder read but dropped (color ranges along a cord, how a cord ends, the primary cord's color and ply). It also found knot rules that drew some knots wrongly: long knots in a place above units, and long knots without a recorded turn count.

## Decision

1. **Scene schema `quipu-scene/0.2`, additive.** The builder now also writes the recorded color range of each interval, the cord termination with a `length_is_minimum` flag for broken and cut cords, the primary cord's color and ply, and each knot's source `KNOT_ID`, type label, axis and cluster ordinal. One 0.1 value changes: a subsidiary of a top cord now points `up` like its ancestor (13 cords in 9 records); 0.1 drew it hanging down through the top cord. The renderer accepts both versions. Contract: [data contract](../data-contract.md#quipu-scene02).
2. **One knot-reading module.** `visualization/quipu_renderer/knots.py` decides a knot's decimal place and its drawn turns for every output. A place is given only when `value_type / turns` is a power of ten, and is otherwise left unknown. Turns come from the record, or from the value (1–9) for a long knot without recorded turns, and the source is labelled.
3. **Color bands.** The 3D model and the illustrated drawing color each cord along its recorded ranges. Without complete ranges they split the cord evenly and say so. `measured`, `schematic` and the print layouts still draw the first color, and their footer says so.
4. **Animated viewer, no new dependency.** The playback model (`web/timeline.js`) is a small UMD module tested with Node's built-in `node:test`. Animation uses the existing glTF primitives through `setDrawRange`, so there is no second geometry, and the page renders on demand. The inspector panel, the cord list, the timeline and the 3D selection share one state.
5. **Corpus-wide validation as a script.** `analysis/reconstruction/validate_corpus.py` checks every record from source to 3D draw ranges and writes `dataset/processed/reconstruction/validation.json`.

## Tradeoffs

- **Additive schema:** 0.2 avoids breaking 0.1 consumers but leaves `cords[].knots[].turns` meaning "recorded turns". Drawn turns are derived in the renderer, not stored.
- **Draw-range animation:** it is cheap and exact, but it reveals vertices in buffer order. Loops are emitted before the tube so a subsidiary's tie appears first. A knot appears whole, not wrap by wrap.
- **Even split when ranges are missing:** this shows that a cord changes color without inventing where. The band is labelled `even_split` in the model, the panel and the drawing.
- **Broken and cut ends:** these are drawn blunt, without the taper of a finished end. Their recorded length is still used in median length imputation. This is not changed here, because it would alter imputed lengths that existing experiments report.

## Validation

All results are from 2026-11-28 on corpus revision `00f56d77`. Commands are in the report.

- **Corpus check:** 588 records, 0 failures, 17 records without cords listed; 82.5 s.
- **Tests:** 45 Python tests and 7 Node tests pass.
- **Scenes:** across all 588 scenes, the 0.1 fields match the 0.1 builder's output except the 13 `direction` values above.
- **2D outputs:** compared against the committed renderer for every record and layout. Each difference is explained in the report.
- **Browser:** QU0001/KH0002, QU0130/KH0133 and QU0080/KH0083 were checked for playback, selection, keyboard use, mobile and tablet widths, and frame times.

## Affected documents

- [Data contract](../data-contract.md)
- [Visualization README](../../visualization/README.md)
- [Analysis README](../../analysis/README.md)
- [Documentation index](../README.md)
- [Root README](../../README.md) (AI-use declaration)
