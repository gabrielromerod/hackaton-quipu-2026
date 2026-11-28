"""Binary glTF 2.0 (``.glb``) writer for the meshes built by ``model3d.py``. Standard library only."""

from __future__ import annotations

import json
import struct

from .geometry import srgb_to_linear
from .model3d import MATERIALS, build_meshes

LAYOUT_NOTES = {
    "expanded": ("Expanded display layout: every cord has its own evenly spaced column in recorded order (horizontal "
                 "spacing not to scale); cords sway gently. Lengths and knot distances are measured along the drawn "
                 "path and stay exact. See quipu_renderer/model3d.py."),
    "measured": ("Measured layout: pendants at recorded positions, straight hanging cords, depth lanes for "
                 "subsidiaries and widened tight groups are display rules. See quipu_renderer/model3d.py."),
}


def to_glb(scene: dict, layout: str = "expanded", quality: str = "medium") -> bytes:
    """One node per cord (its scene record in ``extras``) under a root node holding the record's metadata."""
    blob = bytearray()
    buffer_views, accessors, meshes, nodes = [], [], [], []

    def view(data: bytes, target):
        while len(blob) % 4:
            blob.append(0)
        buffer_views.append({"buffer": 0, "byteOffset": len(blob), "byteLength": len(data), "target": target})
        blob.extend(data)
        return len(buffer_views) - 1

    def vec(values, kind, with_bounds=False):
        n = {"VEC2": 2, "VEC3": 3}[kind]
        data = b"".join(struct.pack(f"<{n}f", *v) for v in values)
        acc = {"bufferView": view(data, 34962), "componentType": 5126, "count": len(values), "type": kind}
        if with_bounds:
            acc["min"] = [min(v[i] for v in values) for i in range(n)]
            acc["max"] = [max(v[i] for v in values) for i in range(n)]
        accessors.append(acc)
        return len(accessors) - 1

    for name, extras, parts in build_meshes(scene, layout, quality):
        primitives = []
        for m in parts:
            idx = struct.pack(f"<{len(m.idx)}I", *m.idx)
            accessors.append({"bufferView": view(idx, 34963), "componentType": 5125, "count": len(m.idx), "type": "SCALAR"})
            indices = len(accessors) - 1
            colors = [tuple(srgb_to_linear(x) for x in c) for c in m.col]
            primitives.append({"attributes": {"POSITION": vec(m.pos, "VEC3", True), "NORMAL": vec(m.nrm, "VEC3"),
                                              "COLOR_0": vec(colors, "VEC3"), "TEXCOORD_0": vec(m.uv, "VEC2")},
                               "indices": indices, "material": m.material})
        meshes.append({"name": name, "primitives": primitives})
        nodes.append({"name": name, "mesh": len(meshes) - 1, "extras": extras})

    rec = scene["record"]
    nodes.append({"name": f"{rec['quipu_id']}_{rec['okr_id']}", "children": list(range(len(nodes))),
                  "extras": {"record": rec, "schema_version": scene["schema_version"], "corpus_revision": scene["corpus_revision"],
                             "generated_by": scene["generated_by"], "provenance_counts": scene["provenance_counts"],
                             "units": "metres (scene centimetres x 0.01)", "layout": layout,
                             "note": "Structural reconstruction from recorded data, not a translation. " + LAYOUT_NOTES[layout]}})
    gltf = {
        "asset": {"version": "2.0", "generator": "hackaton-quipu-2026 quipu_renderer"},
        "scene": 0, "scenes": [{"nodes": [len(nodes) - 1]}], "nodes": nodes, "meshes": meshes,
        "materials": MATERIALS, "accessors": accessors, "bufferViews": buffer_views,
        "buffers": [{"byteLength": len(blob)}],
    }
    js = json.dumps(gltf, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    js += b" " * (-len(js) % 4)
    while len(blob) % 4:
        blob.append(0)
    total = 12 + 8 + len(js) + 8 + len(blob)
    return (struct.pack("<III", 0x46546C67, 2, total) + struct.pack("<II", len(js), 0x4E4F534A) + js
            + struct.pack("<II", len(blob), 0x004E4942) + bytes(blob))
