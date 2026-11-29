"""Scene 5: the real viewer. Screenshots of the running app (captured 2026-11-29) with a slow zoom and cross-fades."""

import cv2

from draw import INK, MUTED, clamp, ease, lerp

STILLS = [
    ("drawing.jpg", "Se dibuja cuerda por cuerda"),
    ("labels.jpg", "Orden y valor de cada cuerda"),
    ("group.jpg", "Un grupo elegido y sus parecidos"),
    ("compare.jpg", "Comparación lado a lado"),
    ("huanuco.jpg", "Contra el quipu de Huánuco"),
]
WIN = (150, 70, 980, 550)  # x, y, w, h of the window on the page
_cache = {}


def load(folder):
    for name, _ in STILLS:
        image = cv2.cvtColor(cv2.imread(str(folder / name)), cv2.COLOR_BGR2RGB)
        _cache[name] = cv2.resize(image, (1120, 628), interpolation=cv2.INTER_CUBIC)


def zoomed(name, k):
    """The still at zoom 1.0 -> 1.09, cropped around its centre and scaled to the window."""
    base = _cache[name]
    z = lerp(1.0, 1.09, k)
    w, h = int(1120 / z), int(628 / z)
    x, y = int((1120 - w) * 0.42), int((628 - h) * 0.3)
    return cv2.resize(base[y : y + h, x : x + w], (WIN[2], WIN[3]), interpolation=cv2.INTER_AREA)


def scene_demo(f, t, d):
    per = d / len(STILLS)
    index = min(int(t // per), len(STILLS) - 1)
    local = (t - index * per) / per
    name, caption = STILLS[index]
    image = zoomed(name, local)
    if index > 0 and t - index * per < 0.35:  # cross-fade from the previous still
        previous = zoomed(STILLS[index - 1][0], 1.0)
        mix = ease((t - index * per) / 0.35)
        image = cv2.addWeighted(image, mix, previous, 1 - mix, 0)
    f.paste(image, WIN[0], WIN[1])
    f.rect(*WIN, outline=INK, width=3)
    f.text((WIN[0], WIN[1] - 22), "El visor, en vivo", "black", 40, INK, "lm", alpha=ease(t / 0.6))
    f.text((WIN[0] + WIN[2], WIN[1] - 22), caption, "sans", 24, MUTED, "rm", alpha=clamp(1 - abs(local - 0.5) * 0.6))
