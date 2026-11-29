import { useEffect, useRef, useState } from "react";
import { useServices } from "../services.jsx";

// A small 3D preview: one model, framed to fit its box, no opening shot and no wall (the page background shows).
// `group` (a catalog group number) dims every cord outside that group, so the part being compared stands out.
export default function Preview({ url, label, dark, group = null }) {
  const { createScene } = useServices();
  const canvas = useRef(null);
  const [scene, setScene] = useState(null);
  const [world, setWorld] = useState(null);
  const [status, setStatus] = useState("Loading…");

  useEffect(() => {
    const created = createScene(canvas.current, {});
    created.setInset(0, 14, 14);
    setScene(created);
    return () => created.dispose();
  }, [createScene]);

  useEffect(() => scene?.setTheme(dark), [scene, dark]);

  useEffect(() => {
    if (!scene || !url) return undefined;
    let current = true;
    setStatus("Loading…");
    scene
      .load(url.startsWith("/") ? url : `/${url}`, [], { still: true, bare: true })
      .then((loaded) => {
        if (!current) return;
        setWorld(loaded);
        setStatus(null);
      })
      .catch((e) => current && e.message !== "disposed" && setStatus(`The model could not be read: ${e.message}`));
    return () => {
      current = false;
    };
  }, [scene, url]);

  useEffect(() => {
    if (!world || !scene) return;
    const ids = new Set(
      group === null ? [] : world.nodes.filter((n) => n.userData.group_id === group).map((n) => n.userData.cord_id),
    );
    scene.setDim(group !== null);
    scene.highlight(ids.size ? world.primary : null, ids);
  }, [scene, world, group]);

  return (
    <div className="hv-model">
      <canvas ref={canvas} role="img" aria-label={label} />
      {status && <p className="hv-status">{status}</p>}
    </div>
  );
}
