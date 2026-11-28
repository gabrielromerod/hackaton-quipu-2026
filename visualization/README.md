# Visualization workspace

Own charts, quipu drawings, interaction, and the demonstration interface here. A standard-library SVG renderer exists. No frontend toolchain has been selected.

Consume analysis outputs through the [data contract](../docs/data-contract.md). Keep scoring and scientific transformations in [analysis](../analysis/README.md); label missing values, assumptions, and uncertainty in the interface. Never present a compatible structural pattern as a decoded historical meaning.

Use English interface copy and accessible labels. Preserve QU and KH identifiers so users can trace results to source records. Avoid exposing restricted corpus files through public bundles or deployment assets.

Select and document a toolchain when the application is implemented. Keep its dependency manifest, lockfile, source, and tests in this workspace, and add verified setup, development, build, and validation commands here.

## Quipu renderer (`quipu-renderer/`)

`render_svg.py` consumes a `quipu-scene/0.1` file (see the [data contract](../docs/data-contract.md)) and writes a deterministic SVG. It performs no scientific inference. It draws the recorded/inferred distinctions from the scene's `*_source` fields:

- open attachment dots for interpolated positions;
- dashed cords for imputed lengths;
- hollow knots for spread positions;
- hatching for absent color, and a dotted fill for unknown color codes;
- `?` for a missing value and `–` for a cord with no knots.

Each cord has a hover tooltip with its full record.

Requirements: Python 3.10 or later, standard library only. From the repository root, after building a scene:

```sh
python3 visualization/quipu-renderer/render_svg.py dataset/processed/reconstruction/scenes/QU0001_KH0002.json --layout measured
python3 visualization/quipu-renderer/render_svg.py dataset/processed/reconstruction/scenes/QU0001_KH0002.json --layout schematic
```

Outputs are written next to the scene, in the Git-ignored `dataset/processed/`. Do not publish rendered corpus records outside the event without checking the [data-use conditions](../docs/reference/event-rules.md#8-intellectual-property-data-and-openness).
