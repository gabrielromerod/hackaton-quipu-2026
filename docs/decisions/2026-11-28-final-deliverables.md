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

## Revision: scientific publication standard

Same day, the team adopted a scientific publication standard for `presentation/` (recorded in the root
[`AGENTS.md`](../../AGENTS.md)). The paper now states the research gap and three hypotheses (H1 pair excess, H2
specificity against placebos, H3 full template), adds a pipeline figure and an observed-versus-null figure with 95 %
intervals, adds an effect-size column (observed over null mean, derived in `build.py` rather than stored), and ends
with a Conclusions section that reports each hypothesis. The closure test moved from a hard-coded list into the
snapshot with its seed (1681) and command (`analysis/closure_study.py`); it comes from `docs/ranking-and-closure.md` on
the evidence branch and was not re-run.
Validated with `python3 presentation/build.py` (paper now 8 pages including the appendix; no overfull boxes or
undefined references), the 3 unit tests (now also checking a derived ratio) and `npm run format:check`; pages 1–5
were checked visually at 80 dpi. The pitch is unchanged.

## Revision: branch inventory and specificity study

Late on the same day the team asked for an inventory of all branches and a check of the reported findings before the
final review. The outcome is the [status note](../research/2026-11-28-analysis-status-and-specificity.md). It adds a
self-contained study, `analysis/huanuco_specificity.py`, because the 50/50 placebo band overlaps the Huánuco band and
the earlier comparison could not separate the two. The paper gains a share-profile figure, a specificity table and a
table of nine two-block windows; the pitch's results slide now shows the share profile. The paper also states that
groups always come from the catalog and that the corpus has 605 record slots. Validated with the full build (paper 10
pages, decks 10 slides, no overfull boxes or undefined references), 7 study tests, 3 build tests and
`npm run format:check`.

## Revision: one merged tree

Before committing, the team asked for everything in one place. `quipu-evidence-handoff`, `evidence-viewer` and
`react-viewer` were merged into `scientific-standards`; conflicts were in five documentation files and were resolved by
keeping both sides. The analysis, closure, branch, ranking and reconstruction commands were re-run on the merged tree
and reproduce the snapshot, so the paper no longer describes the evidence as unmerged or the closure test as not
re-run. The earlier statements in this record about unmerged branches describe the state before this revision. The two
generated reports from `react-viewer` stay tracked for now: the 3D catalog reads them and their generator,
`analysis/group_patterns.py`, is not in the repository.

## Revision: the paper as a story with two approaches

The team clarified that the analysis has two approaches of different size and focus, with the 3D viewer as their common
ground: the window statistics in the repository, and a second approach that Juan Aquino Espinoza is developing outside
it. The paper gains a section that tells the work in the order it happened (with a five-step figure), a subsection
naming both approaches and the shared instrument, and an interpretation subsection with three readings of the balance
result. The second approach is the group-by-group similarity whose script is missing from the repository. It has its own subsection, `presentation/paper/approach-2.tex`, written as a draft template: figures read from the committed report are labelled as not reproduced, and `\todojuan{...}` markers show what its author must add. No result depends on it. The viewer's build and check history is in the [viewer process note](../research/2026-11-29-viewer-scientific-process.md). On the merged tree the 3D
catalog was opened in a browser: a record page, a catalog group selection and the Huánuco comparison with its match
cards loaded with no console errors.

A later commit on `react-viewer` (`37527a2`, a React and Vite port of the 3D viewer) was merged on 2026-11-29 after the team confirmed it; its sources were formatted with Prettier.

On 2026-11-29 the paper gained a section on how the 3D models are built (scene, layout, meshes, glTF, with counts and timings from the corpus validation) and a paragraph on what the instrument makes possible. The pitch was updated to match: two sizes of reading, the model pipeline on the viewer slide, the group-by-group base rate in place of the segmentation bullet, the three readings of the balance result, and each member's part on the team slide.

A further revision on 2026-11-29 aligned both documents with the event rules: the paper has a table mapping the six deliverables and four evaluation criteria to its sections, a paragraph presenting the reconstruction library and the `quipu_renderer` package (standard library only, one public class), and a fuller statement of each member's contribution; the pitch names the two libraries on the viewer slide, states that the answer is to question 2 with question 3 as control, and points to the public repository, license and AI-use declaration.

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
