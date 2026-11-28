"""Render a ``quipu-scene/0.1`` JSON file as a deterministic SVG drawing.

The renderer only draws what the scene states. It performs no scientific
inference: every recorded/inferred distinction comes from the scene's
``*_source`` fields and is encoded visually (see the legend in the output).

Usage (from the repository root)::

    python3 visualization/quipu-renderer/render_svg.py SCENE.json [--layout measured|schematic] [--out FILE.svg]

Layouts:
* ``measured``  - horizontal position from ``attachment.position_cm`` on the
  primary cord (recorded group extents, interpolated inside groups);
* ``schematic`` - one slot per level-one cord in recorded order, with a gap
  between groups (the layout of the organizers' reconstruction guide).
Cord length and knot positions are in centimetres in both layouts.
"""

from __future__ import annotations

import argparse
import json
from collections import defaultdict
from html import escape
from pathlib import Path

MISSING_GREY = "#9a9a9a"
INK = "#2b2118"
PAPER = "#fbf7f0"
KNOWN_KNOTS = {"S", "L", "E"}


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

    def to_string(self, width, height):
        return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width:.0f} {height:.0f}" '
                f'width="{width:.0f}" height="{height:.0f}" font-family="Helvetica, Arial, sans-serif" role="img">'
                f'<defs>{"".join(self.defs)}</defs><rect width="100%" height="100%" fill="{PAPER}"/>'
                + "".join(self.body) + "</svg>")


def value_label(c):
    if c["value"] is not None:
        return str(c["value"])
    return "–" if c["value_status"] == "no_knots" else "?"


def cord_tooltip(c):
    a = c["attachment"]
    lines = [
        f"{c['cord_id']}  level {c['level']}  order #{c['order']}",
        f"value: {c['value'] if c['value'] is not None else 'missing (not zero)'} [{c['value_status']}]",
        f"color: {c['color'].get('expression') or 'absent'} [{c['color'].get('status')}]",
        f"attachment: {a['position_cm']} cm ({a['position_source']}), side {a['side'] or 'unknown'}",
        f"length: {c['length_cm']} cm ({c['length_source']}), twist {c['twist'] or 'unknown'}",
        f"knots: " + (", ".join(f"{k['type'] or '?'}{k['turns'] or ''}{('/' + k['direction']) if k['direction'] else ''}"
                                f"@{k['position_cm']}" for k in c["knots"]) or "none recorded"),
    ]
    if c.get("sum_check"):
        sc = c["sum_check"]
        lines.append(f"children sum: {sc['children_sum']} (equals value: {sc['equals_value']})")
    return escape("\n".join(lines))


def draw_knot(svg, x, y, k, ux, uy):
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
        if k["turns"]:
            svg.add(f'<text x="{x + 4:.1f}" y="{y + 3:.1f}" font-size="7" fill="{INK}">{k["turns"]}</text>')
    elif t == "E":
        svg.add(f'<circle cx="{x:.1f}" cy="{y - 2.2:.1f}" r="2" fill="{fill}" stroke="{INK}" stroke-width="0.9"/>'
                f'<circle cx="{x:.1f}" cy="{y + 2.2:.1f}" r="2" fill="{fill}" stroke="{INK}" stroke-width="0.9"/>')
    else:
        svg.add(f'<rect x="{x - 2.3:.1f}" y="{y - 2.3:.1f}" width="4.6" height="4.6" fill="{fill}" stroke="{INK}" stroke-width="1"/>')


def render(scene: dict, layout: str = "measured", xs: float = 28.0, ys: float = 6.0) -> str:
    cords = scene["cords"]
    by_id = {c["cord_id"]: c for c in cords}
    children = defaultdict(list)
    for c in cords:
        if c["parent_cord_id"] in by_id:
            children[c["parent_cord_id"]].append(c)
    roots = sorted([c for c in cords if c["parent_cord_id"] not in by_id],
                   key=lambda c: (c["attachment"]["position_cm"], c["order"] or 0))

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

    def extent(c, depth=0):  # vertical reach in px including subsidiaries
        own = c["length_cm"] * ys
        return max([own] + [k["attachment"]["position_cm"] * ys + extent(k, depth + 1) for k in children[c["cord_id"]]])

    up_reach = max([extent(c) for c in roots if c["direction"] == "up"] + [0])
    down_reach = max([extent(c) for c in roots if c["direction"] == "down"] + [0])
    header = 74.0
    py = header + up_reach + 24
    width = max(primary_end + 40, 760)
    legend_h = 142
    height = py + down_reach + 60 + legend_h

    svg = Svg()
    rec = scene["record"]
    svg.add(f'<text x="{margin_l}" y="28" font-size="18" font-weight="bold" fill="{INK}">'
            f'{escape(rec["quipu_id"])} / {escape(rec["okr_id"])}  {escape(rec.get("alias") or "")}</text>')
    svg.add(f'<text x="{margin_l}" y="46" font-size="11" fill="{INK}">{escape(rec.get("museum") or "museum unknown")}'
            f' · {escape(rec.get("provenance") or "provenance not recorded")}</text>')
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
            draw_knot(svg, x0 + ux * d, y0 + uy * d, k, ux, uy)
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
                f'text-anchor="middle" fill="#8a7a6a">{c["order"]}</text>')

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
                                      "position_source": "recorded" if kind == "knot" else "spread_in_cluster"}, 0, 1)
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
    svg.add(f'<text x="{margin_l}" y="{height - 22}" font-size="9" fill="#6b5d50">Structural reconstruction from recorded data, '
            f'not a translation. Colors: approximate OKR ISCC-NBS RGB. Hover a cord for its full record.</text>')
    svg.add(f'<text x="{margin_l}" y="{height - 9}" font-size="9" fill="#6b5d50">{escape(scene["generated_by"])}</text>')
    return svg.to_string(width, height)


def main(argv=None):
    ap = argparse.ArgumentParser(description="Render a quipu scene as SVG")
    ap.add_argument("scene", type=Path)
    ap.add_argument("--layout", choices=("measured", "schematic"), default="measured")
    ap.add_argument("--out", type=Path)
    ap.add_argument("--x-scale", type=float, default=28.0, help="px per cm along the primary cord (measured layout)")
    ap.add_argument("--y-scale", type=float, default=6.0, help="px per cm along pendant cords")
    args = ap.parse_args(argv)
    scene = json.loads(args.scene.read_text())
    out = args.out or args.scene.with_name(f"{args.scene.stem}_{args.layout}.svg")
    out.write_text(render(scene, args.layout, args.x_scale, args.y_scale))
    print(out)


if __name__ == "__main__":
    main()
