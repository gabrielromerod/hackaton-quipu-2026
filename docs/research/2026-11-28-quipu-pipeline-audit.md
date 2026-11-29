# Quipu pipeline and 3D viewer: engineering audit and accuracy validation

Date: 2026-11-28. Corpus: Open Quipu Large SQLite, revision `00f56d77fd021ead55177dd046c34340638c2609`. Branch: `quipu-renderer`. Decision: [viewer animation and pipeline audit](../decisions/2026-11-28-viewer-animation-and-pipeline-audit.md). Previous note: [automated visual reconstruction](2026-11-27-quipu-visual-reconstruction.md).

Every number below was measured on this date with the commands in [section 9](#9-testing-methodology-and-results). Statements are labelled as **evidence** (recorded in the corpus or stated in a cited source), **interpretation** (a drawing or computation convention chosen here) or **hypothesis** (proposed in the literature; not implemented as fact).

## 1. Executive summary

- **Viewer.** The 3D viewer now builds a quipu cord by cord in reading order, with transport controls (reset, previous, play or pause, next, show all, a scrubber, speed and follow). Cords and knots can be clicked, and the inspector shows the full record of each with its source IDs. The cord list, the timeline, the selection and the panel stay in sync. The viewer is keyboard-operable and works at desktop, tablet and phone widths. No dependency was added.
- **Source fidelity.** The pipeline was traced from SQLite to pixels. A new corpus-wide check (`validate_corpus.py`) finds:
  - every cord in the source;
  - every cord value equal to the sum of its accepted knot values;
  - every knot present;
  - consistent 3D draw ranges.

  This holds for all 588 records, with 0 failures. Seventeen records have no cords and are listed.

- **Accuracy fixes.** Six defects changed what the drawings say:
  - long knots above the units place drawn as units;
  - long knots without recorded turns drawn with a made-up count;
  - color changes along a cord dropped (1,790 cords);
  - broken and cut ends drawn as finished (8,707 cords);
  - the primary cord's recorded color ignored (522 records);
  - subsidiaries of top cords hanging down through their parent (13 cords).

  Each is fixed or labelled; see [section 3](#3-critical-bugs-and-root-causes).

- **Tests.** Python went from 27 to 45 tests, and there are 7 new Node tests. The new tests compare values with independent SQL, not only that rendering succeeds.
- **Open items.** The main ones:
  - three of the five 2D layouts still draw only the first color of a cord;
  - pages for large records are 36–130 MB;
  - Three.js comes from a CDN;
  - no Python linter is installed;
  - no screen reader or physical-device test was run.

  See [section 10](#10-limitations-and-technical-debt).

## 2. Architecture and weaknesses

```
dataset/raw/open-quipu/large/quipus.sqlite   (read-only, pinned revision)
  └─ analysis/reconstruction/build_scene.py  → quipu-scene/0.2 JSON (one per QU/KH record)
        corpus.py (paths, namespaces) · colors.py (Ascher color expressions)
  └─ visualization/quipu_renderer/           (standard library only)
        quipu.py      Quipu class, validate_scene(), html() inlines web/
        knots.py      knot place and drawn turns (shared by every output)
        geometry.py   tubes, rings, knots, color bands
        model3d.py    expanded and measured 3D layouts, glTF extras
        gltf.py       .glb writer
        svg.py        measured, schematic, spaced, stretched, illustrated
        web/          viewer.html, viewer.css, viewer.js, timeline.js (Three.js r147 from a CDN)
```

The boundary stays as [AGENTS.md](../../AGENTS.md) requires. Analysis derives the scene; visualization only draws what the scene states; the [data contract](../data-contract.md) is the interface.

Weaknesses found in the audit, all addressed except where noted:

- **The builder dropped recorded fields it had already joined:** color ranges, termination, the primary cord's color and ply, knot axis and `KNOT_ID`. The renderer had no way to show them.
- **Knot reading was duplicated.** `svg.py` had its own `knot_place`, and `geometry.py` and `svg.py` each read `turns` directly. The outputs could disagree, and each was wrong in a different case.
- **The library exited the process.** `build_scene()` raised `SystemExit` for an unknown record, so a caller could not catch it. Its SQLite connection was never closed.
- **The renderer accepted any dict** whose `schema_version` matched, and failed later with a `KeyError`.
- **The viewer redrew every frame,** even when idle. It had no animation, no knot selection, no keyboard model and no responsive layout below about 900 px.
- **Pages embed the model as base64 JSON** (still the case). A 1,831-cord record makes a 131 MB page at medium quality.

## 3. Critical bugs and root causes

| #   | Defect (observed)                                                                                                                                                                                                                   | Root cause                                                                                                     | Fix                                                                                                                                                                                                                                                         |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Knots recorded in a place above units were printed in the units row (for example `L` with 5 turns and `value_type` 500). Coil knots: 269 in 34 records; figure-eight knots: 73 in 16 records; tufted (`TF`) knots: 128 in 1 record. | `knot_place` assumed every long and figure-eight knot is units (Locke's usual reading), ignoring `value_type`. | `knots.knot_place`: place = log10(`value_type` / turns) when that is an integer power; otherwise unknown. 60 coil knots (37 records), 31 figure-eight knots (14 records) and 1 other knot whose value fits no place now go in the `?` row instead of units. |
| 2   | Coil knots (long, double long, belted long, spiral) with no recorded `NUM_TURNS` were drawn with 2 turns in 3D and `illustrated`, and without bars in the print layouts. 4,238 knots in the corpus.                                 | `max(2, turns or 2)` stood in for missing data.                                                                | `knots.knot_turns`: when `value_type` is 1–9 the knot is in the units place, so its turns equal its value. The source is labelled `from_value` in the model and the inspector. 163 coil knots stay `unknown`.                                               |
| 3   | A cord that changes color along its length was drawn in its first color only. 1,790 cords; 1,513 of them have recorded ranges.                                                                                                      | The builder parsed the color expression but never read `RANGE_BEG` and `RANGE_END` from the cord-color tables. | Scene 0.2 `range_cm`. The 3D model and `illustrated` draw bands at the recorded ranges, or `even_split`, labelled as such, for the other 277 cords. Other 2D layouts keep a footer note.                                                                    |
| 4   | Broken and cut cords were drawn with the taper of a finished end, and knots past their recorded end looked like errors. 8,707 cords; 254 of the 337 knots past a cord end are on broken or cut cords.                               | `TERMINATION` was not read.                                                                                    | Scene 0.2 `termination` with `length_is_minimum`. Such ends are drawn blunt, and the inspector says that the recorded length is a minimum.                                                                                                                  |
| 5   | The primary cord was always drawn in a fixed brown.                                                                                                                                                                                 | Primary-cord rows (`PCORD_FLAG`) in the color tables were skipped.                                             | Scene 0.2 `primary_cord.color` and `twist`. 522 records have a recorded primary-cord color.                                                                                                                                                                 |
| 6   | A subsidiary tied to a rising top cord hung down, back through its parent. 13 cords in 9 records, including 7.1 in KH0002.                                                                                                          | `direction` looked only at the cord's own class and level.                                                     | `up` is inherited from any ancestor, so the subsidiary rises with its top cord. This is an **interpretation**: the organizers' guide states only that cords 7 and 14 rise.                                                                                  |
| 7   | Figure-eight knots recorded as `EE` (double) were drawn like `E`. Tooltips printed `E1` and `S1`, mixing `NUM_TURNS` into non-coil knots.                                                                                           | Turn handling was per output.                                                                                  | `EE` draws four crossed wraps. Only coil knots (`L`, `LL`, `BL`, `SP`) show turns.                                                                                                                                                                          |
| 8   | The `illustrated` legend and header ran past the right edge for narrow records (QU0130/KH0133). This bug predates the audit.                                                                                                        | Minimum page width 760 px, but a two-column legend needs about 900 px.                                         | Minimum 940 px, with a regression test that fails at 760.                                                                                                                                                                                                   |
| 9   | Print legends said long and figure-eight knots are "(units)".                                                                                                                                                                       | The legend text matched the old rule.                                                                          | Now "(usually units)". The row gives the place.                                                                                                                                                                                                             |
| 10  | Library and robustness: `SystemExit` from `build_scene`; an unclosed connection; bare `KeyError` on malformed scenes.                                                                                                               | See section 2.                                                                                                 | `RecordNotFound(LookupError)`; `contextlib.closing`; `validate_scene()` raises `ValueError` with the reason.                                                                                                                                                |

Viewer defects found during browser QA and fixed:

- `scrollIntoView` scrolled the whole page when the list followed playback;
- "Show all" with Follow on selected the last cord and faded the others;
- pausing by clicking the canvas left the play icon stale;
- the two `<summary>` toggles and the two checkbox labels were under 24 px on phones (WCAG 2.2, 2.5.8).

## 4. Research findings

DOIs were checked on 2026-11-28 through the doi.org handle API (all 20 registered). Titles below come from each DOI's registered metadata. Content claims are limited to what this project uses each source for.

| Source                                                                                                                                                                                                                                 | Used for                                                                                                                                                                                          |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Locke, L. L. (1912). The ancient quipu, a Peruvian knot record. _American Anthropologist_ 14(2), 325–332. [10.1525/aa.1912.14.2.02a00070](https://doi.org/10.1525/aa.1912.14.2.02a00070)                                               | **Evidence:** the decimal reading of knots (single knots in higher places, long knots usually in the units place, figure-eight as one). It is the rule `knots.py` implements.                     |
| Ascher, M., & Ascher, R. (1969). Code of ancient Peruvian knotted cords (quipus). _Nature_ 222, 529–533. [10.1038/222529a0](https://doi.org/10.1038/222529a0)                                                                          | Background to the recording conventions.                                                                                                                                                          |
| Ascher, M., & Ascher, R. (1972). Numbers and relations from ancient Andean quipus. _Archive for History of Exact Sciences_ 8(4), 288–320. [10.1007/bf00328435](https://doi.org/10.1007/bf00328435)                                     | **Evidence:** relations between cord values. These are the basis of the `sum_check` diagnostic, which is kept diagnostic-only.                                                                    |
| Ascher, M., & Ascher, R. _Code of the Quipu_ (1981; ISBN 9780486295541; reviewed in _Isis_ 73(2), [10.1086/352998](https://doi.org/10.1086/352998)). Their _Databooks_ (1978, 1988; [Cornell](https://courses.cit.cornell.edu/quipu/)) | **Evidence:** knot positions are measured from the attachment at 0.5 cm precision. The color operators are `-` (barber pole), `:` (mottled) and `/` (segments along the cord), matched by ranges. |
| Ascher, M. (2005). How can spin, ply, and knot direction contribute to understanding the quipu code? _Latin American Antiquity_ 16(1), 99–111. [10.2307/30042488](https://doi.org/10.2307/30042488)                                    | Ply and knot direction are shown as recorded (texture lean, direction in the inspector) and never interpreted.                                                                                    |
| Conklin, W. J. (1982). The information system of Middle Horizon quipus. _Annals of the New York Academy of Sciences_ 385, 261–281. [10.1111/j.1749-6632.1982.tb34269.x](https://doi.org/10.1111/j.1749-6632.1982.tb34269.x)            | Construction and attachment. Recto and verso are recorded, but they have no agreed geometric definition, so the measured layout's depth offset is an **interpretation**.                          |
| Urton, G., & Brezine, C. J. (2005). Khipu accounting in ancient Peru. _Science_ 309, 1065–1067. [10.1126/science.1113426](https://doi.org/10.1126/science.1113426)                                                                     | **Hypothesis-level** reading of hierarchical sums. The viewer shows a subsidiary sum next to the cord value as a comparison, not as a claim.                                                      |
| Urton, G. (2005). Khipu archives: duplicate accounts and identity labels in the Inka knotted string records. _Latin American Antiquity_ 16(2), 147–167. [10.2307/30042809](https://doi.org/10.2307/30042809)                           | Motivates the similarity-set comparison in the viewer. Any match is a compatible structure, not a proven duplicate.                                                                               |
| Hyland, S. (2024). _Knot anomalies on Inka khipus: revising Locke's knot typology._ Zea Books. [10.32873/unl.dc.zea.1617](https://doi.org/10.32873/unl.dc.zea.1617)                                                                    | Anomalous knots are kept as recorded and not "corrected". A knot whose value fits no place is shown in a `?` row.                                                                                 |
| Brezine, C. J., Clindaniel, J., Ghezzi, I., Hyland, S., & Medrano, M. (2024). A new naming convention for Andean khipus. _Latin American Antiquity_ 35(4), 1039–1044. [10.1017/laq.2023.71](https://doi.org/10.1017/laq.2023.71)       | Keep `KH` identifiers on every output; the viewer shows QU and KH in its title, and source cord and knot IDs in the inspector.                                                                    |
| FitzPatrick, M. (2024). New insights on cord attachment and social hierarchy in six khipus from the Santa Valley, Peru. _Ethnohistory_ 71(4), 443–469. [10.1215/00141801-11266328](https://doi.org/10.1215/00141801-11266328)          | Attachment side is shown in the inspector as recorded (recto or verso) and not used to infer rank.                                                                                                |
| Medrano, M., & Khosla, A. (2024). How can data science contribute to understanding the khipu code? _Latin American Antiquity_. [10.1017/laq.2024.5](https://doi.org/10.1017/laq.2024.5)                                                | Context for computational comparison over OKR data.                                                                                                                                               |
| OKR Team (2025). _The Open Khipu Repository_ v2.1.0 [dataset]. Zenodo. [10.5281/zenodo.18025748](https://doi.org/10.5281/zenodo.18025748)                                                                                              | Upstream of the Open Quipu tables used here.                                                                                                                                                      |

Further context, cited only to mark the boundary between structure and meaning:

- Urton (1998), _Ethnohistory_ 45(3), [10.2307/483319](https://doi.org/10.2307/483319);
- Brezine (2008), _Oxford Handbook of the History of Mathematics_, [10.1093/oso/9780199213122.003.0021](https://doi.org/10.1093/oso/9780199213122.003.0021);
- Salomon (2013), _Writing as Material Practice_, [10.5334/bai.b](https://doi.org/10.5334/bai.b);
- Hyland, Ware & Clark (2014), _Latin American Antiquity_ 25(2), [10.7183/1045-6635.25.2.189](https://doi.org/10.7183/1045-6635.25.2.189);
- Urton & Chu (2015), _Latin American Antiquity_ 26(4), [10.7183/1045-6635.26.4.512](https://doi.org/10.7183/1045-6635.26.4.512);
- Hyland (2017), _Current Anthropology_ 58(3), [10.1086/691682](https://doi.org/10.1086/691682);
- Medrano & Urton (2018), _Ethnohistory_ 65(1), [10.1215/00141801-4260638](https://doi.org/10.1215/00141801-4260638).

These works propose that some khipus carry non-numeric or narrative information. Nothing here reads any record that way.

Not cited because they could not be verified: an Urton 1994 article and a 2024 Clindaniel paper that a search suggested. Clindaniel's 2019 thesis ([Harvard DASH](https://dash.harvard.edu/handle/1/42029631)) and the open tools listed in the [previous note](2026-11-27-quipu-visual-reconstruction.md#2-state-of-the-art) remain the computational baseline.

### Evidence, interpretation and hypothesis in the outputs

| Shown                                                                                                             | Status                                              | Where it is labelled                                      |
| ----------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- | --------------------------------------------------------- |
| Cord values, knot types, S/Z, cluster positions, color codes, color ranges, termination, ply, top cords (class T) | Evidence (recorded)                                 | "measured" chips; source IDs in the inspector             |
| Knot place from `value_type` / turns                                                                              | Evidence-derived; unknown when inconsistent         | Inspector "Place"; `?` row in print                       |
| Turns of a long knot from its value                                                                               | Interpretation (Locke's units reading)              | `from_value` in the model; inspector "Turns … from value" |
| Knots of one cluster spread 0.4 cm apart                                                                          | Interpretation (only the cluster start is recorded) | Translucent or hollow knot; "inferred" chip               |
| Imputed lengths (group, record or corpus median)                                                                  | Interpretation                                      | Translucent cord; "imputed" chip                          |
| Even split of a color change without ranges                                                                       | Interpretation                                      | `even_split` band; inspector note                         |
| Expanded layout columns; recto/verso depth in measured layout                                                     | Interpretation (display convention)                 | Page description and help                                 |
| Subsidiaries of top cords rising                                                                                  | Interpretation                                      | Data contract and this report                             |
| Sum of subsidiaries next to a cord value                                                                          | Hypothesis-compatible comparison                    | Shown as a plain number, no verdict                       |

## 5. Improvements implemented

- **Scene `quipu-scene/0.2`:** additive (see the [data contract](../data-contract.md#quipu-scene02)). The renderer accepts 0.1 and 0.2.
- **`knots.py`:** one rule for knot place and drawn turns, used by the 3D model, `illustrated` and the print layouts.
- **Color bands along cords** in 3D and `illustrated`, with ring marks at each boundary in 3D. The primary cord has its recorded color.
- **Termination:** blunt ends for broken and cut cords. The inspector reports the end and whether the length is a minimum.
- **`validate_scene()`:** a malformed scene fails early with a reason.
- **`validate_corpus.py`:** the corpus-wide source-to-model check with timings.
- **Viewer:** animation, inspector, keyboard, responsive layout (section 6).

## 6. 3D visualization and animation

- **Reading order.** The primary cord comes first. Then each pendant follows, left to right by its drawn position, and is followed by its subsidiaries in the order they hang (`buildSequence`, pre-order, safe against cycles).
- **Step.** Each step grows its cord over the first 60 % of the step (loops, then tube, through `geometry.setDrawRange`). Then its knots appear one by one. A whole quipu takes about 12 s at 1×, within 0.08–0.7 s per cord. Speeds are 0.5× to 4×.
- **Transport.** Reset, previous, play or pause, next, show all, a scrubber with "n / N", speed, and Follow. Follow selects the cord being drawn and keeps the cord list scrolled to it, without moving the page.
- **Selection.** Click a cord or a knot on the canvas, a row in the cord list, or a relation or knot button in the inspector. Selecting a cord that is not yet drawn moves the timeline so it shows.
  - The selected cord glows. With Focus on, other cords fade, except its ancestors and subsidiaries.
  - A knot gets a marker visible through other geometry.
  - Clicking the canvas while playing pauses.
- **Inspector.**
  - **Cord:** value, knot list, color bands with their range and source, attachment position and side, length with its source and end, ply, subsidiary sum, and relations (previous, parent, subsidiaries, next).
  - **Knot:** type, place, turns with their source, position, a past-the-end warning, direction, axis, cluster and `KNOT_ID`.
  - **Both:** the source cord ID and record IDs.
- **Keyboard.** Space plays or pauses. ←/→ move in reading order, ↑ goes to the parent, ↓ to the first subsidiary, and `[`/`]` to the previous or next knot. Home, End and Esc also work. Arrow keys move within the cord list. The help is in the page.
- **Accessibility.**
  - Skip link; labelled controls; an `aria-live` region that announces steps and selections.
  - Visible focus.
  - `prefers-reduced-motion` turns off autoplay and transitions.
  - Targets of at least 24 px (36 px desktop, 44 px under 640 px).
- **Layout.** Two columns down to 1,100 px. Below that, the canvas sits above the panels, which fill auto-fit columns. Under 640 px the transport wraps. No horizontal overflow at 375, 768 or desktop widths.
- **Performance.** The page renders on demand (only after a change or during playback) and uses a `ResizeObserver`. Measured in the desktop app's Chromium pane on QU0080/KH0083 (588 cords, `low` quality, 36 MB page):
  - the model was ready about 1.2 s after navigation;
  - steady playback ran at about 120 frames per second, with a worst frame of 9 ms and 0 frames over 33 ms;
  - the first window, which includes loading, had a 301 ms frame.

## 7. Code quality

- **Python:**
  - New and changed public functions have type hints and docstrings. Public entry points in `svg.py` gained missing docstrings.
  - An AST check of the changed files found no unused imports.
  - `python3 -m compileall` passes.
  - Lines stay within the repository's 120-character style; the code is not strict PEP 8 at 79 characters.
  - No linter (ruff, flake8, pyflakes) is installed. Adding one would be a new dependency, so it was not added (see recommendations).
- **Errors:** `RecordNotFound` and `ValueError` carry the reason, the CLI exits with status 1 and a message, and no library code exits the process.
- **JavaScript:**
  - `node --check` passes on every file.
  - The playback model is pure and tested; the viewer keeps one state object for mode, sets, selection and timeline.
  - The viewer grew from 510 to 920 lines (plus `timeline.js`, 124), for the features in section 6.
- **Formatting:** `npm run format:check` passes (Prettier 3.10.1).

## 8. Accuracy: the pipeline, stage by stage

| Stage               | Source → rule                                                                     | Check (all 588 records unless stated)                                                                                                                   |
| ------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ingestion           | Read-only SQLite at the pinned revision (`corpus.py`)                             | Revision recorded in every scene and in `validation.json`                                                                                               |
| Record              | `quipu.okr_ids` → `record_index`                                                  | 588 built, 17 without cords listed and raised as `RecordNotFound`                                                                                       |
| Cords and hierarchy | `cord`: level, parent, order, classification                                      | Cord set equals the source for every record; parents and levels equal independent SQL (5 test records)                                                  |
| Values              | `total_value` copied, never imputed                                               | Equals the source and the sum of accepted knot `knot_value_type` for all 52,706 cords                                                                   |
| Knots               | `accepted_knot` ⋈ knot table: type, direction, turns, `value_type`, cluster start | Knot count per cord equals the source (107,862 knots)                                                                                                   |
| Knot position       | Cluster `START_POS`; knots spread 0.4 cm within a cluster (interpretation)        | 337 knots lie past their cord's end, 254 of them on broken or cut cords; drawn at the end and labelled                                                  |
| Place and turns     | `knots.py` (section 3, rows 1–2)                                                  | Turns: 19,670 recorded, 4,238 from value, 163 unknown; unit tests cover each rule                                                                       |
| Color               | Ascher expression → palette; ranges from the cord-color table                     | 1,790 color-changing cords, 1,513 with full ranges; vertex colors contain every band color (test)                                                       |
| Geometry            | Lengths and knot distances along each cord's own path                             | Arc length equals recorded length within 0.01 cm (KH0002 test); per-knot and per-cord draw ranges are contiguous and cover each primitive (all records) |
| Render              | SVG and glTF from the same layout                                                 | All 2,940 SVGs (5 layouts × 588) render; differences from the committed renderer explained below                                                        |

**Regression against the committed renderer.** Every 2D layout was rendered for all 588 records, with the code at `HEAD` and with the new code, on the same 0.1 scenes, and the SVGs were compared with their hover text removed:

- **`measured` and `schematic`:** 138 records differ.
  - 32 differ only in hover text: a non-coil knot is no longer suffixed with `1`.
  - 106 differ only by added turn numbers beside long knots whose turns now come from their value.
- **`spaced` and `stretched`:** 193 and 162 records differ; 17 of them in hover text only. The rest reflow, because knots move to their recorded place (row 1) and because long knots without recorded turns now draw them (row 2). QU0004/KH0005 was checked visually: its 500 cord now shows a 5-turn knot in the hundreds row.
- **`illustrated`:** 343 records differ on 0.1 scenes and 581 on 0.2 scenes. The causes are the larger minimum width, coil turns, `EE` wraps and even-split bands, plus, with 0.2, recorded bands, primary color and blunt ends. QU0130/KH0133 and QU0001/KH0002 were checked visually. These differences were not classified record by record.

## 9. Testing methodology and results

All results are from 2026-11-28, Python 3.14.4 and Node 24.14.1. They were run from the repository root:

```sh
python3 -m unittest discover -s analysis/reconstruction -p 'test_*.py'   # 45 tests, OK
npm run test:viewer                                                      # 7 tests, 7 pass
python3 analysis/reconstruction/validate_corpus.py                       # 588 records, 0 failed, 82.5 s
npm run format:check                                                     # all files formatted
```

| Level                   | What is checked                                                                                                                                                                                                                                                                                                               | Where                                                                     |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Unit                    | Knot place and turns; color bands (recorded, gaps, overlaps, missing, absent); reading order, cycles, step phases, timeline transport                                                                                                                                                                                         | `test_pipeline_fidelity.py`, `visualization/tests/`                       |
| Source fidelity         | Five records chosen for coverage, checked against independent SQL: KH0002 (organizers' example), KH0133 (color ranges, broken cords), KH0340 (long knots above units), KH0532 (long knots without turns), KH0405 (top cords). Cords, parents, levels, values = knot sums, color ranges, primary color, termination, direction | `test_pipeline_fidelity.py` `SceneMatchesSource`                          |
| Integration             | Scene → `.glb`: one node per cord with its record; draw ranges cover each primitive; vertex colors carry each band; 0.1 scenes still draw; malformed scenes fail with a reason                                                                                                                                                | `ModelMatchesScene`, `SceneValidation`                                    |
| Rendering regression    | Organizers' KH0002 structure; one dot per single knot and one bar per turn; layout-only extras equal mesh extras; legend fits a narrow page                                                                                                                                                                                   | `test_reconstruction.py`                                                  |
| Data validation         | Every record: source cords, values, knot counts, scene validity, 3D draw ranges, coverage counts, timings                                                                                                                                                                                                                     | `validate_corpus.py` → `dataset/processed/reconstruction/validation.json` |
| Interaction, responsive | Browser checks (manual, scripted with DOM queries): playback, follow, finish, pause by click, cord and knot picking, empty-click clear, inspector content, keyboard handlers, no console errors, no overflow at 375 / 768 / desktop, target sizes                                                                             | QU0001/KH0002, QU0130/KH0133                                              |
| Performance             | Build time per record; model build time; frame times in playback                                                                                                                                                                                                                                                              | `validate_corpus.py`; browser measurement (section 6)                     |

Measured timings:

- **Scene build:** median 0.06 s per record.
- **Both 3D layouts at `low`, built and checked:** median 0.03 s, slowest 1.14 s (QU0079/KH0082, 1,831 cords).
- **The whole corpus check:** 82.5 s.
- **Rendering all 2,940 SVGs:** 12.5 s.

## 10. Limitations and technical debt

- **2D color:**
  - `measured`, `schematic`, `spaced` and `stretched` draw only the first color of a cord; a footer says so.
  - The 277 color-changing cords without complete ranges are split evenly in 3D and `illustrated` (labelled).
- **Knot spread:** knot positions within a cluster are a convention. Only the cluster start is recorded.
- **Imputation:** broken and cut cords still feed the median used to impute missing lengths, so imputed lengths may be slightly short.
- **Top cords:** two physical forms of top cords (tied over the primary cord, or through it) are not modelled.
- **Orphans:** cords whose parent is outside the record are drawn tied to the primary cord. Their numbering restarts; this is pre-existing and labelled.
- **Measured layout:** its recto/verso depth offset is a display convention.
- **Page weight:** large records make heavy pages (36 MB for 588 cords at `low`; 131 MB for 1,831 cords at `medium`).
- **CDN:** the viewer loads Three.js r147 from jsDelivr, so it needs a network connection. r147 is old but pinned and works; upgrading means moving to ES modules.
- **Not tested:**
  - screen readers;
  - physical touch devices (touch was emulated);
  - Safari or Firefox (only the Chromium-based pane);
  - colour contrast, measured systematically.
- **Tooling:** no Python linter or type checker runs; there is no CI.
- **Animation:** knots appear whole, not wrap by wrap.

## 11. Recommendations

1. **Draw color bands in every 2D layout,** reusing `geometry.color_bands`, so the print layouts stop relying on a footer note.
2. **Exclude cords with `length_is_minimum` from the length medians** in `build_scene.py`, and report how many imputed lengths change. This changes experiment E-numbers, so record it as a decision.
3. **Ship the model as a separate `.glb`** next to the page, or stream it, for records over about 500 cords. Vendor Three.js under `visualization/` with its license so the viewer works offline.
4. **Add `ruff` (lint and format) and `pyright` or `mypy`** as development tools in a documented manifest, plus a CI job running the four commands in section 9.
5. **Test with a screen reader** (VoiceOver), on Safari and Firefox, and on one phone and one tablet. Measure contrast with an automated checker.
6. **Ask the dataset maintainers** about the 92 knots (60 coil, 31 figure-eight, 1 other) whose `value_type` fits no place. Keep them unknown until then.
