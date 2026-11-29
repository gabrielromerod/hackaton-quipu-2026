import { useEffect, useRef, useState } from "react";
import { createEngine } from "./engine.js";

// A small 3D preview: one model, framed to fit its box, no opening shot and no wall (the page background shows).
// `group` (a catalog group number) dims every cord outside that group, so the part being compared stands out.
export default function Preview({ url, label, dark, group = null }) {
  const canvas = useRef(null);
  const engine = useRef(null);
  const [status, setStatus] = useState("Loading…");
  const [world, setWorld] = useState(null);
  useEffect(() => {
    const e = createEngine(canvas.current, {});
    e.setInset(0, 14, 14);
    e.setAccent("#ffffff");
    e.setTheme(dark);
    engine.current = e;
    return () => e.dispose();
  }, []);
  useEffect(() => engine.current?.setTheme(dark), [dark]);
  useEffect(() => {
    if (!url) return;
    let current = true;
    setStatus("Loading…");
    engine.current
      .load(url.startsWith("/") ? url : `/${url}`, [], { still: true, bare: true })
      .then((w) => {
        if (!current) return;
        setWorld(w);
        setStatus(null);
      })
      .catch((e) => current && e.message !== "disposed" && setStatus(`The model could not be read: ${e.message}`));
    return () => {
      current = false;
    };
  }, [url]);
  useEffect(() => {
    if (!world || !engine.current) return;
    if (group === null) {
      engine.current.highlight(null, new Set());
      return;
    }
    const ids = new Set(world.nodes.filter((n) => n.userData.group_id === group).map((n) => n.userData.cord_id));
    engine.current.setDim(true);
    engine.current.highlight(ids.size ? world.primary : null, ids);
  }, [world, group]);
  return (
    <div className="hv-model">
      <canvas ref={canvas} role="img" aria-label={label} />
      {status && <p className="hv-status">{status}</p>}
    </div>
  );
}
