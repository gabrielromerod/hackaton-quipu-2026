import { parseHref, recordHref } from "../../domain/routes.js";
import { METRICS, pct, pickPack, scoreOf } from "../../domain/similarity.js";

const valuesText = (values) => (values || []).map((v) => (v == null ? "∅" : v)).join(", ");

function NeighborCard({ h, metric, onCompare }) {
  const [label, tone] = scoreOf(metric, h);
  const target = parseHref(h.href);
  return (
    <article className={`sim-card${tone === "strong" ? " is-strong" : ""}`}>
      <div className="sim-card-head">
        <div className="sim-card-title">
          <strong>
            {h.okr_id || h.quipu_id} · G{h.group_number}
          </strong>
          <span>
            {h.provenance || "Provenance not recorded"} · [{valuesText(h.values)}]
          </span>
        </div>
        <span className={`sim-score ${tone}`}>{label}</span>
      </div>
      <div className="sim-chips">
        <span className="chip m">
          {h.size}p · {h.total != null ? h.total.toLocaleString("en") : "∅"}
        </span>
        {h.shape_distance != null && <span className="chip m">L2 {h.shape_distance}</span>}
        {h.knot_distance != null && <span className="chip m">Knots {pct(h.knot_distance)}%</span>}
        {h.branch_distance != null && <span className="chip i">Branch {pct(h.branch_distance)}%</span>}
        {h.total_ratio != null && <span className="chip i">{h.total_ratio}×</span>}
        <button type="button" className="sim-compare" onClick={onCompare}>
          Compare side by side
        </button>
        {target && (
          <a className="sim-open" href={recordHref(target)}>
            Open 3D →
          </a>
        )}
      </div>
    </article>
  );
}

function Notices({ note, metric, neighbors }) {
  const best = neighbors.length ? pct(neighbors[0].distance ?? 0) : 0;
  return (
    <>
      {note && <p className="foot">{note}</p>}
      {metric === "combined" && neighbors.length > 0 && best < 75 && (
        <div className="sim-notice">
          <strong>No strong match in corpus (closest is {best}%).</strong> This group is unusual in scale, knot tiers,
          or cord count; closest available records are shown below.
        </div>
      )}
    </>
  );
}

// The groups of other quipus most like the selected group, under one metric. The ranking comes from the analysis.
export default function SimilarPanel({ data, group, metric, setMetric, onCompare }) {
  const groups = data.groups || [];
  if (!groups.length) return null;
  const selected = groups.find((g) => g.number === group);
  const shown = pickPack(selected, metric);
  const neighbors = shown.pack?.neighbors || [];
  const count = neighbors.length ? `${shown.pack.searched_objects || "?"} quipus` : "0 matches";
  return (
    <section className="panel similar-panel" aria-labelledby="similar-title">
      <div className="row between">
        <span className="eyebrow">Similar quipus</span>
        <span className="foot">{selected ? count : `${groups.length} groups`}</span>
      </div>
      <h2 id="similar-title">{selected ? `Groups similar to G${selected.number}` : "Select a catalog group"}</h2>
      <div className="sim-tabs" role="group" aria-label="Similarity view">
        {METRICS.map(([id, label]) => (
          <button key={id} type="button" aria-pressed={metric === id} onClick={() => setMetric(id)}>
            {label}
          </button>
        ))}
      </div>
      <div className="sim-list">
        {!selected && <p className="foot">Select a group above the model to see matching groups in other quipus.</p>}
        {selected && !neighbors.length && (
          <p className="foot">
            {data.has_similarity
              ? "No matches available for this group and metric."
              : "Similarity results are unavailable for this record."}
          </p>
        )}
        <Notices note={shown.note} metric={shown.metric} neighbors={neighbors} />
        {neighbors.map((h, i) => (
          <NeighborCard key={h.group_uid} h={h} metric={shown.metric} onCompare={() => onCompare(neighbors, i)} />
        ))}
      </div>
    </section>
  );
}
