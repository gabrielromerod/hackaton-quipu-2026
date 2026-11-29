"""Parse Ascher color expressions and resolve them to the OKR RGB lookup.

Expression grammar observed in Medium ``color_pattern`` (Open Quipu revision
00f56d7):

* ``" | "`` separates distinct color intervals along one cord;
* ``":"`` is the Ascher *mottled* operator (fibres spun from several colors);
* ``"-"`` is the Ascher *barber pole* operator (differently colored components
  twisted together);
* other operators (``*``, ``**``, ``%``) are kept verbatim and flagged.

RGB values come from the source lookup ``okr_ascher_color_dc`` (columns
``R_DEC``, ``G_DEC``, ``B_DEC`` in 0..1 with an ISCC-NBS description). They are
approximate display colors, not measurements of the physical fibre.
"""

from __future__ import annotations

import re
import sqlite3

TOKEN = re.compile(r"[A-Z0-9]+")


def load_palette(con: sqlite3.Connection) -> dict[str, dict]:
    palette = {}
    for row in con.execute(
        "SELECT AS_COLOR_CD, COLOR_DESCR, R_DEC, G_DEC, B_DEC FROM okr_ascher_color_dc"
    ):
        code = (row["AS_COLOR_CD"] or "").strip()
        if not code or any(row[k] is None for k in ("R_DEC", "G_DEC", "B_DEC")):
            continue
        rgb = [round(float(row[k]) * 255) for k in ("R_DEC", "G_DEC", "B_DEC")]
        palette[code] = {"hex": "#%02x%02x%02x" % tuple(rgb), "description": row["COLOR_DESCR"]}
    return palette


def parse_expression(expression: str | None, palette: dict[str, dict]) -> dict:
    """Return a structured color description for one cord.

    ``intervals`` is a list; each interval has ``mode`` (``solid``,
    ``mottled``, ``barber_pole`` or ``other``) and ``components`` with the
    Ascher code, resolved hex color (or ``None``) and description.
    """
    if expression is None or not expression.strip():
        return {"expression": expression, "intervals": [], "resolved": False}
    intervals = []
    resolved = True
    for part in expression.split("|"):
        part = part.strip()
        if not part:
            continue
        if any(op in part for op in ("*", "%")):
            mode = "other"
        elif ":" in part:
            mode = "mottled"
        elif "-" in part:
            mode = "barber_pole"
        else:
            mode = "solid"
        components = []
        for code in TOKEN.findall(part):
            entry = palette.get(code)
            resolved &= entry is not None
            components.append({
                "code": code,
                "hex": entry["hex"] if entry else None,
                "description": entry["description"] if entry else None,
            })
        intervals.append({"text": part, "mode": mode, "components": components})
    return {"expression": expression, "intervals": intervals, "resolved": resolved and bool(intervals)}


def recover_components(interval, row, palette):
    """Use the explicit component fields of a matching source row for compact unknown codes."""
    if interval["mode"] != "solid" or not any(c["hex"] is None for c in interval["components"]):
        return
    if not re.fullmatch(r"[A-Z0-9]+", interval["text"]):
        return
    codes = [(row[f"COLOR_CD_{i}"] or "").strip() for i in range(1, 6)]
    count = len([code for code in codes if code])
    separators = [(row[f"OPERATOR_{i}"] or "").strip() for i in range(1, 5)]
    if not count or not any(code in palette for code in codes[:count]):
        return
    if any(code not in palette for code in codes[:count]):
        interval.update(mode="components_partial",
                        components=[{"code": code, **palette.get(code, {"hex": None, "description": None})}
                                    for code in codes[:count]],
                        component_expression=" + ".join(codes[:count]))
        return
    if count == 1 or any(op not in (":", "-") for op in separators[:count - 1]):
        interval.update(mode="components_only", components=[{"code": code, **palette[code]} for code in codes[:count]],
                        component_expression=" + ".join(codes[:count]))
        return
    expression = codes[0] + "".join(op + code for op, code in zip(separators, codes[1:count]))
    resolved = parse_expression(expression, palette)["intervals"][0]
    interval.update(mode=resolved["mode"], components=resolved["components"], component_expression=expression)
