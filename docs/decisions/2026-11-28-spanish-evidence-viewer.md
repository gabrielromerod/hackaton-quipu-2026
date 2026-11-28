# Spanish, dependency-free evidence viewer

Date: 2026-11-28.

## Context

The hackathon jury values Spanish-language, intuitive interfaces that compare metrics and show what worked, what did not and why, and the team wants each quipu viewable in 3D. `AGENTS.md` requires English for UI text and asks to avoid frameworks without need.

## Decision

- The viewer's interface text is Spanish, by request of the team, as a deliberate exception to the English-only rule. Code, identifiers, comments and documentation stay in English. Wording lives in `visualization/evidence-viewer/js/copy.js` and `lib.js`; the back end emits no UI text except an English `summary` the viewer does not display.
- The viewer is plain HTML, CSS and ES modules with no build step or dependency. A framework can replace it later without changing the contract in [front-back-contract.md](../front-back-contract.md).
- 3D pages are built on demand by a local standard-library server (`visualization/serve.py`) instead of being pre-generated: a medium 3D page ranges from 1 MB to over 100 MB, and 588 records would not fit a repository or a demo laptop.
- Verdicts (`works`, `partial`, `fails`, `not_evaluable`) are assigned by documented rules in `analysis/export_metrics.py`, not by the front end.

- The look follows the event page: black ink on white paper, tokens read from its stylesheet on 2026-11-28 (`--ink #111`, `--paper #fff`, `--muted #6e6e6e`, IM Fell English, UnifrakturMaguntia). Cords default to grayscale; recorded colors are one switch away.

## Tradeoffs

- In grayscale mode different recorded colors can map to similar grays, so color differences are weaker; the exact expression stays in each cord's tooltip and detail.
- The fonts come from Google Fonts, so the first load needs internet; without it the page falls back to Times New Roman.

- 3D needs the local server and an internet connection (Three.js CDN); a static deployment shows everything except 3D.
- The 3D viewer and renderer documentation remain in English.
- Verdict rules are simple thresholds against a shuffled-data null, with no multiple-comparison adjustment.

## Validation

Pages checked in the in-app browser on 2026-11-28; export and metrics covered by `python -m unittest discover -s analysis`.

## Affected documents

[front-back-contract.md](../front-back-contract.md), [visualization README](../../visualization/README.md), [analysis README](../../analysis/README.md).
