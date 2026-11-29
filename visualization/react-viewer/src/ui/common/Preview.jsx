import { useEffect, useRef, useState } from "react";
import { groupsFromCords } from "../../domain/selection.js";
import { useServices } from "../services.jsx";

// A small 3D preview: one model, framed to fit its box, no opening shot and no wall (the page background shows).
// `group` (a catalog group number) dims every cord outside that group, so the part being compared stands out.
// `shade` also draws a shaded box over that group, named `groupLabel`; `className` sizes the frame.
// `fade` dims every cord outside `group` (by default only when no box is drawn).
export default function Preview({
  url,
  label,
  dark,
  group = null,
  shade = false,
  fade = group !== null && !shade,
  groupLabel = null,
  className = "",
}) {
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
    scene.setDim(fade);
    scene.highlight(ids.size ? world.primary : null, ids);
  }, [scene, world, group, fade]);

  // The shaded box marks where the group sits: boxes are drawn once per model, then one is chosen.
  useEffect(() => {
    if (!world || !shade) return;
    const groups = groupsFromCords(world.nodes).map((g) =>
      g.number === group && groupLabel ? { ...g, label: groupLabel } : g,
    );
    scene.defineGroups(groups);
  }, [scene, world, shade, group, groupLabel]);
  useEffect(() => scene?.setSelectedGroup(shade ? group : null), [scene, world, group, shade]);

  return (
    <div className={`hv-model${className ? ` ${className}` : ""}`} style={{ "--aspect": world?.aspect ?? 1 }}>
      <canvas ref={canvas} role="img" aria-label={label} />
      {status && <p className="hv-status">{status}</p>}
    </div>
  );
}
