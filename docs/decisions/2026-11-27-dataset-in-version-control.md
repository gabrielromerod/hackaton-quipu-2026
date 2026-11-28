# Include research inputs in version control

Date: 2026-11-27. Status: current.

## Context

The initial repository policy excluded all dataset contents except its README. As a result, GitHub and fresh clones lacked the corpus and original guides. The repository owner explicitly requested uploading the complete repository, including the dataset.

## Decision

Track the existing pinned Open Quipu snapshot in `dataset/raw/open-quipu/` and the original PDFs and rendered images in `dataset/sources/guides/`. Preserve source bytes, upstream licenses, and the checksum manifest. Keep generated results under `dataset/processed/`, operating-system files, secrets, caches, and build artifacts ignored.

Use regular Git for the current snapshot: its largest file is 51,417,088 bytes, below GitHub's 100 MiB per-file limit. No Git LFS setup is required for these files. Consult the [GitHub file-size documentation](https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-large-files-on-github) before adding larger snapshots; checked on 2026-11-27.

This replaces only the dataset exclusion policy in the [repository organization decision](2026-11-27-repository-organization.md). Source licenses and event usage conditions remain applicable.

## Validation

Before publishing, verify the upstream SHA-256 manifest, SQLite integrity, local documentation links, and staged file inventory. After pushing, compare the remote commit and dataset tree with the local commit.
