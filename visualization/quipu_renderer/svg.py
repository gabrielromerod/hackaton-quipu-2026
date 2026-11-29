"""2D SVG drawing of a ``quipu-scene`` (0.1 or 0.2) scene. Deterministic; standard library only.

It draws only what the scene states. Every recorded/inferred distinction comes from
the scene's ``*_source`` fields and is encoded visually (see the legend in the output).

Layouts:
* ``measured``  - horizontal position from ``attachment.position_cm`` on the
  primary cord (recorded group extents, interpolated inside groups);
* ``schematic`` - one slot per level-one cord in recorded order, with a gap
  between groups (the layout of the organizers' reconstruction guide).
Cord length and knot positions are in centimetres in both layouts.

Print layouts, drawn so that every knot and every turn can be counted by eye on paper:
* ``spaced``    - one column per cord (subsidiaries branch into their own columns) and one
  row per decimal place; knots are evenly spaced and not to scale;
* ``stretched`` - the same columns, with knot positions to scale along the cord, stretched
  until neighbouring knots no longer overlap. Each knot cluster starts at its recorded position
  and its knots follow one another; clusters still too close are moved down and counted.
Both wrap onto several rows of at most ``per_row`` columns.

* ``illustrated`` - a front view of the 3D ``expanded`` model drawn as twisted rope, with the
  viewer's tags; ``theme`` is ``"dark"`` or ``"light"``.
"""

from __future__ import annotations

import math
from collections import defaultdict
from html import escape

from .geometry import ABSENT_RGB, CM, UNRESOLVED_RGB, Path3, band_at, color_bands
from .knots import COIL_TYPES, knot_place, knot_turns  # noqa: F401  (knot_place is part of this module's API)
from .model3d import PRIMARY_RGB, STYLES, build_meshes

LAYOUTS = ("measured", "schematic", "spaced", "stretched", "illustrated")
MISSING_GREY = "#9a9a9a"
INK = "#2b2118"
PAPER = "#fbf7f0"


class Svg:
    def __init__(self):
        self.defs, self.body, self.patterns = [], [], {}

    def add(self, s):
        self.body.append(s)

    def pattern_for(self, color: dict) -> str:
        """Return a stroke paint for a color interval list (solid, mottled, barber pole, missing)."""
        intervals = color.get("intervals") or []
        if not intervals:
            return self._pattern("missing", lambda pid: (
                f'<pattern id="{pid}" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">'
                f'<rect width="6" height="6" fill="#e4e4e4"/><line x1="0" y1="0" x2="0" y2="6" stroke="{MISSING_GREY}" stroke-width="2"/></pattern>'))
        iv = intervals[0]
        if any(c["hex"] is None for c in iv["components"]) or not iv["components"]:
            return self.unresolved()
        hexes = [c["hex"] for c in iv["components"]]
        if iv["mode"] == "solid" or len(hexes) == 1:
            return hexes[0]
        key = iv["mode"] + ":" + ",".join(hexes)
        if iv["mode"] == "barber_pole":
            def build(pid):
                w = 4 * len(hexes)
                stripes = "".join(f'<rect x="{4 * i}" width="4" height="{w}" fill="{h}"/>' for i, h in enumerate(hexes))
                return (f'<pattern id="{pid}" width="{w}" height="{w}" patternUnits="userSpaceOnUse" '
                        f'patternTransform="rotate(35)">{stripes}</pattern>')
        else:  # mottled or other: deterministic speckle of the component colors
            def build(pid):
                dots = "".join(
                    f'<rect x="{(i * 3) % 6}" y="{(i * 5) % 8}" width="2" height="2" fill="{hexes[i % len(hexes)]}"/>'
                    for i in range(1, 8))
                return (f'<pattern id="{pid}" width="6" height="8" patternUnits="userSpaceOnUse">'
                        f'<rect width="6" height="8" fill="{hexes[0]}"/>{dots}</pattern>')
        return self._pattern(key, build)

    def unresolved(self):
        """A recorded color code that is absent from the OKR palette (e.g. MBT, MBW)."""
        return self._pattern("unresolved", lambda pid: (
            f'<pattern id="{pid}" width="6" height="6" patternUnits="userSpaceOnUse">'
            f'<rect width="6" height="6" fill="{MISSING_GREY}"/><circle cx="3" cy="3" r="1.2" fill="{PAPER}"/></pattern>'))

    def _pattern(self, key, build):
        if key not in self.patterns:
            pid = f"p{len(self.patterns)}"
            self.patterns[key] = pid
            self.defs.append(build(pid))
        return f"url(#{self.patterns[key]})"

    def to_string(self, width, height, background=PAPER):
        return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width:.0f} {height:.0f}" '
                f'width="{width:.0f}" height="{height:.0f}" font-family="Helvetica, Arial, sans-serif" role="img">'
                f'<defs>{"".join(self.defs)}</defs><rect width="100%" height="100%" fill="{background}"/>'
                + "".join(self.body) + "</svg>")


def order_label(c):
    """The cord's recorded order as text; "?" when the record has none (never an invented number)."""
    return "?" if c["order"] is None else str(c["order"])


def _plural(n, word):
    return f"{n} {word}" + ("" if n == 1 else "s")


def caveats(scene, unpositioned_knots=None, clamps_knots=False, draws_color_changes=False):
    """Footer lines for what a drawing cannot show. ``unpositioned_knots`` says what happens to
    knots without a recorded position (None: the layout does not use knot positions);
    ``clamps_knots``: knots past the recorded cord end are drawn at the end;
    ``draws_color_changes``: colour intervals along a cord are drawn as bands."""
    cords = scene["cords"]
    lines = []
    multi = sum(len(c["color"].get("intervals") or []) > 1 for c in cords)
    unranged = sum(len(c["color"].get("intervals") or []) > 1
                   and not all(iv.get("range_cm") for iv in c["color"]["intervals"]) for c in cords)
    if multi and draws_color_changes:
        if unranged:
            lines.append(f"{_plural(unranged, 'cord')} {'changes' if unranged == 1 else 'change'} color with no "
                         f"recorded range; the colors are drawn as equal parts.")
    elif multi:
        lines.append(f"{_plural(multi, 'cord')} {'changes' if multi == 1 else 'change'} color along the cord; "
                     f"only the first color is drawn "
                     f"(the tooltip gives the full color expression).")
    missing = sum(k["position_cm"] is None for c in cords for k in c["knots"])
    if missing and unpositioned_knots:
        lines.append(f"{_plural(missing, 'knot')} without a recorded position: {unpositioned_knots}.")
    past = sum(k["position_cm"] is not None and k["position_cm"] > c["length_cm"] for c in cords for k in c["knots"])
    if past and clamps_knots:
        lines.append(f"{_plural(past, 'knot')} recorded past the end of the cord: drawn at the end, as inferred.")
    return lines


def _past_end(k, c):
    return k["position_cm"] is not None and k["position_cm"] > c["length_cm"]


def _title(svg, rec, x, y, size, gap, ink):
    """Record name, then museum and provenance ``gap`` px below."""
    svg.add(f'<text x="{x}" y="{y}" font-size="{size}" font-weight="bold" fill="{ink}">'
            f'{escape(rec["quipu_id"])} / {escape(rec["okr_id"])}  {escape(rec.get("alias") or "")}</text>')
    svg.add(f'<text x="{x}" y="{y + gap}" font-size="11" fill="{ink}">{escape(rec.get("museum") or "museum unknown")}'
            f' · {escape(rec.get("provenance") or "provenance not recorded")}</text>')


