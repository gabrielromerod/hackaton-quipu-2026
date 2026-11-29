# Final deliverables: LaTeX paper, bilingual Beamer pitch, Git progress log

Date: 2026-11-28. Status: accepted.

## Context

The jury needs a repository with reproduction steps, a live pitch (5 minutes plus questions, in Spanish or English),
slides with an accessible link, corpus-use documentation and the guiding question answered
([event rules](../reference/event-rules.md)). The rules conflict on pitch length: sections 11 and 13 give 5 minutes plus
3 of questions, the Sunday schedule gives 3 plus 2. The team asked for a LaTeX paper, a pitch in English and Spanish,
the members listed, a progress log built from commits, the hackathon's visual style, and nods to the team name
Coinage (Age of Empires).

The research results live on two teammate branches (`quipu-evidence-handoff` at `a62f7e3`, `evidence-viewer`) that
are not merged into `main` at this date.

## Decision

- New `presentation/` workspace with one build entry point, `python3 presentation/build.py`.
- **Paper:** English, `article` class. **Pitch:** Beamer 16:9, one shared body with `\tr{EN}{ES}`, compiled twice.
  Two slides are marked `\cut` for the 3-minute version.
- **Toolchain:** Tectonic 0.17.0 (XeTeX), chosen over a full TeX Live install because it fetches only the packages
  used and needs no administrator rights.
- **One source for numbers:** `presentation/data/results-snapshot.json` records each value with its source branch,
  commit and command; `build.py` writes LaTeX macros from it. Values were re-run from a clean export of
  `quipu-evidence-handoff` (`analysis/run.py --permutations 999 --seed 1549`, `analysis/rank_experiment.py`) and
  checked against the branch documentation; segmentation values come from `docs/refined-segmentation.md` on that
  branch and were not re-run (they need scikit-learn and XGBoost).
- **Progress log:** `presentation/progress/build_progress.py` reads every `origin` branch, deduplicates by SHA,
  converts times to America/Lima and writes Markdown (tracked) and a LaTeX table for the paper appendix (generated).
  It prints author names only.
- **Brand:** the official kit from <https://hackatonquipu.com/brand> is stored unchanged in
  `presentation/assets/brand/` with its provenance. Titles use IM Fell English; body text and numbers use EB Garamond
  with lining figures, because IM Fell English only has old-style figures.
- **Game references:** vocabulary only (ages, resources, wonder, "gg, wp") and an original TikZ emblem. No game
  artwork, logos or fonts.

## Tradeoffs

- The PDFs and corpus-derived figures are not tracked (`presentation/dist/`, `presentation/generated/`): the corpus
  must not be redistributed outside the event, and builds stay reproducible. The slides therefore need a separate
  accessible upload.
- The snapshot copies numbers from unmerged branches. If those branches change, the snapshot must be updated by hand.
- The brand kit states no license; it is used only for this event's deliverables.

## Validation

On 2026-11-28: `python3 presentation/build.py` regenerated the progress log (15 commits, 4 branches), the macros and
two figures, and compiled `paper.pdf` (6 pages) and both decks (10 slides each) with no undefined references or
overfull boxes in the decks. Every page was checked visually at 70–90 dpi. `python3 -m unittest discover -s presentation/tests`
(3 tests) passed, including a check that every `\R…` macro used in the paper and pitch is defined. `npm run
format:check` passed; the generated progress log is excluded from Prettier.

## Affected documents

[`presentation/README.md`](../../presentation/README.md), [root README](../../README.md) (status, repository map,
AI-use declaration), [documentation index](../README.md), [`.gitignore`](../../.gitignore).
