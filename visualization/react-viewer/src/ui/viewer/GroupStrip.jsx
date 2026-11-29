import { groupColor } from "../../domain/palette.js";

// The catalog groups of the open quipu as pills (a strip that scrolls when there are many). Choosing one selects it.
export default function GroupStrip({ groups, selected, onAll, onGroup }) {
  if (!groups.length) return null;
  return (
    <div className={`hud-groups${groups.length > 8 ? " many" : ""}`} role="toolbar" aria-label="Catalog groups">
      <span className="hud-label">Groups</span>
      <button type="button" className="group-pill" aria-pressed={selected === null} onClick={onAll}>
        All <small>{groups.length}</small>
      </button>
      {groups.map((g) => (
        <button
          key={g.number}
          type="button"
          className="group-pill"
          aria-pressed={selected === g.number}
          style={{ "--group-color": groupColor(g.number) }}
          title={`Catalog group ${g.source_group_id} · ${g.size} pendants · ${g.subs} subsidiaries`}
          onClick={() => onGroup(g.number)}
        >
          <i aria-hidden="true" />G{g.number} <small>{g.size}</small>
        </button>
      ))}
    </div>
  );
}
