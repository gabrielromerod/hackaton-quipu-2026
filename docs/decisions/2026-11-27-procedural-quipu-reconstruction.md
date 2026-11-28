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

## Tradeoffs

- No third-party dependencies or lockfile are needed, which keeps setup trivial. Interactive features such as zoom and filtering are deferred.
- SVG files reach about 1.4 MB for the largest record (1,831 cords), which is acceptable.
- Only the first color interval is painted for now.

## Validation

- `python3 -m unittest discover -s analysis/reconstruction -p 'test_*.py'` passes nine tests against the organizers' KH0002 example. Run on 2026-11-27.
- All 588 records were built and rendered in both layouts without error.

## Affected documents

- [Data contract](../data-contract.md)
- [Analysis README](../../analysis/README.md)
- [Visualization README](../../visualization/README.md)
- [Documentation index](../README.md)
- [Root README](../../README.md)
