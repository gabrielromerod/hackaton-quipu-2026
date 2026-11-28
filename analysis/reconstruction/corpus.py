"""Read-only access to the pinned Open Quipu corpus.

Paths are resolved from the repository root, never from a developer's home
directory. Every connection is opened read-only so the immutable corpus under
``dataset/raw/`` cannot be modified by accident.
"""

from __future__ import annotations

import os
import sqlite3
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
CORPUS_DIR = REPO_ROOT / "dataset" / "raw" / "open-quipu"
PROCESSED_DIR = REPO_ROOT / "dataset" / "processed" / "reconstruction"
CORPUS_REVISION = "00f56d77fd021ead55177dd046c34340638c2609"
EDITIONS = ("small", "medium", "large")

# Source namespaces used in Medium's ``cord_id`` (for example
# ``as1_as9:cord:3059018``) mapped to the Large source tables they came from.
NAMESPACE_TABLES = {
    "okr": {"cord": "okr_cord", "knot": "okr_knot", "knot_cluster": "okr_knot_cluster",
            "cord_cluster": "okr_cord_cluster", "primary": "okr_primary_cord"},
    "as1_as9": {"cord": "as1_as9_cord", "knot": "as1_as9_knot", "knot_cluster": "as1_as9_knot_cluster",
                "cord_cluster": "as1_as9_cord_cluster", "primary": "as1_as9_primary_cord"},
}


def edition_path(edition: str) -> Path:
    override = os.environ.get("OPEN_QUIPU_DIR")
    base = Path(override) if override else CORPUS_DIR
    path = base / edition / "quipus.sqlite"
    if not path.exists():
        raise FileNotFoundError(f"Corpus edition not found: {path}")
    return path


def connect(edition: str = "large") -> sqlite3.Connection:
    """Open an edition read-only with ``sqlite3.Row`` rows."""
    uri = f"file:{edition_path(edition)}?mode=ro&immutable=1"
    con = sqlite3.connect(uri, uri=True)
    con.row_factory = sqlite3.Row
    return con


def split_cord_id(cord_id: str) -> tuple[str, int]:
    """Return ``(namespace, numeric source CORD_ID)`` for a Medium cord_id."""
    namespace, kind, number = cord_id.split(":")
    if kind != "cord" or namespace not in NAMESPACE_TABLES:
        raise ValueError(f"Unexpected cord_id format: {cord_id!r}")
    return namespace, int(number)


def positive(value) -> float | None:
    """Interpret a source measurement: values <= 0 or empty mean "not recorded".

    The OKR source tables store unrecorded measurements as ``0`` in columns
    such as ``ATTACH_POS`` and ``CORD_LENGTH``. A zero centimetre cord length
    or position is not physically meaningful for these fields, so it is
    treated as missing. This rule is *not* applied to ``SPACING`` (a recorded
    zero spacing is a real observation) or to knot values.
    """
    if value is None or value == "":
        return None
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return number if number > 0 else None
