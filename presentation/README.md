# Final deliverables: paper, pitch and progress log

Team **Coinage**'s submission for the jury of the Global Quipu Hackathon 2026: an English paper, a 5-minute pitch in
English and Spanish, a timed 3-minute script in Spanish, and a progress log generated from Git. The design follows the
[hackathon brand](assets/brand/SOURCE.md). The team name nods to the "ages" of real-time strategy games: each part of
the pitch advances an age (Dark, Feudal, Castle, Imperial, Wonder). All drawings are original TikZ; no game artwork is
used.

## Build

From the repository root:

```sh
python3 presentation/build.py            # progress log, macros, figures, and the three PDFs
python3 presentation/build.py --no-pdf   # everything except LaTeX
```

Check the build helpers with `python3 -m unittest discover -s presentation/tests`.

Outputs go to `presentation/dist/` (`paper.pdf`, `pitch-en.pdf`, `pitch-es.pdf`), which Git ignores. Corpus-derived
figures go to `presentation/generated/`, also ignored, because the corpus must not be redistributed outside the event.

Requirements, checked on 2026-11-28:

- Python 3.10+ and Git.
- On Windows, install `tzdata` with `python -m pip install tzdata` if Python cannot load `America/Lima`.
- [Tectonic](https://tectonic-typesetting.github.io/) 0.17.0 (`brew install tectonic`). It compiles with XeTeX and
  downloads the TeX packages and fonts it needs on first use.
- For figures: `rsvg-convert` (librsvg 2.62.3, `brew install librsvg`) and the pinned corpus under `dataset/raw/`.
  Without them the documents show a placeholder box instead of the figure.

## Layout

| Path                                       | Contents                                                                                                               |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| `build.py`                                 | Build entry point (see its docstring for the steps)                                                                    |
| `data/results-snapshot.json`               | Every number in the paper and slides, with source branch, commit and command. Edit numbers here, never in `.tex` files |
| `paper/paper.tex`                          | Paper (article class, English)                                                                                         |
| `paper/approach-2.tex`                     | Group-similarity demo, export provenance, and current reproducibility limits                                           |
| `pitch/pitch-body.tex`                     | Shared slide content; `\tr{English}{Spanish}` selects the language                                                     |
| `pitch/pitch-en.tex`, `pitch/pitch-es.tex` | English and Spanish decks                                                                                              |
| `pitch/script-en.md`, `pitch/script-es.md` | Speaker scripts with timings and likely questions. The Spanish script includes the three-minute run                    |
| `theme/coinage-common.tex`                 | Fonts, brand colors, emblem, icons and helpers shared by paper and pitch                                               |
| `theme/beamer-coinage.tex`                 | Beamer frame, age track, footline and the `\cut` marker                                                                |
| `progress/build_progress.py`               | Progress log generator: all `origin` branches, times in America/Lima                                                   |
| `progress/progress-log.md`                 | Generated progress log (Markdown), tracked so the team can read it on GitHub                                           |
| `assets/brand/`                            | Official brand kit files and their provenance                                                                          |

## Conventions

- **Numbers.** `build.py` turns each scalar in the snapshot into a macro named `R` plus the CamelCase path, with digits
  spelled out (`tests.pair4_windows.p` becomes `\RTestsPairFourWindowsP`).
- **3-minute cut.** Put `\cut` at the start of a frame title to label it "skip at 3 min". The rules give both 5 and 3
  minutes; see [the event rules](../docs/reference/event-rules.md).
- **Fonts.** Body text uses EB Garamond with lining figures. IM Fell English, the brand font, is used for titles only:
  it has only old-style figures, and its zero reads like the letter o.
- **Progress log.** Run `git fetch origin` first so teammates' branches are current. The log prints author names only.

## Submission review

The [official rules](https://hackatonquipu.com/bases-y-reglas.md) accept a live local demo. Sections 11 and 13 say
five minutes of speaking and three of questions. The detailed schedule in section 18 says three and two. The timed
[Spanish short script](pitch/script-es.md#three-minute-script-spanish) includes 15 seconds for the demo.

| Item                                | Status and next step                                                                                                                                                                                                                                                                              |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Repository and question             | The public repository has MIT-licensed code, reproduction commands and an AI-use declaration. Level 2 is primary and Level 3 provides the controls.                                                                                                                                               |
| Live demo                           | Follow the [React run instructions](../visualization/react-viewer/README.md#run). Open [QU0124 / KH0127](http://127.0.0.1:5173/#/QU0124_KH0127) before the pitch. Select G8, inspect one suggested match, and keep the [Huánuco reference](http://127.0.0.1:5173/#/huanuco) open in a second tab. |
| Slides and paper                    | The [public release](https://github.com/gabrielromerod/hackaton-quipu-2026/releases/tag/deliverables-2026-11-29) contains an earlier set of PDFs. Build to `dist/` for the reviewed copies. Check the exact slide link in the submission form.                                                    |
| Remote backup                       | Remote teams must also submit a demo video under the official rules. Confirm the video and its link in the submission form if applicable.                                                                                                                                                         |
| Corpus use                          | The paper's Data and corpus use section records the source revision, denominators and filters. The repository and release source archives already include corpus files and precomputed exports. The existing release PDFs describe corpus-derived figures.                                        |
| Reproducibility of group similarity | The React viewer can display the committed export. Juan still needs to supply the generator the export names, `src/quipu/front_export.py`, and its tests to reproduce the combined scores and families. The paper keeps those results separate from its independently tested analytical claims.   |

Written organizer authorization for public redistribution has not been verified. Ask the organizers to confirm the
scope for the upstream snapshot, their source materials, the exports and the corpus-backed API, models and figures.
Use the local demo for the jury while this is pending. If authorization is unavailable, the repository owner needs
to coordinate a public code-only release with the organizers and address historical Git revisions, tags and release
archives that contain the files. See the [dataset guide](../dataset/README.md).
