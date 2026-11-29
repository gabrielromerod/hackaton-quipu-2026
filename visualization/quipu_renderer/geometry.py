"""Mesh primitives for the 3D model: vectors, arc-length paths, tubes, rings and knots.

Everything here is pure geometry. Mesh resolution (``sides``, ring segments) is
passed in by the caller, so quality presets live in ``model3d.py``.
"""

from __future__ import annotations

import math

from .knots import COIL_TYPES, knot_turns

CM = 0.01  # scene centimetres -> glTF metres
ABSENT_RGB = (0.80, 0.80, 0.78)      # no colour recorded
UNRESOLVED_RGB = (0.50, 0.50, 0.50)  # colour code missing from the palette


# --- vectors (plain tuples) -----------------------------------------------------------
def add(a, b): return (a[0] + b[0], a[1] + b[1], a[2] + b[2])
def sub(a, b): return (a[0] - b[0], a[1] - b[1], a[2] - b[2])
def mul(a, s): return (a[0] * s, a[1] * s, a[2] * s)
def dot(a, b): return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
def cross(a, b): return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])
def length(a): return math.sqrt(dot(a, a))


def norm(a):
    n = length(a) or 1.0
    return mul(a, 1.0 / n)


def perpendicular(d):
    helper = (0.0, 0.0, 1.0) if abs(d[2]) < 0.9 else (1.0, 0.0, 0.0)
    return norm(cross(d, helper))


def rotate(v, axis, ang):
    """Rodrigues rotation of ``v`` around unit ``axis``."""
    c, s = math.cos(ang), math.sin(ang)
    return add(add(mul(v, c), mul(cross(axis, v), s)), mul(axis, dot(axis, v) * (1 - c)))


def frange(a, b, step):
    out, x = [], a
    while x < b - 1e-12:
        out.append(x)
        x += step
    return out


# --- colours -----------------------------------------------------------------------------
def hex_rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4))


def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def interval_palette(interval):
    """``(mode, [rgb, ...])`` for one colour interval: solid, barber_pole, mottled, other or unresolved."""
    comps = interval["components"]
    if not comps or any(c["hex"] is None for c in comps):
        return "unresolved", [UNRESOLVED_RGB]
    rgbs = [hex_rgb(c["hex"]) for c in comps]
    if interval["mode"] == "components_only":
        return "components_only", [tuple(sum(channel) / len(rgbs) for channel in zip(*rgbs))]
    return (interval["mode"] if len(rgbs) > 1 else "solid"), rgbs


def cord_palette(color):
    """``(mode, [rgb, ...])`` of a scene colour's first interval, or ``("absent", ...)`` when none is recorded."""
    intervals = (color or {}).get("intervals") or []
    return interval_palette(intervals[0]) if intervals else ("absent", [ABSENT_RGB])


def color_bands(color, length_cm, *, recorded_only=False):
    """Colour intervals along a cord as ``[(start_cm, end_cm, mode, rgbs, source), ...]``.

    ``source`` is ``"recorded"`` when the interval carries a recorded ``range_cm`` and
    ``"even_split"`` when a cord with several intervals has no recorded ranges, so they are
    drawn as equal parts. Bands cover ``[0, length_cm]``: a recorded range is clipped to the
    drawn cord, and the first and last bands extend to its ends.
    With ``recorded_only``, gaps and ambiguous patterns use a neutral display
    color and unlocated transitions are left unplaced.
    """
    intervals = (color or {}).get("intervals") or []
    if not intervals:
        return [(0.0, length_cm, "absent", [ABSENT_RGB], None)]
    if recorded_only:
        def display(iv):
            text = iv.get("component_expression", iv.get("text", ""))
            if iv["mode"] == "other" or (":" in text and "-" in text):
                return "complex", [UNRESOLVED_RGB]
            return interval_palette(iv)

        if len(intervals) == 1 and not intervals[0].get("range_cm"):
            return [(0.0, length_cm, *display(intervals[0]), "expression")]
        if (not all(iv.get("range_cm") for iv in intervals) or
                any(a["range_cm"][1] > b["range_cm"][0] + 1e-9 for a, b in zip(intervals, intervals[1:]))):
            return [(0.0, length_cm, "unlocated", [UNRESOLVED_RGB], None)]
        bands, cursor = [], 0.0
        for iv in intervals:
            start, end = (max(0.0, min(v, length_cm)) for v in iv["range_cm"])
            if cursor < start:
                bands.append((cursor, start, "unlocated", [UNRESOLVED_RGB], None))
            if start < end:
                bands.append((start, end, *display(iv), "recorded"))
            cursor = max(cursor, end)
        if cursor < length_cm:
            bands.append((cursor, length_cm, "unlocated", [UNRESOLVED_RGB], None))
        return bands
    if len(intervals) == 1:
        return [(0.0, length_cm, *interval_palette(intervals[0]), "recorded")]
    ranged = all(iv.get("range_cm") for iv in intervals)
    ordered = ranged and all(a["range_cm"][1] <= b["range_cm"][0] + 1e-9 for a, b in zip(intervals, intervals[1:]))
    bands = []
    n = len(intervals)
    for i, iv in enumerate(intervals):
        if ordered:
            lo, hi, source = iv["range_cm"][0], iv["range_cm"][1], "recorded"
        else:  # ranges missing or overlapping: equal parts in recorded order
            lo, hi, source = length_cm * i / n, length_cm * (i + 1) / n, "even_split"
        if i == 0:
            lo = 0.0
        if i == n - 1:
            hi = max(hi, length_cm)
        bands.append((min(lo, length_cm), min(hi, length_cm), *interval_palette(iv), source))
    for i in range(1, n):  # a gap between recorded ranges keeps the earlier colour until the next starts
        if bands[i - 1][1] < bands[i][0]:
            bands[i - 1] = (bands[i - 1][0], bands[i][0], *bands[i - 1][2:])
    return [b for b in bands if b[1] > b[0]] or [bands[-1]]


