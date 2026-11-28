# Automated visual reconstruction of quipu records

Date: 2026-11-27. Status: current. Corpus: Open Quipu commit `00f56d77fd021ead55177dd046c34340638c2609` (OKR 2.1.0). Authors: project team, with Claude Code assistance (see the root README AI-use declaration).

## Scope and terminology

The request was to reconstruct and visualize a "QTO" (quantity takeoff) from the three available datasets. The repository has no construction, BIM, or drawing-based quantity data. Its three datasets are the Small, Medium, and Large editions of Open Quipu. This study therefore reads "QTO" as **the quantity record a quipu encodes**: cords, hierarchy, knot values, colors, and spacing. The goal is a reproducible, automated drawing of that record that is as detailed as the evidence allows. If the term was meant to refer to another dataset, the dataset findings below do not apply.

A reconstruction is a structural rendering of recorded observations. It is not a translation and it does not prove historical function.

## 1. What the three datasets contain

Run `python3 analysis/reconstruction/profile_corpus.py` to regenerate the profile in `dataset/processed/reconstruction/profile.json`.

| Edition | Tables | Inventory                                  | Cords                                     | What it adds                                                             |
| ------- | ------ | ------------------------------------------ | ----------------------------------------- | ------------------------------------------------------------------------ |
| Small   | 2      | 600 QU                                     | 37,526 level-one                          | Order, value, color, group, spacing                                      |
| Medium  | 2      | 600 QU (583 with cords, 588 QU/KH records) | 52,706, levels −3…6                       | Hierarchy (`parent_cord_id`, `okr_level`), status fields, classification |
| Large   | 39     | Medium + 702-entry KH registry             | Medium + 54,403 OKR + 681 AS source cords | Physical measurements, knots, color intervals, RGB lookup                |

**Consistency.** Small's cords are exactly Medium's level-one cords: same IDs, no attribute mismatches. Small is a strict subset of Medium. Large's `quipu` and `cord` tables equal Medium's, so **Large is the only edition needed** for reconstruction.

**Record size.** Cords per record: median 42, interquartile range 20–96, 90th percentile 218, maximum 1,831 (QU0079/KH0082).

### Completeness of drawable attributes (Medium curated selection, joined to Large)

| Attribute                                    | Coverage                                                           | Note                                                                                  |
| -------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| Hierarchy                                    | 15 of 14,919 subsidiaries lack a parent                            | 3 records have an incomplete tree                                                     |
| `total_value`                                | 35,761 available; 16,811 `no_knots`; 134 other                     | A missing value is never zero                                                         |
| Color expression                             | 51,357 complete, 77 partial, 1,272 absent                          | 427 expressions use codes outside the 64-code palette (`MBW`, `DBW`, `LBW`, `MBT`, …) |
| Level-one attachment position (`ATTACH_POS`) | **3 of 37,526**                                                    | Pendant positions on the primary cord are effectively unrecorded                      |
| Group start/end on the primary cord          | 34,676 of 37,526 level-one cords                                   | `okr_cord_cluster.START_POSITION` / `END_POSITION`, in cm                             |
| Subsidiary attachment position               | 12,603 of 14,919                                                   | Often copied from the group start (see E2)                                            |
| Cord length                                  | 35,746 of 37,526 level-one; 14,626 of 14,919 subsidiaries          | Stored zero means not recorded                                                        |
| Knots                                        | 107,862 accepted; 107,700 with position; 93,459 with S/Z direction | Types: S 75,012, L 23,797, E 8,174, others 879                                        |
| Twist (S/Z)                                  | 29,748 of 37,526 level-one cords                                   |                                                                                       |
| Recto/verso                                  | 25,387 of 37,526 level-one cords                                   |                                                                                       |
| Primary cord length                          | 568 of 605                                                         |                                                                                       |

The palette lookup `okr_ascher_color_dc` gives an ISCC-NBS name and approximate RGB for each of 64 Ascher codes. It resolves 50,974 of 52,706 cord color expressions completely. Mottled (`:`), barber-pole (`-`), and multi-interval (`|`) expressions are common: 10,035, 2,220, and 1,790 cords.

### Achievable fidelity per record

