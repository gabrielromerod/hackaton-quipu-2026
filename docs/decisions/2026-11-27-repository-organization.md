# Repository organization

Date: 2026-11-27. Status: current for workspace structure; dataset tracking policy superseded by the [dataset inclusion decision](2026-11-27-dataset-in-version-control.md).

## Context

The repository initially contained event references under `hack/` and downloaded data and PDF transcriptions under `dataset/`. It had no implemented application. The requested structure separates analysis and visualization, uses English documentation, and provides repository-wide working instructions.

## Decision

Use two top-level workspaces, `analysis/` and `visualization/`, with shared guidance under `docs/`. Keep the original corpus under `dataset/raw/open-quipu/`, original PDFs and page images under `dataset/sources/guides/`, and generated results under `dataset/processed/`. Keep an English dataset README in version control; ignore source and generated artifacts.

Move reference translations to `docs/reference/`, replace duplicate copies of rules with links, and use `docs/README.md` as the current documentation index. Preserve original licenses and scientific data. Source PDFs and page images remain in Spanish and are explicitly identified as originals; authored Markdown is English.

No framework, package manager, or runtime is introduced merely for organization. Workspace manifests and lockfiles will be added with an actual implementation.

## Validation

Verify Markdown links, upstream corpus checksums, SQLite integrity, translated section coverage, and Git ignore behavior after migration. No application tests exist at this stage.
