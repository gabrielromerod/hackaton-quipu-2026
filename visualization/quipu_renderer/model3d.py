"""3D layout of a quipu scene: where every cord, loop and knot goes, as meshes.

Recorded quantities are kept exactly in both layouts: knot distance from the
attachment point and cord length (both measured along the cord's drawn path),
cord and group order, and which cord hangs from which and where. Units are metres;
+X runs along the primary cord, +Y points up, +Z toward recto.

``expanded`` (presentation): every cord, subsidiaries included, hangs in its own
evenly spaced column in recorded order, with a gap between groups, so no cord
sits in front of another. Horizontal spacing is not to scale. Cords are thicker
and sway gently (a deterministic curve per cord that grows from the tie).

``measured``: pendants sit at their recorded positions on the primary cord
(tight groups widened just enough to avoid contact). Subsidiaries hang in depth
lanes behind their parent. Cords hang straight.

In both, a subsidiary is tied around its parent at its recorded distance, runs
to its own lane, turns down with a rounded corner and hangs. Lanes are numbered
in pre-order, lowest-attached sibling first, so a run only passes lanes of cords
that start lower down. Every display shift is stored as ``display_shift_cm``.
"""

from __future__ import annotations

import math
import zlib
from types import SimpleNamespace

from .geometry import ABSENT_RGB, CM, Mesh, Path3, add, band_at, color_bands, frange, knot, length, mul, sub, sweep, torus
from .knots import knot_place, knot_turns

PRIMARY_RGB = (0.36, 0.26, 0.19)  # drawn when the record gives no primary-cord colour
BARBER_PITCH = 1.0 * CM  # length of one helical turn of barber-pole stripes

# Mesh resolution only; the layout is the same at every quality.
QUALITY = {
    "low": SimpleNamespace(sides=6, ring_step=0.5 * CM, hang_step=1.2 * CM, ring=(8, 4)),
    "medium": SimpleNamespace(sides=10, ring_step=0.25 * CM, hang_step=0.6 * CM, ring=(12, 6)),
    "high": SimpleNamespace(sides=16, ring_step=0.15 * CM, hang_step=0.3 * CM, ring=(16, 8)),
}


def _style(**kw):
    s = SimpleNamespace(**{"sway_x": 0.0, "sway_z": 0.0, "group_gap": 0.0, **kw})
    s.tie_gap = 3.2 * s.r  # minimum display spacing between subsidiaries tied to one parent
    s.side_offset = 0.45 * s.primary_r
    return s


# r: cord radius; lane: column pitch (expanded) or depth-lane pitch (measured).
STYLES = {
    "expanded": _style(r=0.17 * CM, primary_r=0.45 * CM, lane=1.4 * CM, group_gap=2.4 * CM, corner_r=0.5 * CM,
                       tip=0.5 * CM, sway_x=0.13 * CM, sway_z=0.9 * CM, sway_rise=7.0 * CM,
                       wave_x=17.0 * CM, wave_z=29.0 * CM),
    "measured": _style(r=0.10 * CM, primary_r=0.24 * CM, lane=0.34 * CM, corner_r=0.16 * CM, tip=0.35 * CM),
}
LAYOUTS = tuple(STYLES)

MATERIALS = [
    {"name": "cord_recorded_length", "pbrMetallicRoughness": {"baseColorFactor": [1, 1, 1, 1], "metallicFactor": 0, "roughnessFactor": 0.92}},
    {"name": "cord_imputed_length", "alphaMode": "BLEND", "doubleSided": True,
     "pbrMetallicRoughness": {"baseColorFactor": [1, 1, 1, 0.45], "metallicFactor": 0, "roughnessFactor": 0.92}},
    {"name": "knot_recorded_position", "pbrMetallicRoughness": {"baseColorFactor": [1, 1, 1, 1], "metallicFactor": 0, "roughnessFactor": 0.85}},
    {"name": "knot_inferred_position", "alphaMode": "BLEND",
     "pbrMetallicRoughness": {"baseColorFactor": [1, 1, 1, 0.45], "metallicFactor": 0, "roughnessFactor": 0.85}},
    {"name": "primary_cord", "pbrMetallicRoughness": {"baseColorFactor": [1, 1, 1, 1], "metallicFactor": 0, "roughnessFactor": 0.95}},
]
MAT = {m["name"]: i for i, m in enumerate(MATERIALS)}
EXTRA_KEYS = ("cord_id", "parent_cord_id", "level", "order", "classification", "direction", "group_id", "value",
              "value_status", "attachment", "length_cm", "length_source", "twist", "sum_check")


