import { CLOSE_POINTS, comparable, isClose, shares } from "../../domain/similarity.js";

// One row: both values, each as a share of its own group's total (the quantity the analysis ranks by), drawn as aligned
// bars (the longest share fills its bar), and the difference in percentage points.
function Row({ index, a, b, shareA, shareB, longest }) {
  const delta = (shareA - shareB) * 100;
  const close = isClose(a, b, delta);
  return (
    <div role="row" className={close ? "eq close" : "eq"}>
      <span className="n">{index + 1}</span>
      <span className="v">{a == null ? "∅" : a.toLocaleString("en")}</span>
      <span className="sh a">
        <i style={{ width: `${(shareA / longest) * 100}%` }} />
      </span>
      <span className="sh b">
        <i style={{ width: `${(shareB / longest) * 100}%` }} />
      </span>
      <span className="v">{b == null ? "∅" : b.toLocaleString("en")}</span>
      <span className="d">{comparable(a, b) ? `${delta > 0 ? "+" : ""}${delta.toFixed(1)}` : "—"}</span>
    </div>
  );
}

// The values of two groups side by side. Black is the first group, grey the second. A missing value (∅) counts as no share.
// `a`, `b`: { name, values }; `b` may be null. `score`: { value, caption } shown large; `chips`: extra scores from the analysis.
export default function EqualityTable({ a, b, score, chips = [] }) {
  const valuesB = b?.values ?? [];
  const shareA = shares(a.values.map((v) => v ?? 0));
  const shareB = shares(valuesB.map((v) => v ?? 0));
  const rows = Math.max(a.values.length, valuesB.length);
  const longest = Math.max(0.0001, ...shareA, ...shareB);
  const pairs = Array.from({ length: rows }, (_, i) => [
    a.values[i],
    valuesB[i],
    ((shareA[i] ?? 0) - (shareB[i] ?? 0)) * 100,
  ]);
  const known = pairs.filter(([x, y]) => comparable(x, y)).length;
  const equal = pairs.filter(([x, y, delta]) => isClose(x, y, delta)).length;
  return (
    <div className="hv-table" role="table" aria-label="Values compared in reading order">
      <div className="hv-score">
        <b>{score.value}</b>
        <span>{score.caption}</span>
        <small>
          {known === 0
            ? "no values to compare (missing, not zero)"
            : `${equal} of ${known} comparable ${known === 1 ? "value" : "values"} within ${CLOSE_POINTS} points`}
        </small>
        {chips.length > 0 && (
          <p className="hv-chips">
            {chips.map((chip) => (
              <span className="chip m" key={chip}>
                {chip}
              </span>
            ))}
          </p>
        )}
      </div>
      <div className="eq-keys" aria-hidden="true">
        <span className="k a">
          <i className="key a" /> {a.name}
        </span>
        <span className="k b">
          {b?.name ?? ""} <i className="key b" />
        </span>
      </div>
      <div role="row" className="eq head">
        <span className="n">#</span>
        <span className="v">value</span>
        <span className="sh a" title="share of the first group's total">
          ◂ share
        </span>
        <span className="sh b" title="share of the second group's total">
          share ▸
        </span>
        <span className="v">value</span>
        <span className="d">Δ pts</span>
      </div>
      <div className="eq-body">
        {Array.from({ length: rows }, (_, i) => (
          <Row
            key={i}
            index={i}
            a={a.values[i]}
            b={valuesB[i]}
            shareA={shareA[i] ?? 0}
            shareB={shareB[i] ?? 0}
            longest={longest}
          />
        ))}
      </div>
      <p className="foot">
        Each value is read as a share of its own group's total, so groups of different scale can be compared. Bold rows
        differ by under {CLOSE_POINTS} points. A missing value (∅) is not zero. A similar structure is not a translation
        or proof of a shared meaning.
      </p>
    </div>
  );
}
