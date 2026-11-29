# Repository working instructions

These instructions apply throughout this repository. Read any more specific `AGENTS.md` before editing its subtree.

## Read and analyze before changing files

1. Read the root README, `docs/README.md`, the relevant workspace README, and the latest applicable decision or research note.
2. Inspect the current files and Git status. Preserve unrelated user changes.
3. Identify the problem, supporting evidence, affected components, dependencies, constraints, and acceptance criteria before implementation. Plan nontrivial work, execute authorized tasks autonomously, and resolve routine decisions independently. Request clarification only when material ambiguity or risk prevents progress.
4. Verify version-sensitive APIs, dependencies, and technical assumptions against current official documentation and the installed implementation. Record source URLs, versions, and verification dates for significant technical decisions.
5. Implement the simplest complete solution that satisfies all acceptance criteria. Address root causes, reuse existing implementations, avoid speculative abstractions and temporary workarounds, and update affected tests and documentation within the same change.

## Navigate the monorepo

- `analysis/`: ingestion, transformations, statistics, scoring, experiments, notebooks, and analytical validation.
- `visualization/`: rendering, user interactions, charts, and application presentation.
- `docs/reference/`: source-backed reference material and explicitly labeled translations.
- `docs/decisions/`: dated architectural and workflow decisions.
- `docs/data-contract.md`: the boundary between analysis outputs and visualization inputs.
- `dataset/raw/`: immutable downloaded corpus snapshots.
- `dataset/sources/`: immutable source documents and their rendered images.
- `dataset/processed/`: generated outputs with provenance, parameters, and reproduction commands.

Keep research logic in analysis and rendering logic in visualization. Visualization consumes documented outputs rather than importing workspace internals or duplicating scoring rules. Shared code should become a small explicit package only after an actual shared need exists. Do not create speculative package trees or add a framework solely to make the repository look like a monorepo.

## Conventions

- Use English for all authored Markdown, comments, identifiers, filenames, and UI text. Preserve proper names and machine identifiers.
- Use lowercase kebab-case for documentation and directories; follow language conventions for source files. Keep established names such as `README.md`, `AGENTS.md`, and `LICENSE`.
- Use relative links inside repository documentation. Update every affected link and example when moving files.
- Keep original data, licenses, and source PDFs unchanged. Translate their content in separate labeled documents; never alter research values to translate them.
- Keep dependencies scoped to the workspace that needs them. Document tool versions and commit appropriate lockfiles when a toolchain is selected. Avoid duplicate dependencies and competing lockfiles for the same environment.
- Resolve data paths from documented configuration or the repository root; never hard-code a developer's home directory.
- Track the pinned corpus, original guides, and source images under `dataset/raw/` and `dataset/sources/`, preserving their licenses and bytes. Keep secrets, caches, builds, and generated results out of Git. Review staged files before committing.
- Do not commit, push, publish, or deploy unless requested or already authorized.
- Use descriptive, task-specific names for branches and worktrees, avoiding generic agent prefixes such as `codex/`, `claude/`, or `agent/`. For monorepo tasks such as `visualization/feature` or `analysis/debug`, use only the task name (`feature` or `debug`) as the branch name and create the worktree within the corresponding directory. Verify local and remote branches before creation to avoid naming conflicts, and never reuse or overwrite another user's branch or worktree without explicit authorization.

## Scientific integrity

Preserve source hashes, revision, edition, QU and KH identifiers, cord hierarchy, and record boundaries. Missing values are not zero. Group spacing is repeated on cords and must be read once per group. Document filters, exclusions, thresholds, seeds, and uncertainty. Distinguish a compatible structure from a translation or proof of historical function. Preserve conflicting source statements and label them; do not silently resolve them.

## Scientific publications and presentations

Treat `presentation/` (and `publication/`, if created) as a scientific research and communication environment, not an
export folder. Papers, reports and slides follow the standards of leading venues (NeurIPS, ICML, ICLR, IEEE, ACM,
Nature), adapted to the discipline and the target venue.

- **Narrative.** Problem, research gap, research question, hypotheses when appropriate, methodology, experiments,
  results, discussion, conclusions and limitations. Cover literature, data provenance, preprocessing, controls,
  baselines, metrics, statistical validation and reproducibility.
- **Evidence.** Every conclusion traces to evidence. Separate measured results, assumptions, interpretations and
  limitations. Never fabricate data, benchmarks, citations, significance or findings.
- **Figures.** Publication-quality scientific figures (method and pipeline diagrams, result comparisons with
  uncertainty, distributions), not decorative charts. Each important result gets a figure and, when useful, a companion
  table. Restrained palette, readable labels, meaningful legends, sensible scales, self-contained captions. Prefer
  TikZ/PGFPlots or Matplotlib with vector output, and keep the generating source in the repository.
- **Slides.** A scientific storyline, one central message per slide, supported by evidence or a diagram; do not paste
  manuscript paragraphs.
- **Traceability.** Every figure, table and number traces to a dataset, script, seed and command. In `presentation/`,
  numbers come only from `data/results-snapshot.json`. Before publishing, check numerical consistency, citations,
  figure and table references, and that conclusions follow from results. Follow the venue's format, citation, length
  and accessibility requirements.

## Documentation stays current

- `docs/README.md` is the entry point to current documentation; keep its links and status current.
- Update the relevant README and data contract alongside behavior, schema, path, dependency, or command changes.
- Record significant decisions in `docs/decisions/YYYY-MM-DD-topic.md`: context, decision, tradeoffs, validation, and affected documents.
- Date research results and record the actual dataset revision and commands. Mark superseded documents and link their replacement instead of maintaining competing current instructions.
- Distinguish observed results from proposed conventions. Never claim a command or test passed without running it.
- Update the root AI-use declaration when assistance expands to new work.

## Validation before completion

Validate all changes using workspace-specific tests and checks, including documentation links, source checksums, schema compatibility, and integration behavior where applicable. Add regression tests for behavioral changes and defect fixes. Never bypass failing checks or weaken validation to achieve a passing result. Review the final diff and report executed checks, actual outcomes, unmet acceptance criteria, and remaining limitations. Do not declare completion while mandatory requirements remain unresolved.
