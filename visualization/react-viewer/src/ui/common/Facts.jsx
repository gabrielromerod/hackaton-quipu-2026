import { SRC } from "../../domain/cords.js";

// A provenance chip: how a number came to be (measured, imputed, interpolated...). Filled for measured, outlined otherwise.
export function Chip({ source }) {
  const [text, kind] = SRC[source] || [source, "i"];
  return <span className={`chip ${kind}`}>{text}</span>;
}

// A definition list from [label, content] pairs; a pair whose content is `false` or null is left out.
export function Facts({ rows }) {
  return (
    <dl>
      {rows
        .filter(([, content]) => content !== false && content !== null && content !== undefined)
        .map(([label, content]) => (
          <div key={label} className="fact">
            <dt>{label}</dt>
            <dd>{content}</dd>
          </div>
        ))}
    </dl>
  );
}

// A panel with a small heading above its title, the shape of every record card.
export function Card({ eyebrow, title, children, className = "panel inspector" }) {
  return (
    <aside className={className} aria-labelledby="panel-title">
      <span className="eyebrow">{eyebrow}</span>
      <h2 id="panel-title">{title}</h2>
      {children}
    </aside>
  );
}

export const mono = (text) => <span style={{ fontFamily: "var(--f-mono)" }}>{text}</span>;
