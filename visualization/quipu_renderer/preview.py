"""A lightweight animated front projection of the matched group."""

from .catalog import catalog_groups
from .geometry import CM, Path3, color_bands
from .gltf import to_glb
from .model3d import build_meshes
from .svg import Svg, _ply_paint


def render_preview_model(scene, group_id, quality="medium"):
    group = next((g for g in catalog_groups(scene) if g["source_group_id"] == group_id), None)
    if group is None:
        raise LookupError(group_id)
    members = set(group["member_ids"])
    primary = {**scene["primary_cord"], "color": None, "twist": None}
    subset = {**scene, "primary_cord": primary, "cords": [c for c in scene["cords"] if c["cord_id"] in members]}
    return to_glb(subset, quality="low" if len(members) > 48 else quality)


def render_preview(scene, group_id):
    group = next((g for g in catalog_groups(scene) if g["source_group_id"] == group_id), None)
    if group is None:
        raise LookupError(group_id)
    members = set(group["member_ids"])
    cords = {c["cord_id"]: c for c in scene["cords"] if c["cord_id"] in members}
    paths = []
    build_meshes({**scene, "cords": list(cords.values())}, "expanded", "low", collect=paths, meshes=False)
    width, height, margin = 360, 134, 10
    xs = [p[0] for _, _, points in paths for p in points]
    ys = [p[1] for _, _, points in paths for p in points]
    left, right = min(xs) - 2 * CM, max(xs) + 2 * CM
    bottom, top = min(min(ys), 0), max(max(ys), 0)
    span_x = min(width - 2 * margin, max(46, len(paths) * 20))

    def project(point):
        x, y, _ = point
        return ((width - span_x) / 2 + span_x * (x - left) / (right - left),
                margin + (height - 2 * margin) * (top - y) / (top - bottom or 1))

    def svg_path(points):
        return "M" + " L".join(f"{x:.2f},{y:.2f}" for x, y in map(project, points))

    svg = Svg()
    svg.add('''<style>
        @media (prefers-reduced-motion: no-preference) {
            .preview-cord { animation: grow-down .42s both; animation-delay: var(--start); }
            .preview-cord.up { animation-name: grow-up; }
        }
        @keyframes grow-down { from { clip-path: inset(0 0 100% 0); } to { clip-path: inset(0); } }
        @keyframes grow-up { from { clip-path: inset(100% 0 0 0); } to { clip-path: inset(0); } }
    </style>''')
    svg.add(f'<path d="{svg_path([(left, 0, 0), (right, 0, 0)])}" stroke="#8b7c6b" stroke-width="3"/>')

    cord_width = min(3, max(0.5, span_x / len(paths) * 0.44))
    for i, (cid, _, points) in enumerate(paths):
        cord, path = cords[cid], Path3(points)
        opacity = 1 if cord["length_source"] == "recorded" else 0.65
        direction = " up" if cord["direction"] == "up" else ""
        delay = i * min(85, 560 / len(paths))
        svg.add(f'<g class="preview-cord{direction}" style="--start:{delay:.0f}ms">')
        for lo, hi, mode, colors, _ in color_bands(cord["color"], cord["length_cm"], recorded_only=True):
            low, high = lo * CM, hi * CM
            points = [path.at(low)[0], *(p for p, s in zip(path.pts, path.s) if low < s < high), path.at(high)[0]]
            d = svg_path(points)
            paint, edge = _ply_paint(svg, mode, colors, {"S": -1, "Z": 1}.get(cord.get("twist"), 0), cord_width)
            svg.add(f'<path d="{d}" fill="none" stroke="{edge}" stroke-width="{cord_width + 0.35:.2f}" '
                    f'opacity="{opacity:.2f}"/><path d="{d}" fill="none" stroke="{paint}" '
                    f'stroke-width="{cord_width:.2f}" opacity="{opacity:.2f}"/>')
        for knot in cord["knots"]:
            pos = knot["position_cm"]
            if pos is None:
                continue
            x, y = project(path.at(min(path.total, pos * CM))[0])
            radius = cord_width * 0.65
            known = knot["position_source"] == "recorded" and pos <= cord["length_cm"]
            svg.add(f'<ellipse cx="{x:.2f}" cy="{y:.2f}" rx="{radius:.2f}" '
                    f'ry="{radius * (1.3 if knot["type"] == "L" else 0.9):.2f}" '
                    f'fill="{"#342a22" if known else "none"}" stroke="#342a22" stroke-width="0.35" '
                    f'opacity="{opacity:.2f}"/>')
        svg.add("</g>")
    return svg.to_string(width, height, "#f9f8f5")
