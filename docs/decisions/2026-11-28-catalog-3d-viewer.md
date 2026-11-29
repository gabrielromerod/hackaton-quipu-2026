# 3D catalog, group navigation and color display

Date: 2026-11-28. Status: implemented.

## Context and decision

The demo used pre-exported pages and match previews limited to nearby groups and ten cords per group. The local server
now builds 3D pages from the read-only Open Quipu database. The group outline follows each contiguous run of the
catalog's group ID, and the selector keeps one entry per ID. Clicking a box applies the same selection as its group
button. Match cards animate the 3D meshes of the matching group and its descendants with one shared renderer. The
destination page highlights the matched group while keeping the full model in frame. Rendering resolution is reduced on
larger records. The Huánuco comparison page uses the original group rankings, including the complete exported shortlist.

The 3D viewer shows documented Ascher color ranges and exposes the original pattern in the inspector. This supersedes
the [even-split convention](2026-11-28-viewer-animation-and-pipeline-audit.md) for 3D geometry only. Color changes with
unavailable or conflicting ranges, and patterns whose combination is ambiguous, use gray in the model. Components and
any individual recorded ranges are available in the cord inspector. Primary-cord measurements and colors are scoped to
the source record, and a missing primary color uses gray. Attachment loops are schematic, with the recorded recto or verso
side reflected in the pendant's offset and named in the inspector. Rope bump texture requires a recorded ply. The 3D
model uses a slightly wider knot silhouette and contrasting shading while keeping the knot's
recorded type, position and turns. The hosted viewer fetches its glTF model as a binary asset. The WebGL canvas renders
during active input, playback, or cord motion. Dragging cords works in both background camera modes, and cord labels
are prepared on demand.

## Validation

- On Open Quipu revision `00f56d77`, `python analysis/reconstruction/validate_corpus.py` checked 588 records, 52,706 cords
  and 107,862 knots with zero failures. The database also has 17 entries without cords, which are excluded from the selector.
- KH0457 has four groups of 2, 46, 13 and 4 pendants. Its cord 2 has a three-component mottled expression, cord 58 has
  five source intervals, and cord 33 has two expressions without usable transition ranges.
- The browser check opened a matched record and verified the group deep link, catalog search, and the seven-group KH0005
  at 390 px. Regression tests cover a fragmented source group and the animation's group-only projection.

See the [visualization guide](../../visualization/README.md#browse-the-3d-catalog) and [data contract](../data-contract.md#3d-catalog-navigation-and-match-previews).