def build_meshes(scene: dict, layout: str = "expanded", quality: str = "medium", collect=None, meshes=True):
    """Return ``[(node name, extras, [Mesh, ...]), ...]``, primary cord first.

    If ``collect`` is a list, ``(cord_id, parent_id, centre-line points)`` is appended per cord.
    With ``meshes=False`` only the layout is computed (mesh lists are empty); the 2D
    ``illustrated`` drawing uses this.
    """
    return _Builder(scene, layout, quality, collect, meshes).build()


def _separate(wants, limit, gap):
    """Tie positions along a parent: recorded order kept, at least ``gap`` apart, none past
    ``limit`` (pushed back up from the end) and none above the parent's start."""
    pos = []
    for a in wants:  # forward pass: keep order, separate ties
        pos.append(max(a, pos[-1] + gap) if pos else a)
    nxt = limit + gap
    for i in range(len(pos) - 1, -1, -1):  # backward pass: stay on the parent
        pos[i] = max(min(pos[i], nxt - gap), 0.0)
        nxt = pos[i]
    return pos


def _phase(cord_id):
    return (zlib.crc32(cord_id.encode()) % 6283) / 1000.0


def _strand_color(band, s, j, hand, quality):
    _, _, mode, rgbs, _ = band
    if mode == "barber_pole":
        phase = (j / quality.sides + hand * s / BARBER_PITCH) * len(rgbs)
        return rgbs[int(math.floor(phase)) % len(rgbs)]
    if mode == "mottled":
        h = (int(s / quality.ring_step * 7) * 73856093) ^ (j * 19349663)
        return rgbs[0] if h % 5 < 2 else rgbs[1 + h % (len(rgbs) - 1)]
    return rgbs[0]


def _hand(cord):
    """Recorded ply direction: +1 Z, -1 S, 0 when not recorded (drawn without a lean)."""
    return {"Z": 1.0, "S": -1.0}.get(cord.get("twist"), 0.0)


