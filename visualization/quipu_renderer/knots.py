"""How a scene knot is read: its decimal place and how many turns to draw.

One place for these rules so the 3D model, the illustrated drawing and the print
layouts agree. They follow the OKR fields as recorded in the scene:

* ``value_type`` is the knot's contribution to the cord value (OKR
  ``knot_value_type``): 10 for a single knot in the tens place, the number of
  turns for a long knot in the units place, turns x 10^p for a long knot in a
  higher place (a few hundred such knots exist).
* ``turns`` is the recorded number of turns (OKR ``NUM_TURNS``), ``None`` when
  not recorded.
"""

from __future__ import annotations

COIL_TYPES = frozenset({"L", "LL", "BL", "SP"})  # long, double long, belted long, spiral: drawn as a coil


def _power_of_ten(n: int) -> int | None:
    p = 0
    while n >= 10 and n % 10 == 0:
        n //= 10
        p += 1
    return p if n == 1 else None


def knot_turns(k: dict) -> tuple[int | None, str | None]:
    """``(turns, source)`` for coil knots: ``"recorded"``, ``"from_value"`` (value 1-9 in the units
    place) or ``(None, "unknown")``. Other knot types return ``(None, None)``."""
    if k.get("type") not in COIL_TYPES:
        return None, None
    if k.get("turns"):
        return int(k["turns"]), "recorded"
    v = k.get("value_type")
    if isinstance(v, int) and 1 <= v <= 9:
        return v, "from_value"
    return None, "unknown"


def knot_place(k: dict) -> int | None:
    """Decimal place a knot counts in (0 units, 1 tens, ...), or None when the record does not say.

    The place is ``value_type`` divided by the knot's turns (1 for single and figure-eight
    knots) when that quotient is a power of ten. A coil knot with no recorded turns and a
    value of 1-9 is in the units place.
    """
    v, kind = k.get("value_type"), k.get("type")
    if not kind or not isinstance(v, int) or v <= 0:
        return None
    n = int(k["turns"]) if kind in COIL_TYPES and k.get("turns") else 1
    if v % n == 0:
        place = _power_of_ten(v // n)
        if place is not None:
            return place
    if kind in COIL_TYPES and not k.get("turns") and v <= 9:
        return 0
    return None
