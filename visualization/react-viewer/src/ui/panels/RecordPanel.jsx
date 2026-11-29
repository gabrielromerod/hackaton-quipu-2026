import { CordRecord, EmptyRecord, GroupRecord, KnotRecord, PrimaryRecord } from "./records.jsx";

// Which record card to show for the current selection: a knot, a cord, the primary cord, a catalog group, or nothing yet.
export default function RecordPanel({ world, selection, groups, onSelect }) {
  const { node, knot, group } = selection;
  if (!world || (!node && group === null)) return <EmptyRecord />;
  if (!node) return <GroupRecord group={groups.find((g) => g.number === group)} world={world} />;
  if (node === world.primary) return <PrimaryRecord cord={node.userData} groups={groups} />;
  if (knot !== null && node.userData.knots?.[knot]) return <KnotRecord node={node} knot={knot} onSelect={onSelect} />;
  return <CordRecord node={node} world={world} onSelect={onSelect} />;
}