def _tree(scene):
    """``(children by parent id, root cords)``; roots ordered along the primary cord."""
    by_id = {c["cord_id"] for c in scene["cords"]}
    children = defaultdict(list)
    for c in scene["cords"]:
        if c["parent_cord_id"] in by_id:
            children[c["parent_cord_id"]].append(c)
    roots = sorted((c for c in scene["cords"] if c["parent_cord_id"] not in by_id),
                   key=lambda c: (c["attachment"]["position_cm"], c["order"] or 0))
    return children, roots


def _footer(svg, x, bottom, lines, fill):
    """Footer text lines, 13 px apart, the last one at ``bottom``."""
    for i, line in enumerate(lines):
        svg.add(f'<text x="{x}" y="{bottom - 13 * (len(lines) - 1 - i)}" font-size="9" fill="{fill}">{escape(line)}</text>')


def value_label(c: dict) -> str:
    """The cord value as printed: the number, ``?`` when missing (never 0), ``–`` when no knots."""
    if c["value"] is not None:
        return str(c["value"])
    return "–" if c["value_status"] == "no_knots" else "?"


def cord_tooltip(c: dict) -> str:
    """Hover text with the cord's full record and the source of each inferred field."""
    a = c["attachment"]
    lines = [
        f"{c['cord_id']}  level {c['level']}  order #{order_label(c)}",
        f"value: {c['value'] if c['value'] is not None else 'missing (not zero)'} [{c['value_status']}]",
        f"color: {c['color'].get('expression') or 'absent'} [{c['color'].get('status')}]",
        f"attachment: {a['position_cm']} cm ({a['position_source']}), side {a['side'] or 'unknown'}",
        f"length: {c['length_cm']} cm ({c['length_source']}), twist {c['twist'] or 'unknown'}",
        f"knots: " + (", ".join(f"{k['type'] or '?'}{knot_turns(k)[0] or ''}{('/' + k['direction']) if k['direction'] else ''}"
                                f"@{k['position_cm']}" for k in c["knots"]) or "none recorded"),
    ]
    if c.get("sum_check"):
        sc = c["sum_check"]
        lines.append(f"children sum: {sc['children_sum']} (equals value: {sc['equals_value']})")
    return escape("\n".join(lines))


