# Visualization workspace

Own charts, quipu drawings, interaction, and the demonstration interface here. A standard-library quipu renderer (`quipu_renderer/`) draws SVG, glTF 3D models and a standalone 3D viewer. No frontend framework has been selected; web and Markdown files are formatted with Prettier from the repository root (see [Formatting](#formatting)).

The local visual search draws level-one cords in recorded order and links directly to group and cord evidence. Color expresses source Ascher codes where a palette value is available. A dashed numeric marker indicates a missing value. Group backgrounds identify rule matches and incomplete windows. The selected cord panel exposes subsidiary links and source fields.

Consume analysis outputs through the [data contract](../docs/data-contract.md). Keep scoring and scientific transformations in [analysis](../analysis/README.md); label missing values, assumptions, and uncertainty in the interface. Never present a compatible structural pattern as a decoded historical meaning.

Use English interface copy and accessible labels. Preserve QU and KH identifiers so users can trace results to source records. Avoid exposing restricted corpus files through public bundles or deployment assets.

Select and document a toolchain when the application is implemented. Keep its dependency manifest, lockfile, source, and tests in this workspace, and add verified setup, development, build, and validation commands here.

## Formatting

[Prettier](https://prettier.io/) 3.10.1 is pinned in the root `package.json` with a committed `package-lock.json` (see the [decision](../docs/decisions/2026-11-28-prettier-formatting.md)). It formats HTML, CSS, JavaScript, JSON and Markdown across the repository; Python files and `dataset/` are skipped. Requirements: Node.js and npm (checked with Node 24.14.1 and npm 11.11.0). From the repository root:

```sh
npm ci                 # install the pinned Prettier
npm run format         # rewrite files in Prettier style
npm run format:check   # verify only, for CI and before committing
```

Configuration: the root `.prettierrc` (defaults except `printWidth: 120`) and `.prettierignore`. Editors with a Prettier plugin pick up the local version. The viewer template's placeholders survive formatting.

## Evidence viewer (`evidence-viewer/`)

A dependency-free web interface in Spanish (HTML, CSS and ES modules; no build step) that reads the files in `dataset/processed/api/v1/` described in the [front-end and back-end contract](../docs/front-back-contract.md). It computes nothing. Spanish is a deliberate exception to the English-only rule for UI text; see the [decision](../docs/decisions/2026-11-28-spanish-evidence-viewer.md).

| Module (route)                 | What it shows                                                                                                                                                              |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Resumen (`#/resumen`)          | What was searched, a verdict per test (worked, partly, did not work, cannot be evaluated) with the reason, and what cannot be claimed                                      |
| Patrones (`#/patrones/<QU:n>`) | The 606 records with filters; the cords of a record in recorded order with groups; the rule windows that match, with missing values as `?`; the source record of each cord |
| Quipu 3D (`#/3d/<QU:n>`)       | The 3D model of a record with the cords of every rule match highlighted, built on demand                                                                                   |
| Métricas (`#/metricas`)        | Each rule against its shuffled-data control (observed value, chance band, verdict), plus the placebo controls                                                              |

Run it from the repository root:

```sh
python3 analysis/export_api.py                  # needs the analysis outputs in dataset/processed/
python3 visualization/serve.py                  # static files plus /render3d, bound to 127.0.0.1
# open http://127.0.0.1:8765/visualization/evidence-viewer/
```

`serve.py` builds a record's 3D page when it is first requested (`GET /render3d?key=QU0448:1`): it runs `analysis/reconstruction/build_scene.py`, draws the page with `quipu_renderer` at `low` quality and caches it in `dataset/processed/renders/`. Cords drawn upward (classification `T` or negative level) and their attachments are left out of the 3D page unless the "Mostrar también las cuerdas superiores" box is ticked (`top=1`); the data and the pattern rules are unchanged. Records with more than 1,200 cords ask for confirmation (`force=1`) because their pages exceed 100 MB. The 3D page itself is the renderer's viewer, in English, and loads Three.js from a CDN. Serving the repository root exposes `dataset/raw/` to the local machine only; do not expose the server.

Visual style: ink on paper, taken from the event page (read 2026-11-28): paper `#fff`, ink `#111`, gray `#6e6e6e`, square corners, IM Fell English for text and UnifrakturMaguntia for section titles (loaded from Google Fonts, with Times New Roman as fallback). States are told apart by fill and stroke (solid, double border, struck through, dashed), not by hue; the clay tone `#aa4935` only flags missing data. Cords are drawn in grays by default ("Tinta") and in their recorded colors with the "Color real" switch.

Use `?api=<path>` to point the viewer at another export. A plain `python -m http.server` shows every module except 3D. Checked on 2026-11-28 in the in-app browser (desktop width) for the four modules, `QU0448:1` and `QU1001:1`, with the 3D page rendering for `QU0448:1`; the phone layout was only checked for the earlier single-page version. The only console message was one HTTP 404 (not identified; probably the favicon request). Subsidiary cords are not drawn in Patrones.

## Quipu renderer (`quipu_renderer/`)

A small Python package (3.10 or later, standard library only) that draws a `quipu-scene/0.2` file, or an older `0.1` file without the 0.2 additions (see the [data contract](../docs/data-contract.md)). It performs no scientific inference: it draws only what the scene states, and every recorded or inferred distinction comes from the scene's `*_source` fields. The directory uses an underscore, not kebab-case, because it is an importable Python package.

| File                                                 | Role                                                                                                |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `__init__.py`                                        | Exports `Quipu`                                                                                     |
| `quipu.py`                                           | `Quipu`, the public class: load a scene, draw it, save it; `validate_scene()`                       |
| `knots.py`                                           | How a knot is read: its decimal place and the turns to draw, shared by every output                 |
| `svg.py`                                             | 2D SVG drawing                                                                                      |
| `model3d.py`                                         | 3D layouts (expanded, measured) and quality presets                                                 |
| `geometry.py`                                        | Mesh primitives: tubes, rings, knots                                                                |
| `gltf.py`                                            | Binary glTF 2.0 (`.glb`) writer                                                                     |
| `web/viewer.html`, `web/viewer.css`, `web/viewer.js` | 3D viewer page, styles and behaviour (Three.js), inlined into one standalone file by `Quipu.html()` |
| `web/timeline.js`                                    | The viewer's playback model (reading order, steps, transport), also loaded by the Node tests        |
| `__main__.py`                                        | Command line                                                                                        |

### Use it as a library

```python
import sys
sys.path.insert(0, "visualization")  # from the repository root
from quipu_renderer import Quipu

quipu = Quipu("dataset/processed/reconstruction/scenes/QU0001_KH0002.json", quality="low")
quipu.save("kh0002.html", highlights={"Block A": "1-6, 9", "Pair": "2.1, 9.1"})
quipu.save("kh0002.svg", layout="schematic")
quipu.save("kh0002.png", layout="spaced", scale=3.125)  # printable, 300 dpi
quipu.save("kh0002_rope.png", layout="illustrated")    # looks like the 3D model
model = quipu.glb(layout="measured")  # bytes
```

| Member                                                                 | Returns      | Options                                                                                                                                                                                      |
| ---------------------------------------------------------------------- | ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Quipu(scene, quality="medium")`                                       | the record   | `scene`: scene dict or JSON path; `quality`: `low`, `medium`, `high`                                                                                                                         |
| `.svg(layout="measured")`                                              | SVG text     | `layout`: `measured`, `schematic`, `spaced`, `stretched`, `illustrated`; `x_scale`, `y_scale` in px per cm; `per_row` cords per row (print layouts); `theme` `dark` or `light` (illustrated) |
| `.png(layout="measured", scale=2.0)`                                   | PNG bytes    | the SVG drawing rasterized; `scale` multiplies its pixel size (3.125 = 300 dpi at print size); other options go to `.svg()`                                                                  |
| `.glb(layout="expanded")`                                              | `.glb` bytes | `layout`: `expanded`, `measured`                                                                                                                                                             |
| `.html(layout="expanded", highlights=None, include_subsidiaries=True)` | viewer page  | `layout`: `expanded`, `measured`; `highlights`: `{set name: cords}`                                                                                                                          |
| `.save(path, **options)`                                               | the path     | format from the suffix (`.svg`, `.png`, `.glb`, `.html`); options go to that method                                                                                                          |

Invalid scenes, layouts, qualities and suffixes raise `ValueError`. `Quipu.LAYOUTS_2D`, `Quipu.LAYOUTS_3D` and `Quipu.QUALITIES` list the accepted values.

Similarity sets name cords by their dotted order path: `9` is pendant 9 and `2.1` is subsidiary 1 of pendant 2. Ranges such as `1-6` cover level-1 cords. A full `cord_id` also works. With `include_subsidiaries`, a set also colors the subsidiaries of its cords.

`quality` changes 3D mesh resolution only: tube sides, ring spacing on patterned cords, and how finely swaying cords are sampled. Recorded values are identical at every quality. Display anchors move by under 1 mm. For KH0002 the expanded model is 0.9 MB at `low` and 2.0 MB at `medium`. For QU0079/KH0082 (1,831 cords) it is 49 MB at `low` and 131 MB at `medium`.

### Use it from the command line

```sh
python3 visualization/quipu_renderer dataset/processed/reconstruction/scenes/QU0001_KH0002.json \
  -o dataset/processed/reconstruction/scenes/QU0001_KH0002_3d.html \
  -o dataset/processed/reconstruction/scenes/QU0001_KH0002_measured.svg
python3 visualization/quipu_renderer dataset/processed/reconstruction/scenes/QU0001_KH0002.json \
  -o dataset/processed/reconstruction/scenes/QU0001_KH0002_schematic.svg \
  -o dataset/processed/reconstruction/scenes/QU0001_KH0002_schematic.png --layout schematic
```

- `-o` is repeatable; the format follows each suffix.
- PNG export rasterizes the SVG with `rsvg-convert` from librsvg (tested with 2.62.3; `brew install librsvg`) or, if that is missing, the optional `cairosvg` Python package. Neither is a project dependency; without one, `.png` fails with a message saying what to install.
- `--layout` is `measured`, `schematic`, `spaced`, `stretched` or `illustrated` for `.svg` and `.png`, and `expanded` or `measured` for `.glb` and `.html`.
- `--quality low|medium|high` sets 3D resolution.
- `--per-row N` sets how many cords the print layouts put on one row (default 28); `--scale X` sets the PNG size (default 2); `--theme dark|light` sets the illustrated background.
- `--highlights SETS.json` takes a JSON object such as `{"Block A": "1-6, 9"}`, and `--no-subsidiaries` turns off subsidiary coloring.
- `PYTHONPATH=visualization python3 -m quipu_renderer …` also works.

Write outputs to the Git-ignored `dataset/processed/`. Do not publish rendered corpus records outside the event without checking the [data-use conditions](../docs/reference/event-rules.md#8-intellectual-property-data-and-openness).

### 2D drawing (`svg.py`)

A deterministic SVG with five layouts. Two show the record in centimetres:

- `measured`: cords at their recorded positions on the primary cord;
- `schematic`: recorded order with a gap between groups, as in the organizers' guide.

These two mark:

- open attachment dots for interpolated positions;
- dashed cords for imputed lengths;
- hollow knots for spread positions;
- hatching for absent color, and a dotted fill for unknown color codes;
- `?` for a missing value and `–` for a cord with no knots.

Each cord has a hover tooltip with its full record.

#### Illustrated layout: the 3D look in 2D

`illustrated` is a front view of the 3D `expanded` model. It takes the same layout from `model3d.py` (computed without building meshes), so columns, ties, rounded corners, sway and knot positions match the viewer. It draws:

- cords as plied rope: a shadow, the recorded color with diagonal stripes leaning the recorded S/Z ply, and a highlight;
- the tie of each cord, drawn as two large bights around the primary cord or the parent cord and over every cord, so it is easy to see;
- color bands along each cord at the recorded ranges (split evenly, and said so, when a cord changes color without recorded ranges), and the primary cord in its recorded color;
- knots as wraps of the cord, as in 3D: one for a single knot, one per turn for a long knot (recorded, or taken from the knot's value when not recorded), two crossed for a figure-eight and four for a double figure-eight;
- broken and cut cord ends blunt, without the taper of a finished end;
- the viewer's tags: dark tags with the cord position (`2.1`) and light tags with the value past the tip;
- faded cords for imputed lengths and slightly faded wraps for inferred knot positions;
- a 10 cm bar. Lengths along cords are to scale (`y_scale`, default 20 px per cm); columns are not.

`theme` is `dark` (the default, like the viewer) or `light`. The drawing is one row, so large records are very wide (65,235 px for QU0079/KH0082). On 2026-11-28 all 588 records rendered without error in 37 s, scenes included; the median SVG is 0.24 MB and the largest 10 MB. The `.glb` output did not change: binary chunks for QU0001/KH0002, QU0231/KH0238 and QU0138/KH0141 are byte-identical in both 3D layouts.

#### Print layouts: count every knot by eye

In `measured` and `schematic`, knots of one cluster sit a few pixels apart and neighbouring cords overlap, so a printed page cannot be counted. `spaced` and `stretched` are drawn for paper:

- one column per cord; a subsidiary branches into its own column next to its parent, and its position (`2.1`) is printed under it with its value;
- single knots are solid dots 3 mm apart (centre to centre) when printed at 100 %; a long knot is a capsule with one bar per turn; a figure-eight knot is an "8"; any other or unrecorded knot type is a small square;
- a small grey number beside each place gives the count to check against;
- rows wrap after `per_row` cords (default 28, about 25 cm wide, which fits A4 or Letter landscape). A row breaks between groups when it can, and never separates a cord from its subsidiaries.

The two differ along the cord:

- `spaced`: knots are evenly spaced and not to scale. Every cord shares the same shaded rows, one per decimal place, with the highest place next to the primary cord, so an empty row reads as zero. The place comes from the record: `value_type` divided by the knot's turns (1 for single and figure-eight knots) must be 1, 10, 100, …, which gives units, tens, hundreds, …. Long and figure-eight knots are usually units, but some are recorded higher. A knot whose place the record does not give (for example a single knot with `value_type` 9, or a long knot with 9 turns and `value_type` 99) goes in a row marked `?` instead of being guessed. The rules are in `knots.py` and are shared with the 3D model.
- `stretched`: each knot cluster starts at its recorded distance from the attachment, at a scale chosen so that most clusters do not overlap (8–24 px per cm; override with `y_scale`). A 10 cm bar shows the scale. The knots of one cluster follow one another at print spacing, because the corpus records only the cluster position (the scene spreads them 0.4 cm apart). A cluster still too close to the previous one is moved down, and the header states how many were moved.

The S/Z direction of single knots is not drawn in these layouts, so that the dots count cleanly; it stays in each cord's tooltip. Print at 100 % ("actual size"); for a PNG, `scale=3.125` gives 300 dpi at that size.

Checked on 2026-11-28:

- All 588 records render in both print layouts without error (31 s in all, scenes included). In every drawing, the number of dots equals the number of single knots in the scene.
- 432 knots in the corpus have no place given by the record and are drawn in the `?` row.
- `spaced` drawings are 911 px tall at the median and 36,308 px for the largest (QU0079/KH0082, 75 rows). `stretched` drawings are 1,477 px at the median and 60,220 px at most; the chosen scale has a median of 10.5 px per cm, and 403 records have at least one cluster moved down (median 1, at most 63).
- Unit tests check the knot places, one dot per single knot and one bar per turn, that dots on one cord never touch, and that rows never separate a subsidiary from its cord.
- `measured` and `schematic` SVGs for QU0001/KH0002, QU0231/KH0238 and QU0138/KH0141 are byte-identical to those from before this change.
- Large records print on many pages; the SVG is one tall page and is not split into printer pages.

### Browse the 3D catalog

Run `python visualization/serve_3d.py --port 8766` from the repository root and open
[the local viewer](http://localhost:8766/). Search by QU, KH, alias, or place. The server reads the Large SQLite edition
in read-only mode and serves a separate binary model on demand for each record with cords. It uses low mesh resolution for records
with more than 150 cords. No batch export is needed.

Click a catalog group or its box to highlight its cords and see matches. The camera stays on the whole quipu until you
use **Fit group**. Each match card uses the same 3D cord, knot and attachment meshes for the matched group and its
subsidiaries. Select the card to open the full target 3D model with its group selected. Drag a cord directly in either
camera mode. [Compare with Huánuco](http://localhost:8766/huanuco.html) opens a side-by-side 3D workbench with shared
rotation and zoom, per-cord proportion charts, the full reference, and the existing shortlist and per-group results.
The local server uses the existing `dataset/processed/visual-search.json` and `dataset/processed/group-patterns.json`
reports for this panel. Without a compatible report pair, group display and the cord inspector remain available.
Restart the server after replacing the reports. The viewer uses the bundled browser scripts in the portable package.

See the [catalog and color display decision](../docs/decisions/2026-11-28-catalog-3d-viewer.md) for the display rules and validation.

### 3D model (`model3d.py`, `geometry.py`, `gltf.py`, `web/`)

The `.glb` model opens in Blender, web glTF viewers, and Three.js. A viewer page is one standalone file that embeds one 3D layout (expanded by default). It embeds local Three.js r147 when available and uses the pinned CDN otherwise.

#### Layouts

- **Expanded (default, for presenting and comparing):** the quipu is laid open like a museum display. Every cord, subsidiaries included, hangs in its own evenly spaced column (1.4 cm pitch) in recorded order, and groups are separated by an extra 1.6 cm gap. No cord sits in front of another. Horizontal spacing is therefore not to scale. Each cord's horizontal offset from its measured attachment is stored as `display_shift_cm`. Cords are 3.4 mm thick and sway gently in a deterministic curve per cord that grows from the tie. The sway changes no recorded length or knot distance, because both are measured along the curved path.
- **Measured:** pendants sit at their recorded positions on the primary cord and hang straight. Groups whose recorded extent is narrower than the cords are widened around their centre just enough that cords do not touch. Subsidiaries hang in depth lanes behind their parent. Use it to check spacing, not to read the cords.

#### Geometry rules (`model3d.py` and `geometry.py` docstrings have the full list)

- **Units and axes:** metres; +X runs along the primary cord, +Y points up, +Z is recto.
- **What is kept from the scene, in both layouts:** recorded knot distances and cord lengths, measured along each cord's own path; cord order; group order; which cord hangs from which, and where.
- **Subsidiaries:** each is tied around its parent with a loop at its recorded distance. It runs sideways (expanded) or backward in depth (measured) to its own lane, turns down with a rounded corner, and hangs. Lanes are numbered in pre-order, lowest-attached sibling first, so a run only passes lanes of cords that start lower down. Siblings tied at the same point are separated by a few millimetres.
- **Knots:** made of wraps in the cord's own colour at that point, tilted by the recorded S/Z direction. S is one wrap, L (and LL, BL, SP) is a coil with its recorded turns or, when none is recorded, as many turns as its units value; E is two crossed wraps and EE four. Finished cord tips taper; broken and cut tips are blunt.
- **Color:** each cord is colored along its length by its recorded color ranges, with a ring at each change. Without complete ranges the change is split evenly and labelled `even_split`. The primary cord takes its recorded color.
- **Radius:** constant within a layout, because `THICKNESS` is recorded for about 10% of cords on mixed scales with no unit.
- **Texture coordinates:** run around the cord (mirrored for S ply) and along it in cm. The viewer uses them to add a plied-fibre bump texture with the recorded twist direction.
- **Inferred data:** cords with an imputed length and knots with an inferred position use translucent materials.
- **Viewer metadata:** each cord node's `extras` holds its scene record plus `label`, `root_group_index`, `display_start` and `display_end` (label anchors, metres), `color_bands` (from, to, mode, source, hex), `termination` and `draw` (index counts of the loops and tube, for animation). Each knot carries `display` (anchor and its index span in the knot primitive), `drawn_turns`, `turns_source` and `place`.

#### Viewer

The viewer builds the quipu cord by cord, like reading it, and lets you inspect every cord and knot. Help is in the page under "How to read and use this model".

- **Playback:** the primary cord first, then each pendant from left to right, each followed by its subsidiaries in the order they hang. A step grows the cord from its tie, then shows its knots one by one. The transport has reset, previous, play or pause, next, show all, a scrubber with the step count, speed (0.5×–4×) and Follow, which selects the cord being drawn and keeps the cord list on it. The page autoplays unless the system asks for reduced motion.
- **Inspector:** click a cord or a knot (on the model, in the cord list or in the panel). A cord shows its value, knots, color bands, attachment, length and how it ends, ply, the sum of its subsidiaries for comparison, and links to the previous, parent, subsidiary and next cords. A knot shows its type, place, turns and their source, position, direction, axis, cluster and source `KNOT_ID`. Both show the source cord ID. Selecting a cord not yet drawn moves the timeline to it. With Focus on, other cords fade.
- **Keyboard:** Space plays or pauses; ← and → move in reading order; ↑ goes to the parent and ↓ to the first subsidiary; `[` and `]` step through knots; Home and End go to the start and the end; Esc clears the selection. Arrow keys also move within the cord list.
- **Layout:** model and side panels side by side on wide screens; stacked below 1,100 px; wrapped transport and 44 px targets below 640 px. The page renders only when something changes.
- Color modes:
  - recorded colours (Ascher palette, barber pole and mottled patterns);
  - by group;
  - inferred data: imputed lengths and inferred knot positions in the accent color, cords whose attachment position is interpolated or set by order in amber, and fully recorded cords dimmed;
  - similarity sets.
- Similarity sets: type one set per line (`Name: 1-6, 9, 2.1`). Each set gets a distinct colour and other cords are dimmed. Subsidiaries can inherit their ancestor's set. A label shared by several cords (cords whose parent is not in the record restart their numbering) selects all of them. Set names passed to `html()` cannot contain `:`.
- Labels: dark tags give the cord order; light tags at the tips give the value, with `?` for unknown and `–` for no knots. Missing values are never shown as 0.
- Navigation:
  - the scroll wheel zooms toward the pointer, and the + and − buttons zoom on the centre;
  - right-drag or Shift-drag pans;
  - Fit all, Front and Oblique views.
- Click a cord, a knot or the primary cord to see its record with provenance chips; click empty space or press Esc to clear it.
- The ply texture leans the recorded S or Z way; a cord with no recorded ply (and the primary cord) shows level bands.

#### Code review, 2026-11-28

A review of the package (Python by hand, the viewer by an independent reviewer) found these defects, now fixed:

- A cord without a recorded order was labelled `None`, and a subsidiary without one was given its index among siblings. Both now show `?`.
- Cords with no recorded ply were drawn with the Z ply, in 3D and in `illustrated`. They now show level bands.
- Only the first color of a cord that changes color along its length is drawn (later the same day, the 3D model and `illustrated` gained color bands; see [the audit](../docs/research/2026-11-28-quipu-pipeline-audit.md)), and a knot recorded past the end of its cord is drawn at the end. The drawings now say so in a footer note, and such knots are drawn as inferred (hollow, translucent or paler). Over the 588 records, 159 have color-changing cords, 86 have knots past the cord end and 38 have knots without a position.
- The viewer's measured-layout note and page text said positions and distances were all recorded. They now say the cord record tells which are measured. The "Inferred data" mode showed cords with an interpolated or order-based attachment as recorded; they now have their own color.
- Viewer bugs: a label shared by several cords matched only one; a huge range froze the page; changing the color mode before the model loaded threw an error; a knot without a position read "at null cm"; group colors repeated after 8 without saying so; empty clicks and right-drags left or changed the selection; set colors were washed out against their swatches (sRGB hex treated as linear); the pixel ratio did not follow browser zoom.
- A failed `rsvg-convert` run now raises `RuntimeError` with its message.

Simplification kept outputs identical: one helper separates subsidiary ties in `model3d.py` (it was written twice), and `svg.py` shares the cord tree, title and footer between layouts and drops unused parameters. For QU0001/KH0002, QU0231/KH0238, QU0138/KH0141, QU0291/KH0304 and QU0080/KH0083, every SVG and `.glb` was byte-identical before and after the simplification, except `illustrated` SVGs, which lost a duplicate background and rasterize to identical pixels. All 588 records render in every 2D layout and both 3D layouts.

#### Validation

On 2026-11-27 (measured layout) and 2026-11-28 (both layouts):

- All 588 records exported without error. The expanded layout took 233 s at medium quality. Its median model is 3.8 MB and its largest is 131 MB (QU0079/KH0082, 1,831 cords). The measured layout's median is 2.3 MB and its largest is 60 MB. A viewer page embeds both, so very large records make heavy pages.
- A unit test checks that the drawn arc length of every cord in KH0002 equals its recorded length in both layouts (within 0.01 cm).
- A contact check sampled every cord centre line every 1 mm and flagged pairs closer than one cord diameter. It excluded a cord touching its own parent at the tie.
  - Measured layout: contacts in 3 of 588 records (10 pairs), down from 91 records before depth lanes.
  - Expanded layout: contacts in 12 of 588 records (101 pairs) of 52,706 cords.
- Known expanded-layout limitations:
  - Several subsidiaries tied to a parent stub too short to separate them touch at the tie.
  - A short subsidiary whose column is far from its parent can be used up by its sideways run, so its own subsidiaries overlap it (for example 4.18 in QU0319/KH0332).
  - The 3D view does not mark interpolated attachment positions; the viewer's side panel reports them.
- 2026-11-28 restructuring into the `quipu_renderer` package was checked against outputs saved before the change, for QU0001/KH0002, QU0231/KH0238 and QU0138/KH0141, all at medium quality:
  - SVG files are byte-identical in both layouts.
  - `.glb` binary chunks are byte-identical in both layouts. The glTF JSON differs only in the generator name and the note.
  - Viewer pages differ only in a template comment. The old comment contained the placeholders, so each page embedded both models twice; pages are now half their former size.
- Later on 2026-11-28 the viewer was simplified:
  - it was split into `viewer.html`, `viewer.css` and `viewer.js` (JavaScript went from 364 to 303 lines);
  - the layout toggle, the "By level" color mode, the Top view, Rotate and double-click focus were removed;
  - each page now embeds one layout, so the KH0002 page went from 4.6 MB to 2.7 MB.

  It was checked in the browser for both layouts: it loads with no console errors, and the color modes, similarity sets, labels, zoom buttons and cord selection work.

#### Animation, inspector and pipeline audit, 2026-11-28

The viewer gained playback, the inspector and keyboard control, and the pipeline was audited against the SQLite source. Findings, fixes, sources and measurements are in the [engineering report](../docs/research/2026-11-28-quipu-pipeline-audit.md); the decision is [recorded](../docs/decisions/2026-11-28-viewer-animation-and-pipeline-audit.md). The SVG outputs changed only where a fix applies, and the report explains each difference.

### Tests

From the repository root:

```sh
python3 -m unittest discover -s analysis/reconstruction -p 'test_*.py'   # scene, knots, colors, 2D and 3D outputs
npm run test:viewer                                                      # playback model (Node built-in test runner)
python3 analysis/reconstruction/validate_corpus.py                       # every record, source to 3D draw ranges
```

The Node tests use only `node:test` (checked with Node 24.14.1). The interaction checks in a browser are manual; the report lists what was checked.

## Offline visual search

Build from the repository root. Python 3.11 or later is sufficient, and an ordinary browser opens the generated HTML directly.

```sh
python analysis/run.py --permutations 999 --seed 1549
python analysis/audit_pair_matches.py
python analysis/nested_totals.py
python analysis/branch_similarity.py
python analysis/documentary_patterns.py
python analysis/color_contrast.py
python analysis/archive_retrieval.py
python analysis/closure_study.py
python analysis/rank_experiment.py
python analysis/ensemble_segmentation.py
python visualization/build.py
```

Open `dataset/processed/visual-search.html`. For a quick demo, start with QU0448 / KH0463 and its highlighted 70 + 61 pair, then open its incomplete G1–G2 window and inspect cord #1. Open the modern reference and inspect the six highlighted groups. The [results and demo script](../docs/visual-search-findings.md) lists the exact demonstration path and the empirical controls.

Use the [segmentation environment](../docs/refined-segmentation.md#show-and-reproduce) for `analysis/ensemble_segmentation.py`. With its report present, **14 specialists · learned weights** is the default boundary overlay. The **Huánuco ratios on proposed blocks** filter finds records with a compatible pair under that overlay. Select a result to highlight its cords and inspect the known subtotals, missing values, distance to the reference ratio, and the number of blocks recorded with exactly those cords in the catalog. The boundary selector also offers **14 specialists · review** and **Catalog only**. Solid marks agree with a catalog boundary, dashed marks fall inside a catalog group, and dotted marks are proposals where the catalog grouping is unavailable.

The sidebar buttons **Pachacamac · paired values** and **Incahuasi · subtotal audit** open the two [follow-up cases](../docs/pair-rule-audit.md) with their corresponding visual rules selected.

Search **KH0009** and select the ruled-out window covering #78–81 and #82–85. The selected evidence shows its first-share bound alongside the missing-value markers.

Open **Compare documents and cord patterns**, expand **KH0327**, and select the first six-cord run. The selection highlights the exact cord IDs and displays the recorded values, attachment codes, and position of the unique maximum. The panel includes the modern Huánuco reference segment and the archaeological windows with the same extractor proportions. See [documentary research](../docs/documentary-research.md) for the sources and tests.

Switch **Display colors** to **Minimum contrast palette** to see the smallest set of display colors preserving all known adjacent color changes in those pendants. The current highlights and the recorded expressions remain inspectable. In KH0327, compare eight recorded expressions with three display colors. See the [analysis of color contrasts](../docs/color-contrast.md) for the historical limits and corpus results.

Open **Totals and partials** to switch between ascending sums and descending constraints. The Huánuco examples show the reconstructed 3,880 and the proposed 4,000. Pachacamac shows the conditional 50 at one unavailable detail and the joint residual of 104 across two unavailable details. Puruchuco shows agreement and disagreement between two quipus. [Sources and calculations](../docs/nested-totals.md)

Use the guided examples at the top to open the main cases directly. The Incahuasi panel lists paired recorded positions side by side and lets the user highlight either cord. The closure panel shows what changes when the ending rule is relaxed. The ranking panel reports simulated retrieval separately from the candidate evidence. [Controls and interpretation](../docs/ranking-and-closure.md)

The optional **Texts, names, and what each quipu may record** panel is generated after the recitation cache with `python analysis/documentary_crosswalk.py`. It links each named list to the numbered source lines and distinguishes direct object testimony, proposed interpretations, and archive context. [Text and object comparisons](../docs/documentary-crosswalk.md)

Run `python analysis/segmentation.py` to also show the earlier color and linear model comparisons and the recurring Puruchuco blocks under **Automatic segmentation and repeated blocks**. [Segmentation validation](../docs/segmentation-validation.md)

If the [refined segmentation report](../docs/refined-segmentation.md) is also available, the same control offers **Refined segmentation** and **Fewer cuts for review**. The demo opens KH0385, with its complete and review overlays visible in the boundary selector.

With `cross-calibrated-segmentation.json`, **Compare ensemble cuts** opens held-out record KH0220. Switch between **Cross-calibrated ensemble**, **Ensemble review cuts**, and **Catalog only** to inspect the three views. [Setup and measured agreement](../docs/refined-segmentation.md#cross-calibration-and-how-much-segmentation-is-needed)

## Portable Windows package

Extract the entire `hackaton-quipu-2026` folder and double-click `START-HERE.cmd`. Keep its terminal open while using
the viewer. The launcher chooses a free local port and opens the default browser. The packaged edition includes
Windows x64 Python, Three.js, the SQLite database, the reference slide, and the precomputed similarity reports.

The portable runtime is the [Python 3.14.3 Windows embeddable package](https://www.python.org/ftp/python/3.14.3/python-3.14.3-embed-amd64.zip).
The browser scripts and license come from [Three.js r147](https://registry.npmjs.org/three/-/three-0.147.0.tgz).
When the local scripts are present, standalone viewer exports also embed them directly.

## React viewer (`react-viewer/`)

A React + Vite port of the 3D catalog page, started 2026-11-29. It reads the same data through `GET /api/<QU>_<KH>.json`
served by `serve_3d.py`. Its structure is hexagonal (domain, ports, adapters, interface; see the [decision](../docs/decisions/2026-11-29-react-viewer-architecture.md)). See its [README](react-viewer/README.md) for commands, the data input and what is not ported yet.
