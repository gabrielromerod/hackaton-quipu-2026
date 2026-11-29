import { kindOf, valueText } from "../../domain/cords.js";

// Every cord in reading order; the selected one is inverted. Sub-cords are indented.
export default function CordsPanel({ world, selected, onSelect }) {
  return (
    <section className="panel structure" aria-labelledby="structure-title">
      <h2 id="structure-title" className="eyebrow">
        Cords in reading order
      </h2>
      <ol className="cord-list">
        {world?.steps.map(({ id, node }) => {
          const cord = node.userData;
          const primary = node === world.primary;
          const root = primary || !world.byId.has(cord.parent_cord_id);
          return (
            <li key={id} className={root ? "" : "sub-cord"}>
              <button
                type="button"
                aria-current={selected === node ? "true" : undefined}
                onClick={() => onSelect(node)}
              >
                <span>{primary ? "—" : cord.label}</span>
                <span className="kind">{primary ? "Primary cord" : kindOf(cord, world.byId)}</span>
                <span>{primary ? "" : valueText(cord)}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