| Tier               | Definition                                                                                                                                          | Records |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| T3 knot geometry   | Complete tree, ≥ 80% of level-one cords in groups with recorded extents, ≥ 80% of cords with recorded length, ≥ 80% of knots with recorded position | **540** |
| T2 measured layout | As T3, without the knot condition                                                                                                                   | 1       |
| T1 topology        | Complete tree, measurements insufficient                                                                                                            | 44      |
| T0                 | At least one subsidiary without a parent                                                                                                            | 3       |

**What can be shown, and with what precision.**

- Measured (cm): group positions along the primary cord, cord lengths, knot positions along each cord, and knot type, turns, and direction.
- Recorded as categories: color (approximate display RGB), twist, recto/verso, and up or down direction.
- Inferred: exact pendant positions inside a group, and the order of knots that share one recorded cluster position.

## 2. State of the art

Sources were checked on 2026-11-27. Paywalled papers were read through their abstracts only.

| Work                                                                                                                                                                                                                           | Method                                                                           | Relevance                                                                                                                                                                                  | Limitation                                                                                        |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| [Khipu Field Guide rendering](https://www.khipufieldguide.com/databook/KhipuRendering.html) (A. Khosla)                                                                                                                        | Object-oriented Python: cords and knots draw themselves to SVG, later tiled JPEG | Closest precedent. Draws knots with S/Z slashes, long and figure-eight knots, solid/barber/mottled colors, up and down cords, clusters, spacing, and dashed zero-length cords. 703 khipus. | Code not public. SVG with procedural mottling reached about 200 MB. Uses KFG Excel data, not OKR. |
| [KFG recording conventions](https://www.khipufieldguide.com/databook/ReadingKhipu.html)                                                                                                                                        | `1S(10.0,Z)` notation: knot position in cm from the attachment point             | Confirms how knot positions should be interpreted                                                                                                                                          |                                                                                                   |
| [MIT CSAIL KhipuDraw](https://projects.csail.mit.edu/khipu/apidocs/KhipuDraw-pysrc.html) (about 2007)                                                                                                                          | Python 2 to EPS/SVG/PDF in cm, with knot glyphs mirrored for Z                   | Harvard KDB, the ancestor of OKR                                                                                                                                                           | No upward cords, no license stated                                                                |
| [Open Quipu processing](https://github.com/open-quipu/quipus-processing)                                                                                                                                                       | Builds the editions; `schema.sql`                                                | Defines the input schema                                                                                                                                                                   | No drawing code                                                                                   |
| [OKR](https://github.com/khipulab/open-khipu-repository) and [Issue #1](https://github.com/khipulab/open-khipu-repository/issues/1)                                                                                            | SQLite source tables                                                             | Measurements                                                                                                                                                                               | Issue #1 reports alternative readings, and the KFG author describes OKR data as partly outdated   |
| [K-CAT toolkit](https://adafieno.github.io/khipu-computational-toolkit/)                                                                                                                                                       | Streamlit with a Plotly 3D cord viewer                                           | Shows that a 3D structural view is feasible                                                                                                                                                | Built on KFG data                                                                                 |
| [Medrano & Khosla 2024, _Latin American Antiquity_](https://www.cambridge.org/core/journals/latin-american-antiquity/article/how-can-data-science-contribute-to-understanding-the-khipu-code/E2D0E68A0515F3F9582A23C63693F4CE) | Ascher sum relations across about 650 khipus                                     | Sum relations characterize ≥ 74% of khipus and were used to rejoin fragments                                                                                                               | Abstract only                                                                                     |
| [KFG Ascher sums overview](https://khipufieldguide.com/notebook/analyses/ascher_sums_overview.html)                                                                                                                            | Pendant-pendant sum search                                                       | 8,088 occurrences in 158 khipus                                                                                                                                                            | KFG data                                                                                          |
| Medrano & Urton 2018, _Ethnohistory_ 65(1)                                                                                                                                                                                     | Matched Santa Valley khipus to a 1670 census                                     | Closest analog to comparing a khipu with the 1549 Huánuco record                                                                                                                           | Read from snippets only                                                                           |
| Contreras, [arXiv 2607.00185](https://arxiv.org/abs/2607.00185)                                                                                                                                                                | Audit of ML on OKR                                                               | Clusters can follow documentation and missingness rather than the objects themselves                                                                                                       | Unreviewed preprint, not read in full                                                             |
| Diffusion counting: [T2ICountBench](https://arxiv.org/abs/2503.06884), [GeckoNum](https://arxiv.org/html/2406.14774v3)                                                                                                         | Benchmarks                                                                       | State-of-the-art text-to-image models fail at exact counts                                                                                                                                 | No khipu-specific ControlNet study found                                                          |
| Missing-data encoding: [Song & Szafir 2019](https://cmci.colorado.edu/visualab/MissingData), [MacEachren et al. 2012](https://geography.wisc.edu/cartography/projects/publications/MacEachrenEtAl_2012_TVCG.pdf)               | Perception studies                                                               | Highlighting imputed values preserves trust; gaps bias interpretation                                                                                                                      |                                                                                                   |

No public CT, RTI, photogrammetry, or knot-recognition pipeline for khipus was found. Open Quipu links KFG photographs but does not distribute them.

## 3. Alternatives evaluated

### Experimental validation of inference rules

Run `python3 analysis/reconstruction/experiments.py`. It is deterministic and needs no seed.

| Experiment                                                                                       | Result                                                                                                                                                | Consequence                                                                                                                           |
| ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| **E1** Recorded `SPACING` vs. the gap between consecutive recorded group positions (5,549 pairs) | 66.8% exact, 80.3% within 0.5 cm, mean absolute error (MAE) 0.56 cm                                                                                   | The two recordings largely agree. Positions are used for layout and spacing is kept as a cross-check.                                 |
| **E2** Can pendant positions inside a group be validated?                                        | Of 1,113 subsidiary groups with ≥ 3 cords: 749 give every cord the same position, 148 span several parents, 216 lack positions, **0 are valid tests** | Within-group placement cannot be validated from this corpus. Linear interpolation is a labeled drawing convention, not a measurement. |
| **E3** Missing cord length, leave-one-out over 42,797 cords                                      | MAE: global median 10.6 cm; record median 7.6; same-level median 7.1; **group median 7.0**                                                            | Impute by group median, then record median, then global median. Draw imputed lengths dashed.                                          |
| **E4** Does a cord equal the sum of its subsidiaries?                                            | 461 of 5,135 evaluable parents (9.0%); 3,572 not evaluable because of missing values                                                                  | This relation is weak and must not fill missing values. Sum relations remain a hypothesis overlay for later work.                     |

All 588 records were built and rendered in both layouts without error, in 28 s total. Across the corpus the provenance labels were:

- **Attachment position:** recorded 13,877; interpolated within a recorded group 33,584; group start 421; ordinal fallback 4,824.
- **Cord length:** recorded 50,630; imputed 2,076.
- **Knot position:** recorded 57,221; spread within a shared cluster position 50,479; missing 162.

### Comparison

| Alternative                                                                                    | Faithful to records                                                  | Reproducible       | Automated            | Detail                                                                | Two-day feasibility  | Verdict                                            |
| ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ------------------ | -------------------- | --------------------------------------------------------------------- | -------------------- | -------------------------------------------------- |
| **A. Procedural 2D SVG from a provenance-labeled scene**                                       | High: draws only recorded or labeled values                          | Byte-deterministic | Whole corpus in 28 s | Knot type, turns, direction, position, color mode, twist, up and down | Implemented here     | **Recommended core**                               |
| B. Deterministic 3D tubes (Three.js `TubeGeometry` or Blender curves) driven by the same scene | High if it reuses the A scene                                        | High               | High                 | Adds ply, twist, thickness                                            | Medium               | Second view                                        |
| B′. Physics or knot-tying simulation                                                           | Medium: physics adds no information and can move positions           | Needs fixed seeds  | Medium               | Very high                                                             | Low (research-grade) | Rejected for now                                   |
| C. Diffusion or ControlNet photoreal images                                                    | Low: count and structure failures documented                         | Low                | High                 | Photoreal                                                             | Medium               | Labeled illustration only, never as reconstruction |
| D. Constraint or Bayesian imputation of values                                                 | Hypotheses only; E4 shows the subsidiary-sum relation is weak        | High if seeded     | Medium               | Adds values                                                           | Medium               | Optional overlay, kept separate from the records   |
| E. Computer vision on KFG photos (SAM 2, color sampling)                                       | Low to medium: no labels, uncalibrated color, images not distributed | Medium             | Low                  | Medium                                                                | Low                  | Reference photo link only                          |

## 4. Proposed system

```mermaid
flowchart LR
    L[("Large SQLite<br/>read-only")] --> B["build_scene.py<br/>join cords, measurements,<br/>knots, palette"]
    B --> S["quipu-scene/0.1 JSON<br/>every quantity labeled:<br/>recorded / inferred / missing"]
    E["experiments.py<br/>E1–E4"] -. chooses inference rules .-> B
    S --> R2["quipu_renderer svg.py<br/>measured, schematic, spaced, stretched, illustrated"]
    S -. same contract .-> R3["3D viewer (proposed)<br/>Three.js tubes"]
    S -. overlay .-> H["Hypothesis layer (proposed)<br/>Ascher sums, Huánuco match"]
```

1. **Scene builder** (`analysis/reconstruction/build_scene.py`, standard library only). It reads one QU/KH record from Large and joins Medium cords to source cords by namespace and ID, accepted knots to knot clusters, and color expressions to the RGB palette. It applies the E1–E3 rules and writes a scene that labels the provenance of every geometric quantity. Values and colors are never imputed.
2. **Contract**: the `quipu-scene/0.1` schema in the [data contract](../data-contract.md).
3. **Renderer** (`visualization/quipu_renderer/svg.py` since 2026-11-28; first written as `visualization/quipu-renderer/render_svg.py`; standard library only). It draws only what the scene states and encodes provenance visually:
   - open attachment dots for interpolated positions;
   - dashed lines for imputed lengths;
   - hollow knots for spread positions;
   - hatching for absent color, and a dotted fill for unknown codes;
   - `?` for a missing value and `–` for a cord with no knots.

   Every cord carries a hover tooltip with its full record. There are two layouts: measured (cm along the primary cord) and schematic (recorded order with group gaps, as in the organizers' guide). Two print layouts, spaced and stretched, were added on 2026-11-28 so that every knot and turn can be counted on paper; see the [visualization README](../../visualization/README.md#print-layouts-count-every-knot-by-eye). An `illustrated` layout draws the 3D expanded model in 2D as rope.

4. **Validation**: `python3 -m unittest discover -s analysis/reconstruction -p 'test_*.py'`. Nine tests check the organizers' KH0002 example (31 cords, 14/16/1 by level, top cords #7 and #14, cord #2 = 39 with children 2 and 1, 6.5 cm group gap), provenance labeling, and that a missing value is not drawn as zero.

### Proposed extensions, in priority order

1. Use `okr_ascher_cord_color.RANGE_BEG/RANGE_END` to place multi-interval colors at recorded positions. Only the first interval is painted now; each drawing says how many cords this affects, and the tooltip gives the full expression.
2. Add an HTML viewer with an interactive scene and a link to the KFG reference photo.
3. ~~Add a Three.js tube view generated from the same scene.~~ Implemented on 2026-11-27 as a glTF 2.0 exporter and a Three.js r147 viewer, now part of the `quipu_renderer` package; see the [visualization README](../../visualization/README.md#3d-model-model3dpy-geometrypy-gltfpy-web). On 2026-11-28 an expanded presentation layout and analyst-defined similarity sets were added.
4. Add a hypothesis overlay: Ascher pendant-pendant sums and Huánuco block matches, drawn as separate annotations.
5. Render the Huánuco reference record QU1001 from its separate download, labeling its spacing as illustrative.

## Limitations

- OKR may be outdated relative to KFG's corrected data (Issue #1). Alternative readings exist for some records.
- Display colors are ISCC-NBS centroids, not fibre measurements. The 427 expressions with unknown codes are shown as unresolved and not guessed.
- A stored measurement of 0 is treated as not recorded for positions and lengths. That is a convention; recorded zero spacing is preserved.
- Knots sharing one cluster position are spread 0.4 cm apart for legibility and drawn hollow.
- Literature claims marked as abstract-only or snippet-only were not verified in full text.
