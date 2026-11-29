# Final deliverables: paper, pitch and progress log

Team **Coinage**'s submission for the jury of the Global Quipu Hackathon 2026: an English paper, a 5-minute pitch in
English and Spanish (with a 3-minute cut), and a progress log generated from Git. The design follows the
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
| `paper/approach-2.tex`                     | Draft template for Approach 2 (group similarity); its author replaces each `\todojuan{...}` marker                     |
| `pitch/pitch-body.tex`                     | Shared slide content; `\tr{English}{Spanish}` selects the language                                                     |
| `pitch/pitch-en.tex`, `pitch/pitch-es.tex` | English and Spanish decks                                                                                              |
| `pitch/script-en.md`, `pitch/script-es.md` | Speaker scripts with timings, the 3-minute cut, and likely questions                                                   |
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

## Before presenting

1. Update `data/results-snapshot.json` if teammates' branches change, then rebuild.
2. Attach the rebuilt `dist/*.pdf` to a [GitHub release](https://github.com/gabrielromerod/hackaton-quipu-2026/releases). The rules require an accessible link to the slides; the current one is [`deliverables-2026-11-29`](https://github.com/gabrielromerod/hackaton-quipu-2026/releases/tag/deliverables-2026-11-29).
3. Rehearse with the scripts; the demo slide allows 15 seconds of live viewer.
