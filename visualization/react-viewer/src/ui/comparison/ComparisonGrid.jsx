import { recordHref } from "../../domain/routes.js";
import EqualityTable from "./EqualityTable.jsx";
import ModelCard from "./ModelCard.jsx";

// The comparison of two groups, used by the Huánuco page and the side-by-side view alike: the two khipus large, side by
// side, and the equalities between them in a column at the right. Each side is
// { swatch, title, detail, name, values, model, whole, open?: { target, label, onOpen } }.
export default function ComparisonGrid({ a, b, score, chips, dark }) {
  return (
    <div className="hv-eq-grid">
      <ModelCard side={a} dark={dark} />
      <ModelCard side={b ?? { swatch: "b", title: "No similar group", detail: "" }} dark={dark}>
        {b?.open && (
          <a className="sim-open" href={recordHref(b.open.target)} onClick={b.open.onOpen}>
            {b.open.label}
          </a>
        )}
      </ModelCard>
      <EqualityTable
        a={{ name: a.name, values: a.values }}
        b={b && { name: b.name, values: b.values }}
        score={score}
        chips={chips}
      />
    </div>
  );
}