class _Builder:
    def __init__(self, scene, layout, quality, collect, meshes=True):
        self.scene, self.layout, self.collect, self.make_meshes = scene, layout, collect, meshes
        self.st, self.q = STYLES[layout], QUALITY[quality]
        cords = scene["cords"]
        by_id = {c["cord_id"]: c for c in cords}
        self.children = {}
        for c in cords:
            if c["parent_cord_id"] in by_id:
                self.children.setdefault(c["parent_cord_id"], []).append(c)
        for kids in self.children.values():  # recorded order along the parent
            kids.sort(key=lambda c: (c["attachment"]["position_cm"], c["order"] or 0, c["cord_id"]))
        self.roots = sorted((c for c in cords if c["parent_cord_id"] not in by_id),
                            key=lambda c: (c["order"] or 0, c["cord_id"]))
        self.group_index = {}
        for c in self.roots:
            self.group_index.setdefault(c["group_id"], len(self.group_index))
        self.labels = {}  # dotted order path: "2.1" is subsidiary 1 of cord 2
        for c in self.roots:
            self._label(c, str(c["order"] if c["order"] is not None else "?"))
        self.meshes = []

    def _label(self, c, prefix):
        self.labels[c["cord_id"]] = prefix
        for k in self.children.get(c["cord_id"], []):
            self._label(k, f"{prefix}.{k['order'] if k['order'] is not None else '?'}")

    # --- layout ----------------------------------------------------------------------------
    def build(self):
        st = self.st
        if self.layout == "measured":
            xs = self._measured_root_x()
            trees = {c["cord_id"]: self._tree(c) for c in self.roots}
        else:
            xs, trees, cursor, prev_group = {}, {}, 0.0, None
            for c in self.roots:
                if xs and c["group_id"] != prev_group:
                    cursor += st.group_gap
                prev_group = c["group_id"]
                trees[c["cord_id"]] = self._tree(c)
                xs[c["cord_id"]] = cursor
                cursor += st.lane * (1 + len(trees[c["cord_id"]][1]))
        for root in sorted(self.roots, key=lambda c: (xs[c["cord_id"]], c["order"] or 0)):
            self._place_root(root, xs[root["cord_id"]], *trees[root["cord_id"]])
        self._primary_cord(xs, trees)
        return self.meshes

    def _measured_root_x(self):
        """Recorded positions; groups narrower than their cords are widened only to avoid contact."""
        lane = self.st.lane
        by_group = {}
        for c in self.roots:
            by_group.setdefault((c["group_id"], c["direction"]), []).append(c)
        x = {}
        for members in by_group.values():
            members.sort(key=lambda c: (c["order"] or 0, c["cord_id"]))
            xs = [c["attachment"]["position_cm"] * CM for c in members]
            need = lane * (len(members) - 1)
            if xs[-1] - xs[0] < need:
                mid = (xs[0] + xs[-1]) / 2
                xs = [mid - need / 2 + lane * i for i in range(len(members))]
            for c, xv in zip(members, xs):
                x[c["cord_id"]] = xv
        for direction in ("down", "up"):  # contact between neighbouring groups, keeping order
            ordered = sorted((c for c in self.roots if c["direction"] == direction),
                             key=lambda c: (x[c["cord_id"]], c["order"] or 0))
            for prev, cur in zip(ordered, ordered[1:]):
                if x[cur["cord_id"]] < x[prev["cord_id"]] + lane:
                    x[cur["cord_id"]] = x[prev["cord_id"]] + lane
        return x

    def _tree(self, root):
        """Display tie distances (ties separated, kept on short parents) and lane numbers for one root."""
        st, r = self.st, self.st.r
        disp = {}

        def spread(c):
            kids = self.children.get(c["cord_id"], [])
            pos = _separate([k["attachment"]["position_cm"] * CM for k in kids],
                            c["length_cm"] * CM - st.tip - r, st.tie_gap)
            for k, a in zip(kids, pos):
                disp[k["cord_id"]] = a
                spread(k)

        lanes = {}

        def assign(c):  # pre-order, lowest-attached sibling first
            for k in sorted(self.children.get(c["cord_id"], []), key=lambda k: -disp[k["cord_id"]]):
                lanes[k["cord_id"]] = len(lanes) + 1
                assign(k)

        spread(root)
        assign(root)
        return disp, lanes

    def _hang(self, start, dy, total, phase):
        """Points hanging from ``start`` with arc length exactly ``total`` (straight unless the style sways)."""
        st = self.st
        if total <= 0:
            return [start]
        if not st.sway_z and not st.sway_x:
            return [start, add(start, (0.0, dy * total, 0.0))]
        pts, acc, d, prev = [start], 0.0, 0.0, start
        while True:
            d += self.q.hang_step
            amp = 1.0 - math.exp(-(d / st.sway_rise) ** 2)
            p = (start[0] + st.sway_x * amp * math.sin(2 * math.pi * d / st.wave_x + 1.7 * phase),
                 start[1] + dy * d,
                 start[2] + st.sway_z * amp * math.sin(2 * math.pi * d / st.wave_z + phase))
            seg = length(sub(p, prev))
            if acc + seg >= total:
                pts.append(add(prev, mul(sub(p, prev), (total - acc) / seg)))
                return pts
            pts.append(p)
            acc, prev = acc + seg, p

    def _place_root(self, root, x, disp, lanes):
        st, r = self.st, self.st.r
        gi = self.group_index[root["group_id"]]
        side = root["attachment"].get("side")
        z0 = {"R": st.side_offset, "V": -st.side_offset}.get(side, 0.0)
        dy = 1.0 if root["direction"] == "up" else -1.0
        start = (x, dy * st.primary_r * 0.9, z0)
        loops = [] if root["parent_cord_id"] else [((x, 0.0, 0.0), (1.0, 0.0, 0.0), st.primary_r + 0.55 * r)]
        path = self._emit(root, self._hang(start, dy, root["length_cm"] * CM, _phase(root["cord_id"])), _hand(root),
                          loops, x - root["attachment"]["position_cm"] * CM, gi)
        runs = {root["cord_id"]: 0.0}  # length of each cord's run from its tie to where it starts hanging
        self._place_children(root, path, x, z0, dy, gi, disp, lanes, runs)

    def _place_children(self, parent, parent_path, x, z0, dy, gi, disp, lanes, runs):
        st, r, cr = self.st, self.st.r, self.st.corner_r
        kids = self.children.get(parent["cord_id"], [])
        # Tie onto the hanging part of the parent (after its run), keeping recorded order and spacing.
        floor = runs[parent["cord_id"]] + cr + r
        pos = _separate([max(disp[k["cord_id"]], floor) for k in kids],
                        max(floor, parent_path.total - st.tip - r), st.tie_gap)
        for k, a in zip(kids, pos):
            p, t = parent_path.at(a)
            if self.layout == "measured":  # run backward in depth to the lane, then hang
                zk = z0 + lanes[k["cord_id"]] * st.lane
                pts = [(p[0], p[1], p[2] + r * 1.1), (p[0], p[1], zk - cr)]
                for i in range(1, 6):  # quarter-circle corner
                    ang = math.pi / 2 * i / 5
                    pts.append((p[0], p[1] + dy * cr * (1 - math.cos(ang)), zk - cr + cr * math.sin(ang)))
            else:  # run sideways to the cord's own column, then hang
                xk = x + lanes[k["cord_id"]] * st.lane
                pts = [(p[0] + r * 1.1, p[1], p[2]), (xk - cr, p[1], p[2])]
                for i in range(1, 7):
                    ang = math.pi / 2 * i / 6
                    pts.append((xk - cr + cr * math.sin(ang), p[1] + dy * cr * (1 - math.cos(ang)), p[2]))
            run = Path3(pts).total
            runs[k["cord_id"]] = run
            total = k["length_cm"] * CM
            if total > run:
                pts += self._hang(pts[-1], dy, total - run, _phase(k["cord_id"]))[1:]
            else:  # cord shorter than its run: cut it at its recorded length
                cut = Path3(pts)
                pts = [cut.at(s)[0] for s in frange(0.0, total, total / 6)] + [cut.at(total)[0]]
            path = self._emit(k, pts, _hand(k), [(p, t, r + 0.55 * r)], a - k["attachment"]["position_cm"] * CM, gi)
            self._place_children(k, path, x, z0, dy, gi, disp, lanes, runs)

    # --- meshes ----------------------------------------------------------------------------
    def _emit(self, c, path_pts, hand, loops, shift, group_index):
        """Tube, tie loops and knots for one cord; returns its centre-line path.

        Index order inside the cord primitive is loops, then tube, so the viewer can show the
        tie first and grow the cord from it (``extras["draw"]``). Each knot records where its
        triangles are in the knot primitive and where it sits (``extras["knots"][i]["display"]``).
        """
        st, q, r = self.st, self.q, self.st.r
        path = Path3(list(path_pts))
        total = path.total
        bands = color_bands(c["color"], c["length_cm"], recorded_only=True)
        if any(b[2] in ("barber_pole", "mottled") for b in bands):  # denser rings so stripes show
            path = Path3([path.at(s)[0] for s in frange(0.0, total, q.ring_step)] + [path.pts[-1]])
        term = c.get("termination") or {}
        shortened = bool(term.get("length_is_minimum"))  # broken or cut: no tapered tip
        top = bands[0][3][0]

        def color_at(s, j):
            return _strand_color(band_at(bands, s / CM), s, j, hand, q)

        def radius_at(s):  # constant radius, tapered tip unless the end is broken or cut
            if shortened or s < total - st.tip:
                return r
            return r * (0.45 + 0.55 * (total - s) / st.tip)

        cord = Mesh(MAT["cord_recorded_length" if c["length_source"] == "recorded" else "cord_imputed_length"])
        known, inferred = Mesh(MAT["knot_recorded_position"]), Mesh(MAT["knot_inferred_position"])
        knot_extras = []
        draw = {"loops": 0, "tube": 0}
        for k in c["knots"]:
            turns, turns_source = knot_turns(k)
            entry = {**k, "drawn_turns": turns, "turns_source": turns_source, "place": knot_place(k), "display": None}
            knot_extras.append(entry)
        if self.make_meshes:
            for center, axis, major in loops:
                torus(cord, center, axis, major, 0.62 * r, top, q.ring)
            draw["loops"] = len(cord.idx)
            for b in bands[1:]:  # sharp colour change: two rings either side of the boundary
                for s in (b[0] * CM - 1e-4, b[0] * CM + 1e-4):
                    if 0 < s < path.total:
                        path.add_ring_at(s)
            if total > st.tip * 1.2 and not shortened:
                for frac in (1.0, 0.5):
                    path.add_ring_at(total - st.tip * frac)
            sweep(cord, path, radius_at, color_at, hand, q.sides, cap_bulge=0.0 if shortened else 0.6)
            draw["tube"] = len(cord.idx) - draw["loops"]
            for k, entry in zip(c["knots"], knot_extras):
                if k["position_cm"] is None:
                    continue
                at = min(k["position_cm"] * CM, total - (0.0 if shortened else st.tip))
                p, t = path.at(at)
                exact = k["position_source"] == "recorded" and k["position_cm"] <= c["length_cm"]
                mesh = known if exact else inferred  # past the cord end: moved, so inferred
                first = len(mesh.idx)
                knot(mesh, p, t, k, band_at(bands, at / CM)[3][0], r, q.ring)
                entry["display"] = {"at": [round(v, 5) for v in p], "part": "recorded" if exact else "inferred",
                                    "first": first, "count": len(mesh.idx) - first}
        extras = {key: c[key] for key in EXTRA_KEYS}
        extras["termination"] = c.get("termination")
        extras["color"] = c["color"].get("expression")
        extras["color_status"] = c["color"].get("status")
        extras["color_intervals"] = c["color"]["intervals"]
        extras["color_bands"] = [
            {"from_cm": round(lo, 3), "to_cm": round(hi, 3), "mode": mode, "source": source,
             "hex": ["#%02x%02x%02x" % tuple(round(x * 255) for x in rgb) for rgb in rgbs]}
            for lo, hi, mode, rgbs, source in bands]
        extras["knots"] = knot_extras
        extras["draw"] = draw
        extras["display_shift_cm"] = round(shift / CM, 3)
        extras["label"] = self.labels[c["cord_id"]]
        extras["root_group_index"] = group_index
        extras["display_start"] = [round(v, 5) for v in path_pts[0]]
        extras["display_end"] = [round(v, 5) for v in path_pts[-1]]
        extras["layout"] = self.layout
        self.meshes.append((c["cord_id"], extras, [m for m in (cord, known, inferred) if not m.empty()]))
        if self.collect is not None:
            self.collect.append((c["cord_id"], c["parent_cord_id"], list(path_pts)))
        return Path3(path_pts)

    def _primary_cord(self, xs, trees):
        st = self.st
        pc = self.scene["primary_cord"]
        if self.layout == "measured":
            lo = min(0.0, min(xs.values(), default=0.0) - 2 * CM)
            hi = max(pc["length_cm"] * CM, max(xs.values(), default=0.0) + 2 * CM)
        else:  # spans the columns; the recorded length is in extras
            lo = -2 * CM
            hi = max([xs[c["cord_id"]] + st.lane * len(trees[c["cord_id"]][1]) for c in self.roots], default=0.0) + 2 * CM
        path = Path3([(lo, 0.0, 0.0)] + [(x, 0.0, 0.0) for x in frange(lo + CM, hi - CM, 2 * CM)] + [(hi, 0.0, 0.0)])
        recorded = pc.get("color")
        bands = (color_bands(recorded, pc["length_cm"], recorded_only=True) if recorded
                 else [(0.0, pc["length_cm"], "absent", [ABSENT_RGB], None)])
        # Measured: x is the recorded position along the primary cord. Expanded: columns are not to
        # scale, so recorded colour ranges are stretched over the drawn span.
        to_cm = (lambda x: x / CM) if self.layout == "measured" else (lambda x: (x - lo) / ((hi - lo) or 1) * pc["length_cm"])
        hand = _hand(pc)
        mesh = Mesh(MAT["primary_cord"])
        if self.make_meshes:
            if any(b[2] in ("barber_pole", "mottled") for b in bands):
                path = Path3([(x, 0.0, 0.0) for x in frange(lo, hi, self.q.ring_step)] + [(hi, 0.0, 0.0)])
            for band in bands[1:]:
                x = band[0] * CM if self.layout == "measured" else lo + (hi - lo) * band[0] / pc["length_cm"]
                for offset in (-1e-4, 1e-4):
                    if 0 < x - lo + offset < path.total:
                        path.add_ring_at(x - lo + offset)
            sweep(mesh, path, lambda s: st.primary_r if 0.6 * CM < s < path.total - 0.6 * CM else st.primary_r * 0.75,
                  lambda s, j: _strand_color(band_at(bands, to_cm(lo + s)), s, j, hand, self.q), hand, self.q.sides)
        self.meshes.insert(0, ("primary_cord", {
            "length_cm": pc["length_cm"], "length_source": pc["length_source"], "group_count": len(self.group_index),
            "layout": self.layout, "twist": pc.get("twist"),
            "color": recorded.get("expression") if recorded else None,
            "color_intervals": recorded["intervals"] if recorded else [],
            "color_bands": [{"from_cm": round(b[0], 3), "to_cm": round(b[1], 3), "mode": b[2], "source": b[4],
                             "hex": ["#%02x%02x%02x" % tuple(round(x * 255) for x in rgb) for rgb in b[3]]}
                            for b in bands] if recorded else [],
        }, [mesh] if self.make_meshes else []))