def band_at(bands, s_cm):
    """The band covering ``s_cm`` (the last band past the end)."""
    for b in bands:
        if s_cm < b[1]:
            return b
    return bands[-1]


# --- meshes ------------------------------------------------------------------------------
class Mesh:
    """One glTF primitive: vertex attributes, triangle indices and a material index."""

    def __init__(self, material):
        self.material = material
        self.pos, self.nrm, self.col, self.uv, self.idx = [], [], [], [], []

    def vertex(self, p, n, c, uv):
        self.pos.append(p)
        self.nrm.append(n)
        self.col.append(c)
        self.uv.append(uv)
        return len(self.pos) - 1

    def empty(self):
        return not self.idx


class Path3:
    """Polyline with arc-length lookup."""

    def __init__(self, pts):
        self.pts = pts
        self.s = [0.0]
        for a, b in zip(pts, pts[1:]):
            self.s.append(self.s[-1] + length(sub(b, a)))

    @property
    def total(self):
        return self.s[-1]

    def at(self, s):
        """``(point, unit tangent)`` at arc length ``s``."""
        s = max(0.0, min(s, self.total))
        for i in range(1, len(self.pts)):
            if s <= self.s[i] or i == len(self.pts) - 1:
                seg = self.s[i] - self.s[i - 1] or 1e-12
                t = (s - self.s[i - 1]) / seg
                p = add(self.pts[i - 1], mul(sub(self.pts[i], self.pts[i - 1]), t))
                return p, norm(sub(self.pts[i], self.pts[i - 1]))
        return self.pts[-1], (0.0, -1.0, 0.0)

    def add_ring_at(self, s):
        """Insert a vertex ring at arc length ``s`` (used where a tip taper starts)."""
        p, _ = self.at(s)
        i = next(i for i, si in enumerate(self.s) if si >= s)
        if abs(self.s[i] - s) > 1e-9:
            self.pts.insert(i, p)
            self.s.insert(i, s)


