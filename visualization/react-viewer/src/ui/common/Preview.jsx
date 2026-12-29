import { useEffect, useRef, useState } from "react";
import { resolveAssetUrl } from "../../adapters/http/apiBase.js";
import { groupsFromCords } from "../../domain/selection.js";
import { useServices } from "../services.jsx";

// A 3D preview: one model, framed to fit its box, no opening shot and no wall (the page background shows).
// Supports either catalog `group` highlighting (used by G1–G7 and side-by-side group comparison) OR custom
// `resolveHighlight(world)` (used by the interactive Level 1 criterion comparison to light up exact cords, switch
// color modes, draw a labeled box on the inset, and optionally zoom the main frame to the matched stretch).
export default function Preview({
  url,
  label,
  dark,
  group = null,
  shade = false,
  fade = group !== null && !shade,
  groupLabel = null,
  resolveHighlight = null,
  fitFocus = false,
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
    setWorld(null);
    scene
      .load(resolveAssetUrl(url), [], { still: true, bare: true })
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

  // Catalog-group highlighting (G1–G7 & side-by-side group comparisons).
  useEffect(() => {
    if (!world || !scene || resolveHighlight) return;
    const ids = new Set(
      group === null ? [] : world.nodes.filter((n) => n.userData.group_id === group).map((n) => n.userData.cord_id),
    );
    scene.setMode("recorded");
    scene.setDim(fade);
    scene.highlight(ids.size ? world.primary : null, ids);
  }, [scene, world, group, fade, resolveHighlight]);

  useEffect(() => {
    if (!world || !shade || resolveHighlight) return;
    const groups = groupsFromCords(world.nodes).map((g) =>
      g.number === group && groupLabel ? { ...g, label: groupLabel } : g,
    );
    scene.defineGroups(groups);
  }, [scene, world, shade, group, groupLabel, resolveHighlight]);
  useEffect(() => {
    if (resolveHighlight) return;
    scene?.setSelectedGroup(shade ? group : null);
  }, [scene, world, group, shade, resolveHighlight]);

  // Interactive criterion highlighting (Level 1 Huánuco comparison).
  useEffect(() => {
    if (!world || !scene || !resolveHighlight) return;
    const spec = resolveHighlight(world);
    const ids = new Set(spec?.highlightIds || []);
    const boxIds = spec?.boxIds || [];
    scene.setMode(spec?.colorMode || "recorded");
    scene.setDim(!shade && ids.size > 0);
    scene.highlight(!shade && ids.size ? world.primary : null, !shade ? ids : new Set());

    if (shade && boxIds.length > 0) {
      scene.defineGroups([{ number: 1, member_ids: boxIds, label: spec?.boxLabel || "Match" }]);
      scene.setSelectedGroup(1);
    } else if (shade) {
      scene.defineGroups([]);
      scene.setSelectedGroup(null);
    }

    if (!shade) {
      if (fitFocus && spec?.fitFocus && boxIds.length > 0) scene.fitCords(boxIds);
      else scene.fit();
    }
  }, [scene, world, shade, fitFocus, resolveHighlight]);

  return (
    <div className={`hv-model${className ? ` ${className}` : ""}`} style={{ "--aspect": world?.aspect ?? 1 }}>
      <canvas ref={canvas} role="img" aria-label={label} />
      {status && <p className="hv-status">{status}</p>}
    </div>
  );
}
