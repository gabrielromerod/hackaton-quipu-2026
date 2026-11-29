// Walking the cord tree. A "node" is anything with `userData` holding the cord record; `steps` is [{ id, node }] in reading
// order with the primary cord first. Nothing here knows about three.js.
const parentId = (node) => node.userData.parent_cord_id;

export const childrenOf = (node, steps) =>
  steps.filter((s) => parentId(s.node) === node.userData.cord_id).map((s) => s.node);

// The cord, its ancestors and every descendant: what keeps full opacity while everything else fades.
export function relatedIds(node, { steps, byId, primary }) {
  const ids = new Set();
  if (!node || node === primary) return ids;
  for (let n = node; n; n = byId.get(parentId(n))) ids.add(n.userData.cord_id);
  const addDescendants = (cord) =>
    childrenOf(cord, steps).forEach((child) => {
      ids.add(child.userData.cord_id);
      addDescendants(child);
    });
  addDescendants(node);
  return ids;
}

// The next or previous cord in reading order, never the primary cord and never past either end.
export function stepFrom(steps, node, delta) {
  const at = steps.findIndex((s) => s.node === node);
  const to = at < 0 ? 1 : at + delta;
  return steps[Math.min(steps.length - 1, Math.max(1, to))]?.node ?? null;
}

// Catalog groups read from the cords themselves (each cord record names its group), for models that come without a group list.
export function groupsFromCords(cords) {
  const byNumber = new Map();
  for (const { userData } of cords) {
    if (typeof userData.group_id !== "number") continue;
    byNumber.set(userData.group_id, [...(byNumber.get(userData.group_id) ?? []), userData.cord_id]);
  }
  return [...byNumber].sort(([a], [b]) => a - b).map(([number, member_ids]) => ({ number, member_ids }));
}

export const catalogGroupOf = (node, groupOf, primary) =>
  node && node !== primary ? (groupOf.get(node.userData.cord_id)?.number ?? null) : null;
