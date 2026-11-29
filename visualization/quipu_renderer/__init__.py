"""Draw ``quipu-scene`` records (0.1 and 0.2) as SVG, glTF 3D models and a standalone 3D viewer.

    from quipu_renderer import Quipu

    quipu = Quipu("dataset/processed/reconstruction/scenes/QU0001_KH0002.json", quality="low")
    quipu.save("kh0002.html", highlights={"Block A": "1-6, 9"})

Modules: ``quipu`` (public class), ``svg`` (2D), ``model3d`` (3D layout and quality
presets), ``geometry`` (mesh primitives), ``gltf`` (.glb writer), ``knots`` (knot place and turns), ``web/`` (3D viewer page, styles and scripts).
"""

from .quipu import Quipu

__all__ = ["Quipu"]
