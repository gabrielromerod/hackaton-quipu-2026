"""Scenes 1 and 2: what the quipus are, and the three steps of the system. Each scene draws one frame at local time t (s)."""

import math
import random

from draw import CAT, INK, LINE, MUTED, PAPER, ROPE, clamp, ease, lerp, mix


def hanging_row(f, x0, x1, y, count, longest, t, start, step, seed=3, width=7):
    """A primary cord with cords that grow down from it one after another."""
    rnd = random.Random(seed)
    f.line((x0 - 14, y), (x1 + 14, y), INK, 9)
    for i in range(count):
        x = lerp(x0, x1, i / (count - 1))
        length = longest * (0.55 + 0.45 * rnd.random())
        c1, c2 = rnd.choice(ROPE), rnd.choice(ROPE)
        k = ease((t - start - i * step) / 0.55)
        f.rope(x, y + 5, y + 5 + length * k, width, c1, c2, sway=1.2)


def scene_title(f, t, d):
    f.text((640, 120), "Quipus", "black", 150, INK, "mm", alpha=ease(t / 1.2))
    f.text((640, 215), "¿hay estructura medible?", "serif", 36, MUTED, "mm", alpha=ease((t - 2.4) / 1.0))
    hanging_row(f, 150, 1130, 290, 44, 210, t, start=0.5, step=0.07)
    count = int(606 * ease((t - 1.0) / 3.6))
    f.text((640, 570), f"{count}", "mono", 64, INK, "mm", alpha=ease((t - 0.8) / 0.6))
    f.text((640, 615), "registros abiertos de quipus · Open Quipu", "sans", 24, MUTED, "mm", alpha=ease((t - 1.2) / 0.8))


def card(f, x, y, w, h, number, title, k, active):
    f.rect(x, y + (1 - k) * 24, w, h, fill=PAPER, outline=INK, width=5 if active else 2)
    f.circle((x + 38, y + 40 + (1 - k) * 24), 22, fill=INK)
    f.text((x + 38, y + 40 + (1 - k) * 24), str(number), "sans", 26, PAPER, "mm")
    f.text((x + 78, y + 40 + (1 - k) * 24), title, "serifb", 30, INK, "lm")


def mini_segment(f, x, y, w, t):
    """Cords with brackets: a quipu cut into groups."""
    sizes, rnd = [3, 5, 4], random.Random(8)
    n, gap, at = sum(sizes), 16, x
    for g, size in enumerate(sizes):
        c = CAT[g]
        for _ in range(size):
            f.rope(at, y, y + 84, 6, mix(c, PAPER, 0.2), c, 0.5)
            at += 22
        f.line((at - 22 * size - 4, y + 104), (at - 8, y + 104), c, int(1 + 4 * clamp(t - 0.4)))
        at += gap


def mini_classify(f, x, y, t):
    f.text((x, y), "650 = 280 + 370", "mono", 28, INK, alpha=clamp(t))
    f.text((x, y + 44), "plantillas · sumas · posiciones", "sans", 21, MUTED, alpha=clamp(t - 0.2))
    for i, c in enumerate(CAT[:6]):
        f.rect(x + i * 46, y + 92, 36, 36, fill=c)


def mini_chance(f, x, y, t):
    heights = [3, 6, 11, 18, 26, 31, 26, 18, 11, 6, 3]
    for i, hh in enumerate(heights):
        f.rect(x + i * 20, y + 66 - hh * 1.7 * clamp(t), 16, hh * 1.7 * clamp(t), fill=LINE)
    f.line((x + 10 * 20 + 24, y + 4), (x + 10 * 20 + 24, y + 74), INK, 4)
    f.text((x, y + 92), "¿mejor que el azar?", "sans", 22, MUTED)


def scene_pipeline(f, t, d):
    f.text((640, 78), "Cómo funciona", "black", 62, INK, "mm", alpha=ease(t / 0.8))
    specs = [(1.9, "Segmentar"), (4.3, "Clasificar"), (6.1, "Comparar con el azar")]  # timed to the words of the narration
    for i, (start, title) in enumerate(specs):
        k = ease((t - start) / 0.6)
        if k <= 0:
            continue
        x = 70 + i * 400
        active = i == max(j for j, (s, _) in enumerate(specs) if t >= s)
        card(f, x, 150, 360, 330, i + 1, title, k, active)
        local = t - start
        if i == 0:
            mini_segment(f, x + 50, 260 + (1 - k) * 24, 300, local)
        elif i == 1:
            mini_classify(f, x + 34, 262 + (1 - k) * 24, local)
        else:
            mini_chance(f, x + 56, 270 + (1 - k) * 24, local)
        if i < 2 and t > specs[i + 1][0]:
            ax = x + 372
            f.line((ax, 315), (ax + 24, 315), INK, 4)
            f.line((ax + 24, 315), (ax + 16, 308), INK, 4)
            f.line((ax + 24, 315), (ax + 16, 322), INK, 4)
