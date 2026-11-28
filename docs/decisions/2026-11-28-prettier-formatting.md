# Prettier formatting

Date: 2026-11-28. Status: current. Revised the same day: the setup moved from `visualization/` to the repository root (see [Revision](#revision-repository-root)).

## Context

The team asked for the project to support Prettier. The repository has no JavaScript application or package manager yet. The only web source files are the 3D viewer's `viewer.html`, `viewer.css` and `viewer.js`, now in `visualization/quipu_renderer/web/`; the rest of the code is Python, which Prettier does not format. [AGENTS.md](../../AGENTS.md) asks for dependencies scoped to the workspace that needs them and a committed lockfile.

## Decision

- Add Prettier as a repository tool: `package.json`, `package-lock.json`, `.prettierrc` and `.prettierignore` at the root. (First added to `visualization/`; see the revision below.)
- Pin the exact version 3.10.1 (`npm install --save-dev --save-exact prettier@3.10.1`), as the official install guide recommends, because even patch releases can change formatting. Source: <https://prettier.io/docs/install>, checked 2026-11-28; the npm registry listed 3.10.1 as `latest` that day.
- Use Prettier's defaults except `printWidth: 120`, which matches the line length of the Python sources.
- Provide `npm run format` (write) and `npm run format:check` (check, for CI), run from the repository root.
- Ignore `dataset/` (immutable corpus, source documents and generated outputs) and the lockfile.

## Tradeoffs

- A root manifest is the one dependency outside a workspace. It is a development tool only; no workspace imports it.
- The first repository-wide run changed whitespace, table alignment and emphasis markers (`*` to `_`) in existing Markdown, including the translated references. Their words and values are unchanged.
- Formatting expanded `viewer.css` from 49 to 278 lines (one declaration per line) and `viewer.js` from 303 to 492 lines. Behaviour is unchanged.
- The page template keeps working because its placeholders (`__TITLE__`, `__CSS__`, `__JS__`, `__DATA__`) are valid text, CSS and JavaScript tokens. Prettier adds a harmless `;` after `__JS__`.
- Python is not covered; a Python formatter would be a separate decision.

## Validation

Run on 2026-11-28:

- `npm run format:check` at the repository root reports "All matched files use Prettier code style!".
- `python3 -m unittest discover -s analysis/reconstruction -p 'test_*.py'` passed 15 tests (27 after PNG export, the print and illustrated layouts and the review regressions were added).
- A viewer page regenerated for QU0001/KH0002 has no placeholders left, and both inline scripts parse. It renders in the browser with no console errors.

## Revision: repository root

The team asked for the configuration at the repository root, where reviewers expect it, so that one command formats all Markdown, HTML, CSS, JavaScript and JSON. The four files moved unchanged except the package name and description; `.prettierignore` now excludes `dataset/`. The viewer files moved into `visualization/quipu_renderer/web/`, separating the web page from the Python modules. `Quipu.html()` reads them from there; its output is unchanged.

## Affected documents

- [Visualization README](../../visualization/README.md)
- [Documentation index](../README.md)
- [Root README](../../README.md)
- [Root AGENTS.md](../../AGENTS.md) (formatted only)
