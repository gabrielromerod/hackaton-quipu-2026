"""Scene 6 and the closing card: what the system achieved, stated with its limits. Numbers are observed results from the
project's analysis export, not claims about the historical meaning of the quipus."""

from draw import INK, LINE, MUTED, PAPER, ease

CARDS = [
    ("118 / 120", "pares sintéticos hallados en 1.º puesto", "solo con números: 34 / 120", 1.0),
    ("3 de 3", "pares de Incahuasi en 1.º puesto", "solo por color: puestos 5 a 18", 5.0),
    ("0.36 vs 0.34", "segmentación: números y color vs color", "diferencia no concluyente", 6.6),
]


def scene_results(f, t, d):
    f.text((640, 70), "Qué logramos", "black", 62, INK, "mm", alpha=ease(t / 0.6))
    for i, (big, line, limit, start) in enumerate(CARDS):
        k = ease((t - start) / 0.6)
        if k <= 0:
            continue
        x, y = 70 + i * 400, 150 + (1 - k) * 30
        f.rect(x, y, 360, 290, fill=PAPER, outline=INK, width=3)
        f.text((x + 180, y + 78), big, "serifb", 58, INK, "mm", alpha=k)
        f.wrapped((x + 180, y + 150), line, "sans", 25, 320, INK, "ma", alpha=k)
        f.wrapped((x + 180, y + 238), limit, "sans", 21, 320, MUTED, "ma", alpha=k)
    k = ease((t - 8.0) / 0.9)
    f.text((640, 520), "Estructura compatible ≠ traducción", "black", 56, INK, "mm", alpha=k)


def scene_outro(f, t, d):
    f.text((640, 250), "Ando fierro", "black", 140, INK, "mm", alpha=ease(t / 0.9))
    f.text((640, 380), "Global Quipu Hackathon 2026", "serif", 38, INK, "mm", alpha=ease((t - 0.6) / 0.8))
    f.line((420, 430), (860, 430), LINE, 2)
    f.text((640, 480), "datos abiertos · análisis medible · visor para explorar", "mono", 24, MUTED, "mm", alpha=ease((t - 1.2) / 0.8))
