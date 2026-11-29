# The 3D viewer as a scientific instrument: process, checks and limits

Date: 2026-11-29 (America/Lima). Corpus: Open Quipu revision `00f56d77fd021ead55177dd046c34340638c2609`.

Both analysis approaches are inspected in the 3D viewer, so the viewer has to be trusted before any candidate is. This
note records how it was built, what was checked at each step, what failed, and what a viewer screenshot can and cannot
be cited for. Statements are tagged **verified** (run or read by the author of this note), or **reported** (stated by
the teammate who did the work, not re-run).

## The rule the viewer follows

A drawing may only show what the source records, or say that it is showing something else. Three consequences:

- **Measured or schematic, always labelled.** A length, attachment position or knot position taken from the source is
  drawn to scale. When the source has none, the viewer uses a schematic value and the inspector says so.
- **Unknown is not zero.** A cord without knots has no value; it is never drawn or summed as zero.
- **Groups come from the catalog.** Group outlines follow `okr_group_id`. The viewer never derives a group from color
  or from numerical similarity.

## Steps, in order

| Step | What was built                                                                                         | How it was checked                                                                                                                               | Status       |
| ---- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------ |
| 1    | Scene builder: one `quipu-scene/0.2` JSON per record, with a provenance label on every geometric field | Regression tests against the organizers' KH0002 example                                                                                          | **Verified** |
| 2    | 2D renderer: measured, schematic, printable and illustrated layouts                                    | Every knot countable in the print layout; five records compared with independent SQL                                                             | **Verified** |
| 3    | glTF export and Three.js viewer with playback and an inspector that shows source cord and knot IDs     | Pipeline audit against the SQLite source ([report](2026-11-28-quipu-pipeline-audit.md))                                                          | **Verified** |
| 4    | Corpus-wide validation                                                                                 | `python3 analysis/reconstruction/validate_corpus.py`: 588 records, 52,706 cords, 107,862 knots, 0 failures (78.6 s on the merged tree)           | **Verified** |
| 5    | 3D catalog server with catalog group outlines, match cards and the Huánuco comparison page             | 52 reconstruction tests; record page, group selection and Huánuco page opened in a browser on the merged tree with no console errors             | **Verified** |
| 6    | React and Vite port with a redesigned interface (branch `react-viewer`, commit `37527a2`)              | Checked by hand in a browser against four records and the Huánuco view, per its README; helper tests only; frame rate not measured on a real GPU | **Reported** |

## What failed and how it was fixed

- **"3D library couldn't load."** The pages loaded Three.js from a public CDN, so the viewer broke without a network
  path to it. Fix: Three.js r147, `GLTFLoader` and `OrbitControls` are vendored under
  `visualization/quipu_renderer/web/vendor/` with their license, and the server uses them when present (commit
  `65868be`). **Verified:** on the merged tree the pages load with the local scripts.
- **The Huánuco comparison lost its general form.** A teammate reported that for a while the page showed one fixed record instead of any record
  and any group. The current server ranks, for each of the seven reference groups, every catalog group of the same
  size, and links each match to its 3D model. **Verified** for the server-rendered page; **reported** for the React
  view.
- **Even color splits.** An early convention split a multi-color cord into equal bands. The 3D viewer now places bands
  from the recorded ranges and uses gray where a transition has no usable range; the original expression stays in the
  inspector. See the [catalog decision](../decisions/2026-11-28-catalog-3d-viewer.md).

## What a screenshot can be cited for

- **Yes:** the order of cords, their catalog group, recorded colors, knot types and counts, recorded values, parent and
  subsidiary links, and which fields are measured.
- **With the label visible:** lengths and knot positions when they are schematic; recto or verso offsets, which are an
  interpretation.
- **No:** similarity. A match card shows the nearest group under a distance; a nearest group always exists. Whether a
  kind of match is rarer than chance is a question for the statistics, not the picture
  ([status note](2026-11-28-analysis-status-and-specificity.md)).

## Known limits

- 337 knots are recorded past the end of their cord, 254 of them on broken or cut cords. They are drawn as recorded.
- The Huánuco reference model is schematic: its values, colors, order and subsidiaries are the event's; its lengths and
  knot shapes are illustrative.
- The similarity reports the catalog reads (`group-patterns.json`, `visual-search.json`) are precomputed. The first
  cannot be regenerated until its generator is in the repository (the export names `src/quipu/front_export.py`).
- The React port was merged on 2026-11-29. A later refactor of its sources (`f45eb0d`) was merged the same day. On the merged tree its 11 helper tests pass and the three API routes it reads (`/api/catalog.json`, `/api/<QU>_<KH>.json`, `/api/huanuco.json`) answer with HTTP 200. Its pages were not opened in a browser for this note, because that needs `npm install` in `visualization/react-viewer/`; its interaction checks are the manual ones its README lists.

## Reproduce

```sh
python3 analysis/reconstruction/validate_corpus.py
python3 -m unittest discover -s analysis/reconstruction -p 'test_*.py'
npm run test:viewer
python3 visualization/serve_3d.py --port 8766     # then open http://localhost:8766/
```
