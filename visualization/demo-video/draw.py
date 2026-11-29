"""Drawing helpers for the demo video: a frame is a numpy image; shapes are drawn with OpenCV (anti-aliased), text with PIL
on top, so one frame costs one conversion. Colours are RGB. Ink on paper, like the viewer."""

import math
from functools import lru_cache

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

W, H, FPS = 1280, 720, 30
PAPER = (250, 250, 248)
INK = (10, 10, 10)
MUTED = (106, 106, 103)
LINE = (212, 212, 208)
CAT = [(42, 111, 219), (232, 89, 12), (47, 158, 68), (194, 37, 92), (112, 72, 232), (12, 133, 153), (217, 164, 0), (143, 91, 46)]
ROPE = [(168, 101, 64), (43, 43, 43), (217, 195, 160), (140, 140, 140), (194, 91, 58), (58, 90, 140), (232, 224, 208)]

FONTS = {
    "black": r"C:\Windows\Fonts\OLDENGL.TTF",
    "serif": r"C:\Windows\Fonts\georgia.ttf",
    "serifb": r"C:\Windows\Fonts\georgiab.ttf",
    "sans": r"C:\Windows\Fonts\segoeui.ttf",
    "mono": r"C:\Windows\Fonts\consola.ttf",
}


@lru_cache(maxsize=None)
def font(kind, size):
    return ImageFont.truetype(FONTS[kind], size)


def clamp(x, lo=0.0, hi=1.0):
    return max(lo, min(hi, x))


def ease(x):
    x = clamp(x)
    return 4 * x**3 if x < 0.5 else 1 - (-2 * x + 2) ** 3 / 2


def lerp(a, b, k):
    return a + (b - a) * k


def mix(c1, c2, k):
    return tuple(int(lerp(a, b, k)) for a, b in zip(c1, c2))


class Frame:
    """One image under construction. Shapes go straight onto the pixels; text is queued and drawn last."""

    def __init__(self):
        self.px = np.full((H, W, 3), PAPER, dtype=np.uint8)
        self._text = []

    # --- shapes ---------------------------------------------------------------------------------------------------
    def line(self, p, q, color=INK, width=2):
        cv2.line(self.px, (int(p[0]), int(p[1])), (int(q[0]), int(q[1])), color, width, cv2.LINE_AA)

    def dashed(self, p, q, color=MUTED, width=2, dash=10):
        length = math.dist(p, q)
        steps = max(int(length // (dash * 2)), 1)
        for i in range(steps):
            a = i / steps
            b = a + (dash / length)
            self.line((lerp(p[0], q[0], a), lerp(p[1], q[1], a)), (lerp(p[0], q[0], b), lerp(p[1], q[1], b)), color, width)

    def rect(self, x, y, w, h, fill=None, outline=None, width=2):
        if w <= 0 or h <= 0:
            return
        x, y, w, h = int(x), int(y), int(w), int(h)
        if fill is not None:
            cv2.rectangle(self.px, (x, y), (x + w, y + h), fill, -1)
        if outline is not None:
            cv2.rectangle(self.px, (x, y), (x + w, y + h), outline, width, cv2.LINE_AA)

    def circle(self, c, r, fill=None, outline=None, width=2):
        if fill is not None:
            cv2.circle(self.px, (int(c[0]), int(c[1])), int(r), fill, -1, cv2.LINE_AA)
        if outline is not None:
            cv2.circle(self.px, (int(c[0]), int(c[1])), int(r), outline, width, cv2.LINE_AA)

    def polyline(self, pts, color, width):
        cv2.polylines(self.px, [np.array(pts, dtype=np.int32)], False, color, width, cv2.LINE_AA)

    def rope(self, x, y0, y1, width, c1, c2, sway=0.0):
        """A twisted cord hanging from (x, y0) to (x, y1): a body in c1 with diagonal strands in c2."""
        if y1 - y0 < 2:
            return
        n = max(int((y1 - y0) // 4), 2)
        pts = [(x + sway * math.sin(i * 0.35), y0 + (y1 - y0) * i / n) for i in range(n + 1)]
        self.polyline(pts, c1, width)
        for i in range(0, n, 2):
            (ax, ay), (bx, by) = pts[i], pts[i + 1]
            self.line((ax - width / 2 + 1, ay), (bx + width / 2 - 1, by + 3), c2, 1)

    def blend(self, image, alpha):
        """Cross-fade an RGB numpy image (same size) over the frame."""
        if alpha > 0:
            self.px = cv2.addWeighted(image, alpha, self.px, 1 - alpha, 0)

    def paste(self, image, x, y, alpha=1.0):
        """Paste an RGB image at (x, y), clipped to the frame."""
        h, w = image.shape[:2]
        x0, y0, x1, y1 = max(x, 0), max(y, 0), min(x + w, W), min(y + h, H)
        if x1 <= x0 or y1 <= y0 or alpha <= 0:
            return
        crop = image[y0 - y : y1 - y, x0 - x : x1 - x]
        region = self.px[y0:y1, x0:x1]
        self.px[y0:y1, x0:x1] = cv2.addWeighted(crop, alpha, region, 1 - alpha, 0)

    # --- text -------------------------------------------------------------------------------------------------------
    def text(self, xy, s, kind="sans", size=28, fill=INK, anchor="la", alpha=1.0):
        if alpha > 0:
            self._text.append((xy, s, font(kind, size), fill, anchor, alpha))

    def wrapped(self, xy, s, kind, size, width, fill=INK, anchor="ma", line_gap=1.25, alpha=1.0):
        f, words, lines, line = font(kind, size), s.split(), [], ""
        for word in words:
            trial = f"{line} {word}".strip()
            if f.getlength(trial) <= width or not line:
                line = trial
            else:
                lines.append(line)
                line = word
        lines.append(line)
        for i, text in enumerate(lines):
            self.text((xy[0], xy[1] + i * size * line_gap), text, kind, size, fill, anchor, alpha)
        return len(lines)

    def bytes(self):
        image = Image.fromarray(self.px)
        layer = Image.new("RGBA", image.size, (0, 0, 0, 0))
        draw = ImageDraw.Draw(layer)
        for xy, s, f, fill, anchor, alpha in self._text:
            draw.text(xy, s, font=f, fill=(*fill, int(255 * alpha)), anchor=anchor)
        image = Image.alpha_composite(image.convert("RGBA"), layer).convert("RGB")
        return image.tobytes()
