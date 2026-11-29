import { useEffect } from "react";

// Push the page's view settings into the scene. A new world re-applies them, because a loaded model starts with defaults.
export function useSceneSettings(scene, world, { mode, dim, labels, speed, dark }) {
  useEffect(() => scene?.setMode(mode), [scene, world, mode]);
  useEffect(() => scene?.setDim(dim), [scene, dim]);
  useEffect(() => scene?.setLabels(labels), [scene, world, labels]);
  useEffect(() => scene?.setSpeed(speed), [scene, world, speed]);
  useEffect(() => scene?.setTheme(dark), [scene, world, dark]);
}

// The data drawer covers the right edge, the toolbar the top and the transport the bottom: tell the scene how much of the
// screen is free, measured from the page itself, so the quipu is framed in what is left.
export function useStageInsets(scene, drawerOpen, groupCount) {
  useEffect(() => {
    if (!scene) return undefined;
    const measure = () => {
      const drawerWidth = drawerOpen && innerWidth > 800 ? Math.min(430, innerWidth * 0.4) : 0;
      const top = document.querySelector(".hud-head")?.getBoundingClientRect().bottom ?? 190;
      const transport = document.querySelector(".hud-transport")?.getBoundingClientRect().top ?? innerHeight - 130;
      scene.setInset(drawerWidth, top + 8, innerHeight - transport + 24);
    };
    measure();
    addEventListener("resize", measure);
    return () => removeEventListener("resize", measure);
  }, [scene, drawerOpen, groupCount]);
}
