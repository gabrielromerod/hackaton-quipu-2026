"""Scenes 3 and 4: the two ideas of the analysis, drawn as concepts (segmentation; classification against chance).
The numbers are the observed results in the project's metrics export (revision 00f56d77, seed 1549, 999 shuffles)."""

import math
import random

from draw import CAT, INK, LINE, MUTED, PAPER, clamp, ease, lerp, mix

GROUPS = [6, 9, 5, 8, 7]  # cords per group in the sketch


def scene_segmentation(f, t, d):
    f.text((640, 70), "1 · Segmentar", "black", 58, INK, "mm", alpha=ease(t / 0.6))
    rnd = random.Random(11)
    n, y0, x0, pitch, gap = sum(GROUPS), 150, 170, 26, 34
    x, index = x0, 0
    f.line((x0 - 20, y0), (x0 + n * pitch + gap * (len(GROUPS) - 1) + 10, y0), INK, 8)
    for g, size in enumerate(GROUPS):
        start = x
        for _ in range(size):
            k = ease((t - 0.2 - index * 0.04) / 0.5)
            tone = CAT[g] if t > 3.2 else (140, 140, 140)  # colours appear when the groups are found
            f.rope(x, y0 + 4, y0 + 4 + (140 + rnd.randint(-18, 18)) * k, 6, mix(tone, PAPER, 0.25), tone, 0.6)
            x += pitch
            index += 1
        end = x - pitch
        if t > 2.0:
            a = ease((t - 2.0 - g * 0.25) / 0.5)
            f.line((start - 8, y0 + 168), (lerp(start - 8, end + 8, a), y0 + 168), CAT[g], 5)
            f.text(((start + end) / 2, y0 + 192), f"G{g + 1}", "sans", 24, CAT[g], "mm", alpha=a)
        if g < len(GROUPS) - 1 and t > 1.4:
            f.dashed((x - pitch / 2 + gap / 2 + 2, y0 + 8), (x - pitch / 2 + gap / 2 + 2, y0 + 150), MUTED, 2, 8)
        x += gap
    f.text((640, 400), "un espacio entre cuerdas marca el límite de un grupo", "serif", 25, MUTED, "mm", alpha=ease((t - 1.4) / 0.8))
    bars = [("dentro de un grupo", 0.536, INK, 5.0), ("entre grupos distintos", 0.260, (140, 140, 140), 8.2)]
    f.text((170, 445), "¿repiten color las cuerdas vecinas?", "sans", 24, MUTED, alpha=ease((t - 4.4) / 0.6))
    for i, (label, share, color, start) in enumerate(bars):
        y = 490 + i * 56
        k = ease((t - start) / 1.2)
        if k <= 0:
            continue
        f.text((170, y + 20), label, "sans", 23, INK, "lm")
        f.rect(430, y, 640 * share / 0.6 * k, 38, fill=color)
        f.text((440 + 640 * share / 0.6 * k, y + 19), f"{share * 100 * k:.0f}%", "mono", 28, INK, "lm", alpha=k)


def histogram(f, x, y, w, h, t):
    """Chance: counts from 999 shuffles drawn as a bell; dots fall into place."""
    bars = [math.exp(-((i - 12) / 4.2) ** 2) for i in range(36)]
    bw = w / len(bars)
    for i, v in enumerate(bars):
        k = clamp((t - 0.2 - abs(i - 12) * 0.03) / 1.6)
        f.rect(x + i * bw + 1, y + h - v * h * 0.8 * k, bw - 2, v * h * 0.8 * k, fill=(205, 205, 200))
    f.line((x, y + h), (x + w, y + h), INK, 3)
    f.text((x, y + h + 26), "0", "mono", 20, MUTED, "ma")
    f.text((x + w, y + h + 26), "70 series", "mono", 20, MUTED, "ra")
    if t > 2.2:
        f.text((x + 12 * bw, y + h + 26), "azar ≈ 16", "sans", 22, MUTED, "ma", alpha=ease((t - 2.2) / 0.5))
    k = ease((t - 3.0) / 1.2)
    if k > 0:
        px = x + (61 / 70) * w * k
        f.line((px, y + 6), (px, y + h), INK, 5)
        if k > 0.95:
            f.text((px, y - 6), "observado: 61 de 69", "sans", 24, INK, "mb")


VERDICTS = [
    ("FUNCIONA", "color ↔ grupos · 4.ª posición en Santa", INK, PAPER, 5.2),
    ("PARCIAL", "búsqueda de pares · segmentación", (140, 140, 140), PAPER, 6.2),
    ("FALLA", "eco de cierre: 0 de 23 quipus", PAPER, INK, 7.2),
]


def scene_classification(f, t, d):
    f.text((640, 70), "2 · Clasificar y comparar con el azar", "black", 52, INK, "mm", alpha=ease(t / 0.6))
    f.text((330, 135), "Santa: ¿cuántas series tienen el patrón en 4.ª posición?", "sans", 23, MUTED, "mm", alpha=ease((t - 0.2) / 0.6))
    histogram(f, 70, 225, 520, 220, t)
    for row, (label, note, fill, ink, start) in enumerate(VERDICTS):
        k = ease((t - start) / 0.5)
        if k <= 0:
            continue
        y = 190 + row * 100
        f.rect(660 + (1 - k) * 50, y, 540, 78, fill=fill, outline=INK, width=3)
        f.text((680 + (1 - k) * 50, y + 22), label, "sans", 30, ink, "lm", alpha=k)
        f.text((680 + (1 - k) * 50, y + 56), note, "sans", 22, ink, "lm", alpha=k)
    f.text((640, 560), "cada regla se mide contra mil barajes: nada se da por bueno sin probarlo", "serif", 25, MUTED, "mm", alpha=ease((t - 7.8) / 0.8))
