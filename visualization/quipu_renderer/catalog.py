"""Catalog membership and the existing analysis results consumed by the viewer."""

import hashlib
import json
import logging
from threading import Lock
from collections import defaultdict
from functools import lru_cache

_report_lock = Lock()


@lru_cache(maxsize=1)
def _visual_search(directory):
    raw = (directory / "visual-search.json").read_bytes()
    return json.loads(raw), hashlib.sha256(raw).hexdigest()


@lru_cache(maxsize=1)
def _group_patterns(directory):
    return json.loads((directory / "group-patterns.json").read_bytes())


def visual_search(directory):
    with _report_lock:
        return _visual_search(directory)


def group_patterns(directory):
    with _report_lock:
        return _group_patterns(directory)


def page_name(quipu_id, okr_id):
    return f"{quipu_id}_{okr_id}_3d.html"


def catalog_groups(scene):
    """One entry per recorded group. A subsidiary follows its pendant's group."""
    groups = {}
    children = defaultdict(list)
    for cord in scene["cords"]:
        children[cord["parent_cord_id"]].append(cord["cord_id"])
    pendants = sorted((c for c in scene["cords"] if c["level"] == 1),
                      key=lambda c: (c["order"] or 0, c["cord_id"]))
    for cord in pendants:
        gid = cord["group_id"]
        if gid is not None:
            groups.setdefault(gid, []).append(cord)

    result = []
    for number, (gid, cords) in enumerate(groups.items(), 1):
        ids = [c["cord_id"] for c in cords]
        members = set(ids)
        queue = ids.copy()
        for cid in queue:
            for child in children[cid]:
                if child not in members:
                    members.add(child)
                    queue.append(child)
        values = [c["value"] for c in cords if c["value"] is not None]
        result.append({"number": number, "source_group_id": gid, "cord_ids": ids, "member_ids": queue,
                       "size": len(ids), "subs": len(queue) - len(ids),
                       "total": sum(values) if len(values) == len(ids) else None,
                       "observed_sum": sum(values) if values else None, "metrics": {}})
    return result


@lru_cache(maxsize=2)
def load_similarity(processed):
    try:
        search, digest = visual_search(processed)
        patterns = group_patterns(processed)
        if (patterns["input_sha256"] != digest
                or patterns["corpus_revision"] != search["parameters"]["revision"]):
            raise ValueError("The group patterns and visual search were generated from different inputs")
        records = search["records"]
        numbers = {}
        for key, record in records.items():
            group_ids = dict.fromkeys(g["source_group_id"] for g in record["groups"] if g.get("source_group_id") is not None)
            numbers[key] = {gid: i for i, gid in enumerate(group_ids, 1)}
        return records, patterns["groups"], patterns["corpus_revision"], numbers
    except (OSError, ValueError, KeyError) as exc:
        logging.warning("3D similarity results unavailable: %s", exc)
        return None


def attach_similarity(scene, groups, store, pages, previews):
    if not store:
        return False
    records, patterns, revision, numbers = store
    record = scene["record"]
    key = f"{record['quipu_id']}:{record.get('record_index', 1)}"
    source = records.get(key)
    if not source or source.get("okr_id") != record["okr_id"] or revision != scene["corpus_revision"]:
        return False
    by_members = {tuple(g["cord_ids"]): g for g in source["groups"]}
    metrics = {"combined": "combined", "knots": "knot", "branch": "branch", "shape": "shape", "color": "color"}
    for group in groups:
        recorded = by_members.get(tuple(group["cord_ids"]))
        if not recorded or recorded.get("source_group_id") != group["source_group_id"]:
            continue
        entry = patterns.get(f"{key}:G{recorded['number']}", {})
        for mode, field in metrics.items():
            pack = entry.get(f"{field}_neighbors") or {}
            hits = []
            for hit in pack.get("neighbors", [])[:6]:
                target_meta = patterns.get(hit["group_uid"])
                target = records.get(target_meta["record_key"]) if target_meta else None
                if not target or not target.get("okr_id"):
                    continue
                match = target["groups"][target_meta["group_index"]]
                gid = match.get("source_group_id")
                if gid is None or match.get("issues"):
                    continue
                name = page_name(target["quipu_id"], target["okr_id"])
                cord_ids = set(match["cord_ids"])
                values = {c["cord_id"]: c.get("total_value") for c in target["cords"] if c["cord_id"] in cord_ids}
                hits.append({**hit, "okr_id": target["okr_id"], "quipu_id": target["quipu_id"],
                             "provenance": target.get("provenance"), "group_number": numbers[target["key"]][gid],
                             "size": match["size"], "total": match.get("total"),
                             "values": [values.get(cid) for cid in match["cord_ids"]],
                             "href": f"{name}#group-{gid}" if name in pages else None,
                             "preview": f"{name.removesuffix('_3d.html')}_G{gid}.glb?view=mesh-v3"
                             if previews and name in pages else None})
            if hits:
                group["metrics"][mode] = {"searched_objects": pack.get("searched_objects"), "neighbors": hits}
    return True