def draw_knot(svg: Svg, x: float, y: float, k: dict) -> None:
    """Draw one knot in the measured and schematic layouts (hollow when its position is inferred)."""
    hollow = k["position_source"] != "recorded"
    fill = PAPER if hollow else INK
    t = k["type"]
    if t == "S":
        svg.add(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="2.3" fill="{fill}" stroke="{INK}" stroke-width="1"/>')
        if k["direction"]:
            s = 1 if k["direction"] == "Z" else -1
            svg.add(f'<line x1="{x - 3.2 * s:.1f}" y1="{y + 3.2:.1f}" x2="{x + 3.2 * s:.1f}" y2="{y - 3.2:.1f}" stroke="{INK}" stroke-width="0.8"/>')
    elif t == "L":
        svg.add(f'<ellipse cx="{x:.1f}" cy="{y:.1f}" rx="2.4" ry="5" fill="{fill}" stroke="{INK}" stroke-width="1"/>')
        if knot_turns(k)[0]:
            svg.add(f'<text x="{x + 4:.1f}" y="{y + 3:.1f}" font-size="7" fill="{INK}">{knot_turns(k)[0]}</text>')
    elif t == "E":
        svg.add(f'<circle cx="{x:.1f}" cy="{y - 2.2:.1f}" r="2" fill="{fill}" stroke="{INK}" stroke-width="0.9"/>'
                f'<circle cx="{x:.1f}" cy="{y + 2.2:.1f}" r="2" fill="{fill}" stroke="{INK}" stroke-width="0.9"/>')
    else:
        svg.add(f'<rect x="{x - 2.3:.1f}" y="{y - 2.3:.1f}" width="4.6" height="4.6" fill="{fill}" stroke="{INK}" stroke-width="1"/>')


def render(scene: dict, layout: str = "measured", xs: float | None = None, ys: float | None = None,
           per_row: int = 28, theme: str = "dark") -> str:
    """SVG text of a scene in one of ``LAYOUTS``; ``xs``/``ys`` are px per cm, the rest go to the print
    and illustrated layouts."""
    if layout == "illustrated":
        return render_illustrated(scene, ys, theme)
    if layout in ("spaced", "stretched"):
        return render_print(scene, layout, ys, per_row)
    xs = 28.0 if xs is None else xs
    ys = 6.0 if ys is None else ys
    cords = scene["cords"]
    children, roots = _tree(scene)

    # Horizontal coordinate of each root cord on the primary cord.
    root_x = {}
    margin_l = 40.0
    if layout == "schematic":
        slot, gap, x, last_group = 16.0, 18.0, margin_l, None
        for c in sorted(roots, key=lambda c: (c["order"] or 0, c["cord_id"])):
            if last_group is not None and c["group_id"] != last_group:
                x += gap
            root_x[c["cord_id"]] = x
            x += slot
            last_group = c["group_id"]
        primary_end = x + slot
    else:
        origin = min((g["start_cm"] for g in scene["groups"]), default=0.0)
        start_cm = max(0.0, origin - 2.0)
        for c in roots:
            root_x[c["cord_id"]] = margin_l + (c["attachment"]["position_cm"] - start_cm) * xs
        last = max((g["end_cm"] for g in scene["groups"]), default=0.0)
        primary_end = margin_l + (last - start_cm + 2.0) * xs

    def extent(c):  # vertical reach in px including subsidiaries
        return max([c["length_cm"] * ys] + [k["attachment"]["position_cm"] * ys + extent(k) for k in children[c["cord_id"]]])

    up_reach = max([extent(c) for c in roots if c["direction"] == "up"] + [0])
    down_reach = max([extent(c) for c in roots if c["direction"] == "down"] + [0])
    header = 74.0
    py = header + up_reach + 24
    width = max(primary_end + 40, 760)
    notes = caveats(scene, "not drawn", clamps_knots=True)
    legend_h = 142 + 13 * len(notes)
    height = py + down_reach + 60 + legend_h

    svg = Svg()
    _title(svg, scene["record"], margin_l, 28, 18, 18, INK)
    pc = scene["primary_cord"]
    svg.add(f'<text x="{margin_l}" y="62" font-size="10" fill="#6b5d50">Layout: {layout} · {len(cords)} cords · primary cord '
            f'{pc["length_cm"]} cm ({pc["length_source"]}) · Open Quipu {scene["corpus_revision"][:7]}</text>')

    # Primary cord and recorded group extents.
    svg.add(f'<line x1="{margin_l - 20}" y1="{py}" x2="{primary_end}" y2="{py}" stroke="{INK}" stroke-width="5" stroke-linecap="round"/>')
    if layout == "measured":
        for g in scene["groups"]:
            if g["position_source"] != "recorded":
                continue
            members = [c for c in roots if c["group_id"] == g["group_id"]]
            if not members:
                continue
            x0 = min(root_x[c["cord_id"]] for c in members) - 3
            x1 = max(root_x[c["cord_id"]] for c in members) + 3
            svg.add(f'<rect x="{x0:.1f}" y="{py - 9}" width="{x1 - x0:.1f}" height="4" fill="#c38a36" opacity="0.7">'
                    f'<title>group {g["group_id"]}: {g["start_cm"]}–{g["end_cm"]} cm recorded; spacing after {g["spacing_after_cm"]} cm</title></rect>')

    def draw(c, x0, y0, sign, slant):
        length = c["length_cm"] * ys
        x1, y1 = x0 + slant, y0 + sign * length
        paint = svg.pattern_for(c["color"])
        dash = ' stroke-dasharray="5 3"' if c["length_source"] != "recorded" else ""
        svg.add(f'<g><title>{cord_tooltip(c)}</title>'
                f'<line x1="{x0:.1f}" y1="{y0:.1f}" x2="{x1:.1f}" y2="{y1:.1f}" stroke="{INK}" stroke-opacity="0.55" stroke-width="4.4"{dash}/>'
                f'<line x1="{x0:.1f}" y1="{y0:.1f}" x2="{x1:.1f}" y2="{y1:.1f}" stroke="{paint}" stroke-width="3.2"{dash}/>')
        recorded_attach = c["attachment"]["position_source"] == "recorded"
        svg.add(f'<circle cx="{x0:.1f}" cy="{y0:.1f}" r="1.8" fill="{INK if recorded_attach else PAPER}" stroke="{INK}" stroke-width="0.8"/>')
        ux, uy = (x1 - x0) / (length or 1), (y1 - y0) / (length or 1)
        for k in c["knots"]:
            if k["position_cm"] is None:
                continue
            d = min(k["position_cm"], c["length_cm"]) * ys
            draw_knot(svg, x0 + ux * d, y0 + uy * d, {**k, "position_source": "past_cord_end"} if _past_end(k, c) else k)
        ty = y1 + sign * 11
        svg.add(f'<text x="{x1:.1f}" y="{ty + (3 if sign > 0 else 0):.1f}" font-size="8.5" text-anchor="middle" '
                f'font-weight="bold" fill="{INK}">{escape(value_label(c))}</text></g>')
        kids = sorted(children[c["cord_id"]], key=lambda k: (k["order"] or 0))
        for i, k in enumerate(kids):
            d = min(k["attachment"]["position_cm"], c["length_cm"]) * ys
            draw(k, x0 + ux * d, y0 + uy * d, sign, 7.0 + 5.0 * i)

    for c in roots:
        sign = -1 if c["direction"] == "up" else 1
        draw(c, root_x[c["cord_id"]], py, sign, 0.0)
        svg.add(f'<text x="{root_x[c["cord_id"]]:.1f}" y="{py - 12 if sign > 0 else py + 14:.1f}" font-size="6.5" '
                f'text-anchor="middle" fill="#8a7a6a">{order_label(c)}</text>')

    # Legend.
    ly = height - legend_h + 10
    items = [
        ("knot", "S", "single knot (slash = S/Z twist of knot)"), ("knot", "L", "long knot (number = turns)"),
        ("knot", "E", "figure-eight knot"), ("hollow", "S", "knot position inferred (shares a recorded cluster position)"),
        ("dash", None, "cord length imputed (group/record median, not measured)"),
        ("hatch", None, "color not recorded"), ("unresolved", None, "color code recorded but absent from OKR palette"), ("attach", None, "open dot: attachment position interpolated within recorded group"),
        ("text", "?", "value missing — never zero;  – : no knots recorded"),
    ]
    svg.add(f'<line x1="{margin_l}" y1="{ly - 8}" x2="{width - 40}" y2="{ly - 8}" stroke="#d8cbb8"/>')
    for i, (kind, t, label) in enumerate(items):
        col, row = i % 2, i // 2
        x, y = margin_l + col * 380, ly + row * 22
        if kind in ("knot", "hollow"):
            draw_knot(svg, x + 6, y, {"type": t, "direction": "Z" if t == "S" else None, "turns": 4 if t == "L" else None,
                                      "position_source": "recorded" if kind == "knot" else "spread_in_cluster"})
        elif kind == "dash":
            svg.add(f'<line x1="{x}" y1="{y}" x2="{x + 14}" y2="{y}" stroke="{INK}" stroke-width="3" stroke-dasharray="4 2"/>')
        elif kind == "hatch":
            svg.add(f'<line x1="{x}" y1="{y}" x2="{x + 14}" y2="{y}" stroke="{svg.pattern_for({})}" stroke-width="6"/>')
        elif kind == "unresolved":
            svg.add(f'<line x1="{x}" y1="{y}" x2="{x + 14}" y2="{y}" stroke="{svg.unresolved()}" stroke-width="6"/>')
        elif kind == "attach":
            svg.add(f'<circle cx="{x + 6}" cy="{y}" r="2.5" fill="{PAPER}" stroke="{INK}"/>')
        else:
            svg.add(f'<text x="{x + 6}" y="{y + 4}" font-size="11" font-weight="bold" text-anchor="middle">{t}</text>')
        svg.add(f'<text x="{x + 22}" y="{y + 3.5}" font-size="10" fill="{INK}">{escape(label)}</text>')
    _footer(svg, margin_l, height - 9, notes + [
        "Structural reconstruction from recorded data, not a translation. Colors: approximate OKR ISCC-NBS RGB. "
        "Hover a cord for its full record.", scene["generated_by"]], "#6b5d50")
    return svg.to_string(width, height)



# --- Print layouts ------------------------------------------------------------------------
# Sizes are SVG px; printed at 100 % (96 px per inch) 1 mm is 3.78 px.

DOT_R = 3.4          # single knot: a dot 1.8 mm across
DOT_PITCH = 11.5     # 3 mm between single knots
TURN_PITCH = 8.0     # one bar per turn of a long knot, 2.1 mm apart
KNOT_GAP = 5.0       # clear space between two knots on one cord
COL = 28.0           # column width (7.4 mm)
GROUP_GAP = 18.0     # extra space between recorded groups
TIE = 16.0           # vertical step of the branch to a subsidiary
BAND_PAD = 9.0
MARGIN_L, MARGIN_R = 74.0, 40.0
PLACE_NAMES = {0: "units", 1: "tens", 2: "hundreds", 3: "thousands", 4: "ten thousands"}


def knot_height(k):
    """Vertical space one knot takes on paper."""
    t = k["type"] or ""
    if t == "S":
        return DOT_PITCH - KNOT_GAP  # dot plus its outline; dots end up DOT_PITCH apart
    if t in COIL_TYPES:
        return (knot_turns(k)[0] or 1) * TURN_PITCH + 5
    if "E" in t:
        return 16.0
    return 8.0


def knot_marks(k):
    """How many marks a reader counts on this knot: dots, bars (turns) or figure-eights."""
    if k["type"] in COIL_TYPES:
        return knot_turns(k)[0]
    return 1


def draw_print_knot(svg, x, y, k):
    """Draw a knot centred on (x, y) so that it is counted in one look."""
    t = k["type"] or ""
    h = knot_height(k)
    if t == "S":
        # Solid on purpose: the S/Z direction stays in the cord record so the dots count cleanly.
        svg.add(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{DOT_R}" fill="{INK}" stroke="{PAPER}" stroke-width="1.3"/>')
    elif t in COIL_TYPES:
        top = y - h / 2
        svg.add(f'<rect x="{x - 6:.1f}" y="{top:.1f}" width="12" height="{h:.1f}" rx="4" fill="{PAPER}" '
                f'stroke="{INK}" stroke-width="1.3"/>')
        if knot_turns(k)[0]:
            for i in range(knot_turns(k)[0]):
                svg.add(f'<rect x="{x - 4.3:.1f}" y="{top + 3.2 + i * TURN_PITCH:.1f}" width="8.6" height="4.6" '
                        f'rx="1" fill="{INK}"/>')
        else:
            svg.add(f'<text x="{x:.1f}" y="{y + 3:.1f}" font-size="8" font-weight="bold" text-anchor="middle" '
                    f'fill="{INK}">?</text>')
    elif "E" in t:
        for dy in (-3.9, 3.9):
            svg.add(f'<circle cx="{x:.1f}" cy="{y + dy:.1f}" r="3.6" fill="{PAPER}" stroke="{INK}" stroke-width="2"/>')
    else:
        svg.add(f'<rect x="{x - 4:.1f}" y="{y - 4:.1f}" width="8" height="8" fill="{INK}" stroke="{PAPER}" '
                f'stroke-width="1.2"/>')


def _columns(scene, per_row):
    """Cords in reading order, split into rows of at most ``per_row`` columns (breaking between groups)."""
    children, roots = _tree(scene)
    path, depth, parent = {}, {}, {}

    def walk(c, label, d, out):
        path[c["cord_id"]], depth[c["cord_id"]] = label, d
        out.append(c)
        for k in sorted(children[c["cord_id"]], key=lambda k: (k["order"] or 0)):
            parent[k["cord_id"]] = c
            walk(k, f"{label}.{order_label(k)}", d + 1, out)

    groups = []  # per recorded group, its cords' subtrees in reading order
    for c in roots:
        tree = []
        walk(c, order_label(c), 0, tree)
        if groups and groups[-1][0] == c["group_id"]:
            groups[-1][1].append(tree)
        else:
            groups.append((c["group_id"], [tree]))
    # A row is a list of blocks (one per group). Rows break between groups when they can, else
    # between cords; a cord always stays in one row with its subsidiaries.
    rows, row, used = [], [], 0
    for _, trees in groups:
        size = sum(len(t) for t in trees)
        if row and used + size > per_row:
            rows.append(row)
            row, used = [], 0
        block = []
        for t in trees:
            if block and used + len(t) > per_row:
                row.append(block)
                rows.append(row)
                row, used, block = [], 0, []
            block.extend(t)
            used += len(t)
        row.append(block)
    if row:
        rows.append(row)
    return rows, path, depth, parent


def _stack(items):
    """Place items (height, desired centre, leads a cluster) top-down, KNOT_GAP apart.

    Returns the centres and how many cluster-leading knots had to move from their position."""
    centres, bottom, moved = [], None, 0
    for h, want, lead in items:
        y = want
        if bottom is not None and y - h / 2 < bottom + KNOT_GAP:
            y = bottom + KNOT_GAP + h / 2
            moved += lead
        centres.append(y)
        bottom = y + h / 2
    return centres, moved


def _clusters(knots):
    """Knots grouped by cluster, clusters ordered by their recorded position (unpositioned last).

    Only a cluster's position is recorded; the scene spreads its other knots 0.4 cm apart, so
    the stretched layout places a cluster's knots one after another from that position."""
    groups = {}
    for i, k in enumerate(knots):
        groups.setdefault(k["cluster_id"] if k["cluster_id"] is not None else ("knot", i), []).append(k)
    def start(ks):
        pos = [k["position_cm"] for k in ks if k["position_cm"] is not None]
        return min(pos) if pos else None
    ordered = sorted(groups.values(), key=lambda ks: (start(ks) is None, start(ks) or 0))
    return [(start(ks), ks) for ks in ordered]


def _auto_scale(scene):
    """px per cm that keeps consecutive knot clusters apart on most cords (90th percentile need, 8-24)."""
    needs = []
    for c in scene["cords"]:
        cl = [(pos, ks) for pos, ks in _clusters(c["knots"]) if pos is not None]
        for (pa, a), (pb, b) in zip(cl, cl[1:]):
            if pb > pa:  # from the centre of a's first knot to the centre of b's first knot
                span = sum(knot_height(k) + KNOT_GAP for k in a) - knot_height(a[0]) / 2 + knot_height(b[0]) / 2
                needs.append(span / (pb - pa))
    if not needs:
        return 12.0
    needs.sort()
    return round(min(24.0, max(8.0, needs[int(0.9 * (len(needs) - 1))])), 1)


def render_print(scene: dict, layout: str, ys: float | None = None, per_row: int = 28) -> str:
    """The ``spaced`` or ``stretched`` layout: one column per cord, knots countable on paper."""
    if not isinstance(per_row, int) or per_row < 1:
        raise ValueError(f"per_row must be a positive integer, not {per_row!r}")
    rows, path, depth, parent = _columns(scene, per_row)
    spaced = layout == "spaced"
    if not spaced:
        ys = _auto_scale(scene) if ys is None else ys
        if not ys > 0:
            raise ValueError(f"y_scale must be positive, not {ys!r}")
    # Spaced layout: one knot row (band) per decimal place, shared by all drawing rows, below the
    # branches to subsidiaries. Every place from the highest down to units gets a row, so an
    # empty row reads as zero.
    if spaced:
        zone = 14.0 + max(depth.values(), default=0) * TIE
        found = {knot_place(k) for c in scene["cords"] for k in c["knots"]}
        top_place = max((p for p in found if p is not None), default=0)
        places = list(range(top_place, -1, -1)) + ([None] if None in found else [])
        band_h = {p: 26.0 for p in places}
        for c in scene["cords"]:
            for p in places:
                ks = [k for k in c["knots"] if knot_place(k) == p]
                if ks:
                    band_h[p] = max(band_h[p], sum(knot_height(k) for k in ks) + KNOT_GAP * (len(ks) - 1) + 2 * BAND_PAD)
        band_top, y = {}, zone
        for p in places:
            band_top[p], y = y, y + band_h[p]
        knots_end = y

    # Per cord: attach offset (distance from the primary cord), knot centres, cord end.
    layout_of, moved_total = {}, 0
    for row in rows:
        for block in row:
            for c in block:
                cid = c["cord_id"]
                d = depth[cid]
                if spaced:
                    attach = 0.0 if d == 0 else 14.0 + (d - 1) * TIE
                    placed = []
                    for p in places:
                        ks = [k for k in c["knots"] if knot_place(k) == p]
                        total = sum(knot_height(k) for k in ks) + KNOT_GAP * max(0, len(ks) - 1)
                        y = band_top[p] + (band_h[p] - total) / 2
                        for k in ks:
                            h = knot_height(k)
                            placed.append((k, y + h / 2))
                            y += h + KNOT_GAP
                    end = knots_end + 10
                else:
                    if d == 0:
                        attach = 0.0
                    else:
                        pa = layout_of[parent[cid]["cord_id"]]
                        attach = pa["attach"] + min(c["attachment"]["position_cm"], parent[cid]["length_cm"]) * ys
                    order, wants, last = [], [], attach
                    for pos, ks in _clusters(c["knots"]):
                        want = attach + pos * ys if pos is not None else last
                        for i, k in enumerate(ks):
                            order.append(k)
                            wants.append((knot_height(k), want, i == 0))
                        last = want
                    centres, moved = _stack(wants)
                    moved_total += moved
                    placed = list(zip(order, centres))
                    end = max([attach + c["length_cm"] * ys] + [y + knot_height(k) / 2 + 6 for k, y in placed])
                layout_of[cid] = {"attach": attach, "knots": placed, "end": end}

    def reach(direction, row):
        cs = [c for block in row for c in block if _root(c, parent)["direction"] == direction]
        return max((layout_of[c["cord_id"]]["end"] for c in cs), default=0.0), bool(cs)

    header = 100.0
    row_geo, y = [], header
    for row in rows:
        up, has_up = reach("up", row)
        down, _ = reach("down", row)
        py = y + (up + 40 if has_up else 26)
        row_geo.append(py)
        y = py + down + 44
    widths = [MARGIN_L + sum(len(b) for b in row) * COL + (len(row) - 1) * GROUP_GAP + MARGIN_R for row in rows]
    width = max(widths + [880.0])
    legend_y = y + 6
    notes = caveats(scene, None if spaced else "they are drawn after the previous cluster")
    legend_h = 164.0 + 13 * len(notes)
    height = legend_y + legend_h

    svg = Svg()
    _title(svg, scene["record"], MARGIN_L - 34, 30, 18, 18, INK)
    scale_note = ("knots evenly spaced, not to scale" if spaced else
                  f"knot clusters at their recorded position, {ys:g} px per cm" + (f"; {moved_total} clusters moved down to stay countable"
                                                                  if moved_total else ""))
    svg.add(f'<text x="{MARGIN_L - 34}" y="64" font-size="10" fill="#6b5d50">Layout: {layout} · {len(scene["cords"])} cords'
            f' · {scale_note} · Open Quipu {scene["corpus_revision"][:7]}</text>')
    svg.add(f'<text x="{MARGIN_L - 34}" y="80" font-size="10" fill="#6b5d50">Print at 100 % (actual size): single knots '
            f'are 3 mm apart and each bar of a long knot is one turn.'
            + (f' {len(rows)} rows, at most {per_row} cords each.' if len(rows) > 1 else "") + '</text>')

    for r, (row, py) in enumerate(zip(rows, row_geo)):
        x = MARGIN_L + COL / 2
        xs_of = {}
        for b, block in enumerate(row):
            if b:
                x += GROUP_GAP
            for c in block:
                xs_of[c["cord_id"]] = x
                x += COL
        x_end = x - COL / 2 + 14
        cont_l = r > 0
        cont_r = r < len(rows) - 1
        dirs = [s for s in (1, -1) if any(
            (_root(c, parent)["direction"] == ("down" if s == 1 else "up")) for b in row for c in b)]
        # Place rows (spaced) or a 10 cm bar (stretched), for each side that has cords.
        for sign in dirs:
            if spaced:
                for p in places:
                    top, bot = py + sign * band_top[p], py + sign * (band_top[p] + band_h[p])
                    y0, y1 = min(top, bot), max(top, bot)
                    shade = "#efe6d8" if (places.index(p) % 2 == 0) else PAPER
                    svg.add(f'<rect x="{MARGIN_L - 6}" y="{y0:.1f}" width="{x_end - MARGIN_L + 6:.1f}" '
                            f'height="{y1 - y0:.1f}" fill="{shade}"/>')
                    name = "?" if p is None else PLACE_NAMES.get(p, f"10^{p}")
                    svg.add(f'<text x="{MARGIN_L - 10}" y="{(y0 + y1) / 2 + 3:.1f}" font-size="9" text-anchor="end" '
                            f'fill="#6b5d50">{name}</text>')
            else:
                bar = 10 * ys
                x0 = MARGIN_L - 26
                svg.add(f'<line x1="{x0}" y1="{py + sign * 6:.1f}" x2="{x0}" y2="{py + sign * (6 + bar):.1f}" '
                        f'stroke="{INK}" stroke-width="1.5"/>')
                for t in (6, 6 + bar):
                    svg.add(f'<line x1="{x0 - 4}" y1="{py + sign * t:.1f}" x2="{x0 + 4}" y2="{py + sign * t:.1f}" '
                            f'stroke="{INK}" stroke-width="1.5"/>')
                svg.add(f'<text x="{x0 - 6}" y="{py + sign * (6 + bar / 2) + 3:.1f}" font-size="9" text-anchor="end" '
                        f'fill="#6b5d50">10 cm</text>')
        # Primary cord.
        svg.add(f'<line x1="{MARGIN_L - 8}" y1="{py}" x2="{x_end}" y2="{py}" stroke="{INK}" stroke-width="5" '
                f'stroke-linecap="round"/>')
        if cont_l:
            svg.add(f'<text x="{MARGIN_L - 12}" y="{py + 4}" font-size="11" text-anchor="end" fill="{INK}">…</text>')
        if cont_r:
            svg.add(f'<text x="{x_end + 6}" y="{py + 4}" font-size="11" fill="{INK}">…</text>')

        for block in row:
            for c in block:
                cid = c["cord_id"]
                geo = layout_of[cid]
                sign = 1 if _root(c, parent)["direction"] != "up" else -1
                cx = xs_of[cid]
                ya, ye = py + sign * geo["attach"], py + sign * geo["end"]
                paint = svg.pattern_for(c["color"])
                dash = ' stroke-dasharray="6 3"' if (not spaced and c["length_source"] != "recorded") else ""
                svg.add(f'<g><title>{cord_tooltip(c)}</title>')
                if depth[cid]:  # branch from the parent column
                    px = xs_of.get(parent[cid]["cord_id"], cx - COL)
                    svg.add(f'<path d="M{px:.1f},{ya:.1f} H{cx:.1f}" stroke="{INK}" stroke-opacity="0.55" '
                            f'stroke-width="2" fill="none"/>'
                            f'<circle cx="{px:.1f}" cy="{ya:.1f}" r="2.2" fill="{INK}"/>')
                svg.add(f'<line x1="{cx:.1f}" y1="{ya:.1f}" x2="{cx:.1f}" y2="{ye:.1f}" stroke="{INK}" '
                        f'stroke-opacity="0.55" stroke-width="5"{dash}/>'
                        f'<line x1="{cx:.1f}" y1="{ya:.1f}" x2="{cx:.1f}" y2="{ye:.1f}" stroke="{paint}" '
                        f'stroke-width="3.6"{dash}/>')
                by_place = defaultdict(list)
                for k, ky in geo["knots"]:
                    draw_print_knot(svg, cx, py + sign * ky, k)
                    by_place[knot_place(k)].append((k, ky))
                for p, items in by_place.items():  # the count beside each place, to check by eye
                    marks = [knot_marks(k) for k, _ in items]
                    label = "?" if None in marks else str(sum(marks))
                    ys_ = [ky for _, ky in items]
                    svg.add(f'<text x="{cx + 8:.1f}" y="{py + sign * (min(ys_) + max(ys_)) / 2 + 3:.1f}" font-size="8" '
                            f'fill="#8a7a6a">{label}</text>')
                ty = ye + sign * 12 + (3 if sign > 0 else 0)
                svg.add(f'<text x="{cx:.1f}" y="{ty:.1f}" font-size="10.5" font-weight="bold" text-anchor="middle" '
                        f'fill="{INK}">{escape(value_label(c))}</text>')
                svg.add(f'<text x="{cx:.1f}" y="{ty + sign * 11:.1f}" font-size="8" text-anchor="middle" '
                        f'fill="#8a7a6a">{escape(path[cid])}</text></g>')

    # Legend.
    ly = legend_y + 14
    svg.add(f'<line x1="{MARGIN_L - 34}" y1="{ly - 10}" x2="{width - 40}" y2="{ly - 10}" stroke="#d8cbb8"/>')
    items = [
        ("S", "single knot: count the dots"),
        ("L", "long knot: count the bars, one per turn (usually units)"),
        ("E", "figure-eight knot: 1 (usually units)"),
        ("X", "other or unrecorded knot type: 1 mark, see the record"),
        ("place", "shaded rows: decimal places, highest next to the primary cord" if spaced
         else "dashed cord: length imputed, not measured"),
        ("count", "grey number: marks counted in that place; bold: the cord's value"),
        ("text", "? value missing, never zero; – no knots recorded"),
        ("hatch", "hatched: color not recorded; dotted grey: code absent from the palette"),
    ]
    for i, (kind, label) in enumerate(items):
        col, row_i = i % 2, i // 2
        x, yy = MARGIN_L - 26 + col * 420, ly + 8 + row_i * 26
        if kind in ("S", "L", "E", "X"):
            draw_print_knot(svg, x + 6, yy, {"type": kind if kind != "X" else None, "direction": None,
                                            "turns": 3 if kind == "L" else None, "value_type": None})
        elif kind == "place":
            if spaced:
                svg.add(f'<rect x="{x}" y="{yy - 6}" width="14" height="12" fill="#efe6d8"/>')
            else:
                svg.add(f'<line x1="{x + 6}" y1="{yy - 8}" x2="{x + 6}" y2="{yy + 8}" stroke="{INK}" stroke-width="3.6" '
                        f'stroke-dasharray="6 3"/>')
        elif kind == "count":
            svg.add(f'<text x="{x + 6}" y="{yy + 3}" font-size="9" text-anchor="middle" fill="#8a7a6a">4</text>')
        elif kind == "hatch":
            svg.add(f'<line x1="{x}" y1="{yy}" x2="{x + 14}" y2="{yy}" stroke="{svg.pattern_for({})}" stroke-width="6"/>')
        else:
            svg.add(f'<text x="{x + 6}" y="{yy + 4}" font-size="11" font-weight="bold" text-anchor="middle">?</text>')
        svg.add(f'<text x="{x + 22}" y="{yy + 3.5}" font-size="10" fill="{INK}">{escape(label)}</text>')
    _footer(svg, MARGIN_L - 34, height - 9, notes + [
        "Structural reconstruction from recorded data, not a translation. Colors: approximate OKR ISCC-NBS RGB.",
        "Under each cord: its value, then its position (2.1 = subsidiary 1 of cord 2). Knot direction (S/Z) is in "
        "the cord record (hover in a browser), not drawn.", scene["generated_by"]], "#6b5d50")
    return svg.to_string(width, height)


def _root(c, parent):
    while c["cord_id"] in parent:
        c = parent[c["cord_id"]]
    return c


# --- Illustrated layout --------------------------------------------------------------------
# A front view of the 3D ``expanded`` model (same columns, ties, sway and knot positions),
# drawn as twisted rope. Horizontal spacing is not to scale; lengths along cords are.

THEMES = {
    "dark": {"bg": "#1c2220", "ink": "#e8ebe8", "muted": "#a2aba6", "rule": "#343c39", "tag": "#0f1312", "tag_ink": "#ffffff"},
    "light": {"bg": PAPER, "ink": INK, "muted": "#6b5d50", "rule": "#d8cbb8", "tag": "#1c2220", "tag_ink": "#ffffff"},
}


def _rgb_hex(rgb, f=1.0):
    return "#" + "".join(f"{max(0, min(255, round(c * f * 255))):02x}" for c in rgb)


def _ply_paint(svg, mode, rgbs, hand, px):
    """Stroke paint that looks like a plied cord: stripes leaning the recorded S/Z way, or level
    bands when the ply is not recorded (``hand`` 0)."""
    hexes = [_rgb_hex(c) for c in rgbs]
    key = f"ply:{mode}:{','.join(hexes)}:{hand}:{px:.1f}"
    w = max(3.0, 0.9 * px)  # one ply strand

    def build(pid):
        if mode == "barber_pole":
            stripes = "".join(f'<rect x="{i * w:.2f}" width="{w:.2f}" height="{w:.2f}" fill="{h}"/>'
                              for i, h in enumerate(hexes))
            size = w * len(hexes)
        else:
            base = hexes[0]
            stripes = (f'<rect width="{2 * w:.2f}" height="{2 * w:.2f}" fill="{base}"/>'
                       f'<rect x="{w:.2f}" width="{0.55 * w:.2f}" height="{2 * w:.2f}" fill="{_rgb_hex(rgbs[0], 0.78)}"/>')
            if mode in ("mottled", "other"):
                stripes += "".join(f'<rect x="{(i * 0.7) % 2 * w:.2f}" y="{(i * 1.3) % 2 * w:.2f}" width="{0.4 * w:.2f}" '
                                   f'height="{0.4 * w:.2f}" fill="{hexes[1 + i % (len(hexes) - 1)]}"/>'
                                   for i in range(5))
            if mode == "unresolved":
                stripes += f'<circle cx="{0.5 * w:.2f}" cy="{w:.2f}" r="{0.22 * w:.2f}" fill="{PAPER}"/>'
            size = 2 * w
        angle = 35 if hand > 0 else -35 if hand < 0 else 90
        return (f'<pattern id="{pid}" width="{size:.2f}" height="{size:.2f}" patternUnits="userSpaceOnUse" '
                f'patternTransform="rotate({angle})">{stripes}</pattern>')
    return svg._pattern(key, build), _rgb_hex(rgbs[0], 0.62)


def _tag(svg, x, y, text, fs, fill, ink, stroke=None):
    w = len(text) * fs * 0.62 + fs * 0.9
    h = fs * 1.45
    edge = f' stroke="{stroke}" stroke-width="0.8"' if stroke else ""
    svg.add(f'<rect x="{x - w / 2:.1f}" y="{y - h / 2:.1f}" width="{w:.1f}" height="{h:.1f}" rx="{h / 2:.1f}" '
            f'fill="{fill}"{edge}/><text x="{x:.1f}" y="{y + fs * 0.36:.1f}" font-size="{fs:.1f}" font-weight="600" '
            f'text-anchor="middle" fill="{ink}">{escape(text)}</text>')


def render_illustrated(scene: dict, ys: float | None = None, theme: str = "dark") -> str:
    """Front view of the 3D expanded layout, drawn as plied rope with recorded color bands."""
    if theme not in THEMES:
        raise ValueError(f"theme must be one of {', '.join(map(repr, THEMES))}, not {theme!r}")
    ys = 20.0 if ys is None else ys
    if not ys > 0:
        raise ValueError(f"y_scale must be positive, not {ys!r}")
    th, st = THEMES[theme], STYLES["expanded"]
    paths = []
    nodes = build_meshes(scene, "expanded", "medium", collect=paths, meshes=False)
    extras = {name: ex for name, ex, _ in nodes}
    by_id = {c["cord_id"]: c for c in scene["cords"]}
    k = ys / CM  # px per metre
    r_px, primary_px = st.r * k, st.primary_r * k

    xs_all = [p[0] for _, _, pts in paths for p in pts] or [0.0]
    ys_all = [p[1] for _, _, pts in paths for p in pts] or [0.0]
    x_lo, x_hi = min(xs_all + [-2 * CM]), max(xs_all) + 2 * CM
    pad, header = 50.0, 96.0
    top_room = max(ys_all + [0.0]) * k + 40
    ox, oy = pad + 20 - x_lo * k, header + top_room

    def P(p):
        return ox + p[0] * k, oy - p[1] * k

    width = max((x_hi - x_lo) * k + 2 * pad + 20, 940)  # the two-column legend needs about 900 px
    notes = caveats(scene, "not drawn", clamps_knots=True, draws_color_changes=True)
    legend_h = 170.0 + 13 * len(notes)
    height = oy - min(ys_all + [0.0]) * k + 46 + legend_h

    svg = Svg()
    _title(svg, scene["record"], pad, 34, 20, 19, th["ink"])
    svg.add(f'<text x="{pad}" y="70" font-size="10" fill="{th["muted"]}">Layout: illustrated (front view of the 3D '
            f'expanded model) · {len(scene["cords"])} cords · lengths along cords to scale, {ys:g} px per cm; columns '
            f'not to scale · Open Quipu {scene["corpus_revision"][:7]}</text>')

    # 10 cm scale bar.
    bx = pad - 26
    svg.add(f'<path d="M{bx + 4},{oy + 12} h-8 M{bx},{oy + 12} v{10 * ys:.1f} M{bx + 4},{oy + 12 + 10 * ys:.1f} h-8" '
            f'stroke="{th["muted"]}" stroke-width="1.2"/>'
            f'<text x="{bx - 4}" y="{oy + 12 + 5 * ys:.1f}" font-size="9" fill="{th["muted"]}" text-anchor="end" '
            f'transform="rotate(-90 {bx - 4} {oy + 12 + 5 * ys:.1f})">10 cm</text>')

    def rope(d, paint, edge, width_px, opacity=1.0):
        o = f' opacity="{opacity}"' if opacity < 1 else ""
        return (f'<g{o}><path d="{d}" fill="none" stroke="#000" stroke-opacity="0.45" stroke-width="{width_px + 1.8:.1f}" '
                f'stroke-linecap="round" stroke-linejoin="round"/>'
                f'<path d="{d}" fill="none" stroke="{edge}" stroke-width="{width_px + 0.6:.1f}" stroke-linecap="round" '
                f'stroke-linejoin="round"/>'
                f'<path d="{d}" fill="none" stroke="{paint}" stroke-width="{width_px - 0.6:.1f}" stroke-linecap="round" '
                f'stroke-linejoin="round"/>'
                f'<path d="{d}" fill="none" stroke="#fff" stroke-opacity="0.22" stroke-width="{0.35 * width_px:.1f}" '
                f'stroke-linecap="round" stroke-linejoin="round" transform="translate({-0.22 * width_px:.1f},0)"/></g>')

    def wrap(cx, cy, t, tilt, rgb, major=1.05, minor=0.52, alpha=1.0):
        """A turn of cord around the cord, seen from the front: an ellipse across the tangent."""
        ang = math.degrees(math.atan2(t[1], t[0])) + 90 + tilt
        rx, ry = (major + minor) * r_px, max(minor * r_px * 1.3, 1.6)
        o = f' opacity="{alpha}"' if alpha < 1 else ""
        return (f'<ellipse cx="{cx:.1f}" cy="{cy:.1f}" rx="{rx:.1f}" ry="{ry:.1f}" transform="rotate({ang:.1f} {cx:.1f} {cy:.1f})" '
                f'fill="{_rgb_hex(rgb, 0.88)}" stroke="#000" stroke-opacity="0.55" stroke-width="0.9"{o}/>'
                f'<ellipse cx="{cx:.1f}" cy="{cy - 0.25 * ry:.1f}" rx="{rx * 0.7:.1f}" ry="{ry * 0.35:.1f}" '
                f'transform="rotate({ang:.1f} {cx:.1f} {cy:.1f})" fill="#fff" fill-opacity="0.25"{o}/>')

    def hitch(cx, cy, along, host_px, rgb):
        """The tie: two bights of the tied cord around its host, drawn large so they read at a glance."""
        ang = math.degrees(math.atan2(along[1], along[0])) + 90
        rx, ry = host_px + 1.5 * r_px, 1.05 * r_px
        out = []
        for off in (-0.85, 0.85):
            x, y = cx + along[0] * off * r_px * 1.2, cy + along[1] * off * r_px * 1.2
            rot = f'transform="rotate({ang:.1f} {x:.1f} {y:.1f})"'
            out.append(f'<ellipse cx="{x:.1f}" cy="{y:.1f}" rx="{rx:.1f}" ry="{ry:.1f}" {rot} fill="{_rgb_hex(rgb, 0.95)}" '
                       f'stroke="#000" stroke-opacity="0.7" stroke-width="1.3"/>'
                       f'<ellipse cx="{x:.1f}" cy="{y:.1f}" rx="{rx * 0.75:.1f}" ry="{ry * 0.35:.1f}" {rot} '
                       f'fill="#fff" fill-opacity="0.3"/>')
        return "".join(out)

    # Primary cord: its recorded colour (first interval; columns are not to scale) and ply, if any.
    pc = scene["primary_cord"]
    p_mode, p_rgbs = (band_at(color_bands(pc["color"], 1.0), 0.0)[2:4] if pc.get("color") else ("solid", [PRIMARY_RGB]))
    paint, edge = _ply_paint(svg, p_mode, p_rgbs, {"Z": 1, "S": -1}.get(pc.get("twist"), 0), primary_px)
    x0, _ = P((x_lo + CM, 0, 0))
    x1, _ = P((x_hi - CM, 0, 0))
    svg.add(rope(f"M{x0:.1f},{oy:.1f} H{x1:.1f}", paint, edge, 2 * primary_px))

    tags, ties = [], []
    for cid, parent_id, pts in paths:  # pre-order: a subsidiary is drawn over its parent
        c, ex = by_id[cid], extras[cid]
        hand = {"Z": 1, "S": -1}.get(c["twist"], 0)
        path = Path3(pts)
        bands = color_bands(c["color"], path.total / CM)
        pp = [P(p) for p in pts]
        imputed = c["length_source"] != "recorded"
        body = [f'<g><title>{cord_tooltip(c)}</title>']
        for lo, hi, mode, rgbs, _ in bands:  # one rope per colour interval along the cord
            seg = [path.at(lo * CM)[0]] + [q for q, s in zip(path.pts, path.s) if lo * CM < s < hi * CM]
            seg.append(path.at(hi * CM)[0])
            d = "M" + " L".join(f"{x:.1f},{y:.1f}" for x, y in (P(q) for q in seg))
            paint, edge = _ply_paint(svg, mode, rgbs, hand, 2 * r_px)
            body.append(rope(d, paint, edge, 2 * r_px, 0.5 if imputed else 1.0))
        top_rgb = bands[0][3][0]
        ties.append((pts, parent_id, top_rgb))
        for kn in c["knots"]:
            if kn["position_cm"] is None:
                continue
            at = min(kn["position_cm"] * CM, path.total - st.tip)
            p, t = path.at(at)
            k_rgb = band_at(bands, at / CM)[3][0]
            cx, cy = P(p)
            t2 = (t[0], -t[1])
            tilt = {"Z": 1, "S": -1}.get(kn.get("direction"), 0)
            alpha = 1.0 if kn["position_source"] == "recorded" and not _past_end(kn, c) else 0.75
            kind = kn["type"] or ""
            if kind == "S":
                body.append(wrap(cx, cy, t2, 28 * tilt, k_rgb, alpha=alpha))
            elif kind in COIL_TYPES:
                n = max(2, knot_turns(kn)[0] or 2)
                for i in range(n):
                    off = (i - (n - 1) / 2) * 0.95 * r_px
                    body.append(wrap(cx + t2[0] * off, cy + t2[1] * off, t2, 16 * tilt, k_rgb, 1.0, 0.5, alpha))
            elif kind in ("E", "EE"):
                offs = (-0.55, 0.55) if kind == "E" else (-1.65, -0.55, 0.55, 1.65)
                for i, off in enumerate(offs):
                    body.append(wrap(cx + t2[0] * off * r_px, cy + t2[1] * off * r_px, t2,
                                     (32 if i % 2 else -32) * (tilt or 1), k_rgb, alpha=alpha))
            else:
                body.append(wrap(cx, cy, t2, 0, k_rgb, 1.0, 0.6, alpha))
        body.append("</g>")
        svg.add("".join(body))
        # Labels like the 3D viewer: order next to the primary cord or the tie, value past the tip.
        up = c["direction"] == "up"
        dy = -1 if up else 1
        if parent_id not in by_id:
            sx, _ = P(pts[0])
            tags.append((sx, oy - dy * (primary_px + 10), ex["label"], 8.0, True))
        else:
            sx, sy = P(pts[0])
            tags.append((sx + 0.6 * ys, sy - dy * 6, ex["label"], 7.0, True))
        endx, endy = pp[-1]
        tags.append((endx, endy + dy * 12, value_label(c), 8.5, False))
    # Ties go over every cord, so a tie is never hidden by a neighbour drawn later.
    for pts, parent_id, rgb in ties:
        if parent_id in by_id:  # around the parent cord, which hangs at the tie
            tx, ty = P((pts[0][0] - 1.1 * st.r, pts[0][1], 0))
            svg.add(hitch(tx, ty, (0, 1), r_px, rgb))
        else:  # around the primary cord
            tx, ty = P((pts[0][0], 0, 0))
            svg.add(hitch(tx, ty, (1, 0), primary_px, rgb))
    for x, y, text, fs, dark in tags:  # on top of every cord
        if dark:
            _tag(svg, x, y, text, fs, th["tag"], th["tag_ink"])
        else:
            _tag(svg, x, y, text, fs, "#ffffff", "#1c2220", "rgba(28,34,32,.35)")

    # Legend.
    ly = height - legend_h + 16
    svg.add(f'<line x1="{pad}" y1="{ly - 12}" x2="{width - pad}" y2="{ly - 12}" stroke="{th["rule"]}"/>')
    demo = (0.62, 0.72, 0.85)
    items = [
        ("S", "single knot: one turn around the cord"), ("L", "long knot: one wrap per recorded turn"),
        ("E", "figure-eight knot: two crossed wraps"),
        ("imputed", "faded cord: length imputed; paler knot: position inferred within its cluster"),
        ("tag", "dark tag: cord position (2.1 = subsidiary 1 of cord 2)"), ("value", "light tag: value; ? missing, never zero; – no knots"),
        ("tie", "tie: the loop that attaches a cord to the primary cord or to its parent"),
        ("ply", "stripes lean the recorded S or Z ply; level bands: ply not recorded"),
        ("grey", "light grey: no color recorded; dotted grey: color code not in the palette"),
    ]
    for i, (kind, label) in enumerate(items):
        col, row = i % 2, i // 2
        x, y = pad + col * 420, ly + 8 + row * 26
        if kind in ("S", "L", "E"):
            svg.add(f'<line x1="{x + 8}" y1="{y - 11}" x2="{x + 8}" y2="{y + 11}" stroke="{_rgb_hex(demo)}" '
                    f'stroke-width="{2 * r_px:.1f}"/>')
            if kind == "S":
                svg.add(wrap(x + 8, y, (0, 1), 28, demo))
            elif kind == "L":
                for j in range(3):
                    svg.add(wrap(x + 8, y + (j - 1) * 0.95 * r_px, (0, 1), 16, demo, 1.0, 0.5))
            else:
                for off, a in ((-0.55, -32), (0.55, 32)):
                    svg.add(wrap(x + 8, y + off * r_px, (0, 1), a, demo))
        elif kind == "imputed":
            svg.add(f'<line x1="{x + 8}" y1="{y - 11}" x2="{x + 8}" y2="{y + 11}" stroke="{_rgb_hex(demo)}" '
                    f'stroke-width="{2 * r_px:.1f}" opacity="0.5"/>')
        elif kind == "tie":
            svg.add(f'<line x1="{x + 8}" y1="{y - 11}" x2="{x + 8}" y2="{y + 11}" stroke="{_rgb_hex(demo, 0.6)}" '
                    f'stroke-width="{2 * r_px:.1f}"/>' + hitch(x + 8, y, (0, 1), r_px, demo))
        elif kind in ("ply", "grey"):
            samples = ([("solid", [demo], 1), ("solid", [demo], 0)] if kind == "ply" else
                       [("absent", [ABSENT_RGB], 0), ("unresolved", [UNRESOLVED_RGB], 0)])
            for j, (mode, rgbs, hand) in enumerate(samples):
                paint, edge = _ply_paint(svg, mode, rgbs, hand, 2 * r_px)
                svg.add(rope(f"M{x + 3 + 10 * j},{y - 10} V{y + 10}", paint, edge, 2 * r_px))
        elif kind == "tag":
            _tag(svg, x + 8, y, "2.1", 7.0, th["tag"], th["tag_ink"])
        else:
            _tag(svg, x + 8, y, "39", 8.5, "#ffffff", "#1c2220", "rgba(28,34,32,.35)")
        svg.add(f'<text x="{x + 26}" y="{y + 3.5}" font-size="10" fill="{th["ink"]}">{escape(label)}</text>')
    _footer(svg, pad, height - 12, notes + ["Structural reconstruction from recorded data, not a translation. Colors: "
                                            "approximate OKR ISCC-NBS RGB. Hover a cord for its full record."], th["muted"])
    return svg.to_string(width, height, th["bg"])
