# Procedural, provenance-labeled quipu reconstruction

Date: 2026-11-27. Status: current.

## Context

The team needs an automated, reproducible visual reconstruction of quipu records from the Open Quipu corpus. The alternatives were procedural 2D drawing, procedural 3D, generative image models, statistical or constraint-based imputation, and computer vision on reference photographs. The evidence is in the [research note](../research/2026-11-27-quipu-visual-reconstruction.md).

## Decision

- Build a JSON scene per QU/KH record from the Large edition. Label every geometric quantity with its provenance. Never impute values or colors.
- Render the scene deterministically to SVG, with Python's standard library only, in measured and schematic layouts.
- Choose inference rules by experiment: group positions come from recorded group extents, and missing lengths use the group median (experiment E3).
- Treat within-group interpolation and knot spreading as labeled drawing conventions, because the corpus cannot validate them (experiment E2).
- Do not use diffusion images or photo-based computer vision as reconstructions.
- Allow 3D and hypothesis overlays later, only as consumers of the same scene.

Addendum, 2026-11-27: the 3D consumer is implemented as a glTF 2.0 exporter (standard library) with an optional Three.js r147 viewer. Cords are straight and have a constant radius; the visualization README gives the reasons.

Addendum, 2026-11-28: the team asked for a presentation view in which a whole quipu is readable and in which cords named by the data analysts as similar can be colored. The 3D exporter now has two layouts.

- **Expanded (default):** every cord, subsidiaries included, gets its own evenly spaced column in recorded order, with a gap between groups. Cords are thicker and sway gently.
- **Measured:** the earlier layout, kept for checking recorded spacing.

Tradeoff: in the expanded layout horizontal spacing is not to scale, and both the viewer and glTF `extras` say so. Cord lengths and knot distances stay exact, because they are measured along the curved path; a test checks this for both layouts. The viewer adds similarity sets, color by group or level, labels, and zoom toward the pointer. Similarity sets are inputs typed by analysts; the viewer computes no similarity.

Addendum, 2026-11-28 (later): the renderer became the `visualization/quipu_renderer/` package with one public class, `Quipu(scene, quality=...)`. It has `svg()`, `glb()`, `html()` and `save()` methods and a command line. It has ten files: the class, the SVG drawing, the 3D layout, mesh primitives, the glTF writer, the viewer page, styles and script, the package entry and the CLI. A viewer page embeds one 3D layout; seldom-used viewer controls were removed. The directory uses an underscore because it must be importable. `quality` (`low`, `medium`, `high`) sets mesh resolution only; `medium` reproduces the earlier output. Validation: saved SVG files, `.glb` binary chunks and viewer pages from before the change were compared for three records; see the visualization README. The work is on branch `quipu-renderer`. A `png()` method and `.png` output rasterize the SVG through `rsvg-convert` (librsvg) or the optional `cairosvg` package; neither is required for the other formats.

Addendum, 2026-11-28 (print): the team asked for printed drawings in which a reader can count every knot. Two SVG layouts were added. `spaced` puts each cord in a column and its knots in shared rows by decimal place, not to scale. `stretched` keeps knot clusters at their recorded distance, scaled so they separate, and moves down and counts the clusters that still collide. In both, single knots are dots 3 mm apart at print size, a long knot shows one bar per turn, and rows wrap after 28 cords. The decimal place comes from the recorded `value_type`; knots without one are drawn in a `?` row, not guessed. The S/Z direction is left out of these drawings (it stays in the tooltip) because the mark made dots harder to count. Validation is in the visualization README. A fifth layout, `illustrated`, draws a front view of the 3D expanded model as twisted rope, for presentations. It reuses the 3D layout (`build_meshes(..., meshes=False)`) rather than a second copy of the layout rules.

Addendum, 2026-11-28 (review): a code review fixed defects in which the drawings stated more than the record supports. An unrecorded ply was drawn as Z; it is now drawn without a lean. Missing orders were shown as `None` or an invented index; they are now `?`. Knots recorded past the cord end were drawn as recorded; they are now drawn as inferred. The viewer called interpolated attachment positions recorded. Each drawing now states in a footer what it cannot show (color changes along a cord, knots without a position or past the cord end). Details and validation are in the visualization README.

## Tradeoffs

- No third-party dependencies or lockfile are needed, which keeps setup trivial. Interactive features such as zoom and filtering are deferred.
- SVG files reach about 1.4 MB for the largest record (1,831 cords), which is acceptable.
- Only the first color interval is painted for now.

## Validation

- `python3 -m unittest discover -s analysis/reconstruction -p 'test_*.py'` passed nine tests against the organizers' KH0002 example. Run on 2026-11-27. After the 2026-11-28 addenda it passes twenty-seven tests, including the print and illustrated layouts, the review regressions, length preservation in both 3D layouts, quality presets and the `Quipu` interface.
- All 588 records were built and rendered in both layouts without error.

## Affected documents

- [Data contract](../data-contract.md)
- [Analysis README](../../analysis/README.md)
- [Visualization README](../../visualization/README.md)
- [Documentation index](../README.md)
- [Root README](../../README.md)
