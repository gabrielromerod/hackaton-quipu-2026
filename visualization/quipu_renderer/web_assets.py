"""Three.js assets for the local server and offline HTML exports."""

from pathlib import Path

VENDOR = Path(__file__).parent / "web" / "vendor"
THREE_CDN = "https://cdn.jsdelivr.net/npm/three@0.147.0/"
THREE_ASSETS = {
    "three.min.js": "build/three.min.js",
    "GLTFLoader.js": "examples/js/loaders/GLTFLoader.js",
    "OrbitControls.js": "examples/js/controls/OrbitControls.js",
}


def three_scripts(*, standalone=False, controls=True):
    names = tuple(THREE_ASSETS) if controls else ("three.min.js", "GLTFLoader.js")
    bundled = all((VENDOR / name).is_file() for name in names)
    if bundled and standalone:
        return "\n".join("<script>" + (VENDOR / name).read_text(encoding="utf-8").replace("</script", "<\\/script")
                         + "</script>" for name in names)
    return "\n".join(f'<script src="{("/vendor/" + name) if bundled else THREE_CDN + THREE_ASSETS[name]}"></script>'
                     for name in names)
