import { shares } from "../../domain/similarity.js";

const CLOSE_POINTS = 1.5; // rows closer than this many percentage points are called equal

// One row: both values, each as a share of its own group's total (the quantity the analysis ranks by), drawn as aligned
// bars (the longest share fills its bar), and the difference in percentage points.
function Row({ index, a, b, shareA, shareB, longest }) {
  const delta = (shareA - shareB) * 100;
  const close = Math.abs(delta) < CLOSE_POINTS;
  return (
    <div role="row" className={close ? "eq close" : "eq"}>
      <span className="n">{index + 1}</span>
      <span className="v">{a.toLocaleString("en")}</span>
      <span className="sh a">
        <i style={{ width: `${(shareA / longest) * 100}%` }} />
      </span>
      <span className="sh b">
        <i style={{ width: `${(shareB / longest) * 100}%` }} />
      </span>
      <span className="v">{b == null ? "∅" : b.toLocaleString("en")}</span>
      <span className="d">{`${delta > 0 ? "+" : ""}${delta.toFixed(1)}`}</span>
    </div>
  );
}

// The values of a reference group against a catalog group, side by side. Black is the first group, grey the second.
export default function EqualityTable({ groupName, values, match }) {
  const shareA = shares(values);
  const shareB = match ? shares(match.values) : [];
  const longest = Math.max(0.0001, ...shareA, ...shareB);
  const equal = values.filter((_, i) => Math.abs(shareA[i] - (shareB[i] ?? 0)) * 100 < CLOSE_POINTS).length;
  return (
    <div className="hv-table" role="table" aria-label="Values compared in reading order">
      <div className="hv-score">
        <b>{match ? match.distance.toFixed(3) : "—"}</b>
        <span>distance · lower is closer</span>
        <small>
          {equal} of {values.length} {values.length === 1 ? "value" : "values"} within {CLOSE_POINTS} points
        </small>
      </div>
      <div className="eq-keys" aria-hidden="true">
        <span className="k a">
          <i className="key a" /> Huánuco · {groupName}
        </span>
        <span className="k b">
          {match ? match.name : ""} <i className="key b" />
        </span>
      </div>
      <div role="row" className="eq head">
        <span className="n">#</span>
        <span className="v">value</span>
        <span className="sh a" title="share of the Huánuco group total">
          ◂ share
        </span>
        <span className="sh b" title="share of the catalog group total">
          share ▸
        </span>
        <span className="v">value</span>
        <span className="d">Δ pts</span>
      </div>
      <div className="eq-body">
        {values.map((a, i) => (
          <Row
            key={i}
            index={i}
            a={a}
            b={match?.values[i]}
            shareA={shareA[i]}
            shareB={shareB[i] ?? 0}
            longest={longest}
          />
        ))}
      </div>
      <p className="foot">
        Each value is read as a share of its own group's total, so groups of different scale can be compared. Bold rows
        differ by under {CLOSE_POINTS} points.
      </p>
    </div>
  );
}
