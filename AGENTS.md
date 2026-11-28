# Repository working instructions

These instructions apply throughout this repository. Read any more specific `AGENTS.md` before editing its subtree.

## Read and analyze before changing files

1. Read the root README, `docs/README.md`, the relevant workspace README, and the latest applicable decision or research note.
2. Inspect the current files and Git status. Preserve unrelated user changes.
3. Identify the problem, evidence, assumptions, affected paths, data dependencies, and acceptance criteria. State a short ordered plan before nontrivial work. Resolve routine choices within the user's authorized scope; ask only about material missing requirements.
4. Verify current primary documentation before using a new dependency, API, or version-sensitive behavior. Record the URL, version, and date checked. Do not treat an old note as current without checking the implementation and source.
5. Implement the smallest coherent change, validate it, and update affected documentation in the same change.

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

## Scientific integrity

Preserve source hashes, revision, edition, QU and KH identifiers, cord hierarchy, and record boundaries. Missing values are not zero. Group spacing is repeated on cords and must be read once per group. Document filters, exclusions, thresholds, seeds, and uncertainty. Distinguish a compatible structure from a translation or proof of historical function. Preserve conflicting source statements and label them; do not silently resolve them.

## Documentation stays current

- `docs/README.md` is the entry point to current documentation; keep its links and status current.
- Update the relevant README and data contract alongside behavior, schema, path, dependency, or command changes.
- Record significant decisions in `docs/decisions/YYYY-MM-DD-topic.md`: context, decision, tradeoffs, validation, and affected documents.
- Date research results and record the actual dataset revision and commands. Mark superseded documents and link their replacement instead of maintaining competing current instructions.
- Distinguish observed results from proposed conventions. Never claim a command or test passed without running it.
- Update the root AI-use declaration when assistance expands to new work.

## Validation before completion

Run checks appropriate to the changed workspace. For documentation-only work, validate local links and paths; for corpus moves, verify upstream checksums; for schema changes, validate producer and consumer compatibility. Add meaningful tests when runtime behavior warrants them. Report the outcome, remaining limitations, and documentation changes. There is no application test command until an actual toolchain is introduced.
