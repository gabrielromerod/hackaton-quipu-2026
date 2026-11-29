import { useCallback, useEffect, useMemo, useState } from "react";
import { catalogGroupOf, relatedIds } from "../../domain/selection.js";

const NONE = { node: null, knot: null, group: null };

// What is selected (a cord, a knot of it, or a catalog group) and what the scene does about it: highlight, fly the camera
// there, and show the right drawer tab. Selecting nothing clears; `fly` says whether the camera should go back to the whole.
export function useSelection(scene, world, groups, drawer) {
  const [current, setSelection] = useState(null);
  const selection = world && current?.world === world ? current.selection : NONE;
  const groupOf = useMemo(() => new Map(groups.flatMap((g) => g.member_ids.map((id) => [id, g]))), [groups]);

  useEffect(() => setSelection((previous) => (previous?.world === world ? previous : null)), [world]);

  const selectNode = useCallback(
    (node, knot = null, fly = true) => {
      if (!world) return;
      setSelection({ world, selection: { node, knot, group: catalogGroupOf(node, groupOf, world.primary) } });
      scene.highlight(node, relatedIds(node, world));
      if (!node) return fly && scene.fit();
      drawer.show("record");
      if (node !== world.primary && knot === null) scene.focusNode(node);
    },
    [scene, world, groupOf, drawer],
  );

  const selectGroup = useCallback(
    (number) => {
      const group = groups.find((g) => g.number === number);
      if (!world || !group) return;
      setSelection({ world, selection: { node: null, knot: null, group: number } });
      scene.highlight(world.primary, new Set(group.member_ids));
      drawer.show("similar");
      scene.fitCords(group.member_ids);
    },
    [scene, world, groups, drawer],
  );

  // The scene mirrors the selection: the group box, and the ring around a selected knot.
  useEffect(() => scene?.setSelectedGroup(selection.group), [scene, selection.group]);
  useEffect(() => scene?.markKnot(selection.node, selection.knot), [scene, selection.node, selection.knot]);

  return { selection, selectNode, selectGroup };
}