def sweep(mesh, path: Path3, radius_at, color_at, hand, sides, cap_end=True, cap_bulge=0.6):
    """Tube along ``path`` with parallel-transported frames.

    ``radius_at(s)`` gives the radius at arc length ``s`` (metres); ``color_at(s, j)``
    the colour of side ``j``. ``hand`` (+1 Z, -1 S) mirrors the texture u coordinate
    so a ply texture twists the recorded way; with ``hand`` 0 (ply not recorded) u is
    held at 0, so the texture shows level bands that lean neither way. The end cap
    bulges ``cap_bulge`` times the end radius (0: a flat, cut-looking end).
    """
    pts = path.pts
    tangents = []
    for i in range(len(pts)):
        a = pts[max(i - 1, 0)]
        b = pts[min(i + 1, len(pts) - 1)]
        tangents.append(norm(sub(b, a)))
    u = perpendicular(tangents[0])
    base = len(mesh.pos)
    for i, (p, t) in enumerate(zip(pts, tangents)):
        u = norm(sub(u, mul(t, dot(u, t))))  # parallel transport
        v = cross(t, u)
        r = radius_at(path.s[i])
        for j in range(sides + 1):
            a = 2 * math.pi * j / sides
            n = add(mul(u, math.cos(a)), mul(v, math.sin(a)))
            uu = j / sides if hand > 0 else 1 - j / sides if hand < 0 else 0.0
            mesh.vertex(add(p, mul(n, r)), n, color_at(path.s[i], j), (uu, path.s[i] / CM))
    row = sides + 1
    for i in range(len(pts) - 1):
        for j in range(sides):
            a, b = base + i * row + j, base + (i + 1) * row + j
            mesh.idx += [a, b, a + 1, a + 1, b, b + 1]
    if cap_end:
        last = base + (len(pts) - 1) * row
        tip = mesh.vertex(add(pts[-1], mul(tangents[-1], radius_at(path.total) * cap_bulge)), tangents[-1],
                          color_at(path.total, 0), (0.5, path.total / CM))
        for j in range(sides):
            mesh.idx += [last + j, tip, last + j + 1]


def torus(mesh, center, axis, major, minor, rgb, ring):
    """Ring around ``axis`` through ``center``. ``ring`` is ``(segments, tube segments)``."""
    segs, tube_segs = ring
    u = perpendicular(axis)
    v = cross(axis, u)
    base = len(mesh.pos)
    for i in range(segs + 1):
        a = 2 * math.pi * i / segs
        ring_dir = add(mul(u, math.cos(a)), mul(v, math.sin(a)))
        ring_center = add(center, mul(ring_dir, major))
        for j in range(tube_segs + 1):
            b = 2 * math.pi * j / tube_segs
            n = add(mul(ring_dir, math.cos(b)), mul(axis, math.sin(b)))
            mesh.vertex(add(ring_center, mul(n, minor)), n, rgb, (j / tube_segs, i / segs * 0.6))
    row = tube_segs + 1
    for i in range(segs):
        for j in range(tube_segs):
            a, b = base + i * row + j, base + (i + 1) * row + j
            mesh.idx += [a, b, a + 1, a + 1, b, b + 1]


def knot(mesh, center, t, k, rgb, r, ring):
    """Knot made of wraps of the cord's own colour, tilted by its recorded S/Z direction.

    S (single): a tilted wrap; L, LL, BL, SP (coils): one wrap per turn (see
    ``knots.knot_turns``; two when the turns are unknown); E (figure-eight): two
    crossed wraps, EE (double figure-eight) four. Any other type: one plain wrap.
    ``r`` is the cord radius.
    """
    kind = k.get("type")
    tilt_sign = {"Z": 1.0, "S": -1.0}.get(k.get("direction"), 0.0)
    side = perpendicular(t)
    luminance = dot(rgb, (0.2126, 0.7152, 0.0722))
    shade = tuple(c * 0.68 if luminance > 0.33 else c + 0.2 * (1 - c) for c in rgb)
    # Slightly widen the silhouette for readability; axial positions and turns stay to scale.
    width = 1.15

    def wrap(at, tilt, major=1.05 * r, minor=0.52 * r):
        torus(mesh, at, norm(rotate(t, side, tilt)), major * width, minor, shade, ring)

    if kind == "S":
        wrap(center, math.radians(28) * tilt_sign)
        wrap(center, math.radians(-10) * tilt_sign, major=0.95 * r, minor=0.45 * r)
    elif kind in COIL_TYPES:
        turns = max(2, knot_turns(k)[0] or 2)
        step = 0.95 * r
        for i in range(turns):
            wrap(add(center, mul(t, (i - (turns - 1) / 2) * step)), math.radians(16) * tilt_sign,
                 major=1.0 * r, minor=0.5 * r)
    elif kind in ("E", "EE"):
        offsets = (-0.55, 0.55) if kind == "E" else (-1.65, -0.55, 0.55, 1.65)
        sign = tilt_sign or 1.0
        for i, off in enumerate(offsets):  # crossed wraps
            wrap(add(center, mul(t, off * r)), math.radians(-32 if i % 2 else 32) * sign)
    else:
        wrap(center, 0.0, major=1.0 * r, minor=0.6 * r)
