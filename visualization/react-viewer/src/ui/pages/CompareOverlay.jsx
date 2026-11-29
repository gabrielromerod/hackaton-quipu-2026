import { useEffect } from "react";
import { parseHref, recordHref } from "../../domain/routes.js";
import { pct } from "../../domain/similarity.js";
import Icon from "../common/Icon.jsx";
import Preview from "../common/Preview.jsx";

const fmt = (v) => (v == null ? "∅" : v.toLocaleString("en"));

// The scores the analysis gave this pair, as chips.
function scoreChips(h) {
  return [
    pct(h.distance) != null && `Overall ${pct(h.distance)}%`,
    h.shape_distance != null && `Shape L2 ${h.shape_distance}`,
    h.knot_distance != null && `Knots ${pct(h.knot_distance)}%`,
    h.branch_distance != null && `Branches ${pct(h.branch_distance)}%`,
    h.total_ratio != null && `Total ratio ${h.total_ratio}×`,
  ].filter(Boolean);
}

function ValuesTable({ here, there, hereName, thereName }) {
  const rows = Math.max(here.length, there.length);
  return (
    <div className="cmp-values" role="table" aria-label="Values in reading order">
      <div role="row" className="cmp-head">
        <span>#</span>
        <span>
          <i className="key a" aria-hidden="true" />
          {hereName}
        </span>
        <span>
          <i className="key b" aria-hidden="true" />
          {thereName}
        </span>
      </div>
      {Array.from({ length: rows }, (_, i) => (
        <div role="row" key={i} className={here[i] != null && here[i] === there[i] ? "same" : ""}>
          <span>{i + 1}</span>
          <span>{i < here.length ? fmt(here[i]) : ""}</span>
          <span>{i < there.length ? fmt(there[i]) : ""}</span>
        </div>
      ))}
    </div>
  );
}

// Side by side: the selected group of this quipu against one similar group of another quipu, both as 3D models, with their
// values in the same order so equal numbers can be seen at a glance. Scores come from the analysis; nothing is recomputed.
export default function CompareOverlay({ quipuKey, group, values, neighbors, index, setIndex, dark, onClose }) {
  const hit = neighbors[index];
  const count = neighbors.length;
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") setIndex((index + 1) % count);
      if (e.key === "ArrowLeft") setIndex((index - 1 + count) % count);
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [index, count, onClose, setIndex]);
  if (!hit) return null;

  const target = parseHref(hit.href);
  const hereName = `This quipu · G${group.number}`;
  const thereName = `${hit.okr_id} · G${hit.group_number}`;
  return (
    <div className="cmp" role="dialog" aria-label="Compare groups side by side">
      <header className="cmp-top">
        <button type="button" onClick={onClose}>
          <Icon name="back" />
          Back to the quipu
        </button>
        <h2>Compare</h2>
        <div className="cmp-nav">
          <button
            type="button"
            aria-label="Previous match"
            onClick={() => setIndex((index - 1 + count) % count)}
            disabled={count < 2}
          >
            ‹
          </button>
          <span>
            {index + 1} / {count}
          </span>
          <button
            type="button"
            aria-label="Next match"
            onClick={() => setIndex((index + 1) % count)}
            disabled={count < 2}
          >
            ›
          </button>
        </div>
      </header>

      <div className="cmp-panes">
        <article className="hv-card">
          <header>
            <h3>
              <i className="key a" aria-hidden="true" />
              {quipuKey.replace("_", " / ")} · G{group.number}
            </h3>
            <span>{group.size} pendants</span>
          </header>
          <Preview
            url={`${quipuKey}_G${group.source_group_id}.glb?view=mesh-v3`}
            label={`Group G${group.number} of this quipu`}
            dark={dark}
          />
        </article>
        <article className="hv-card">
          <header>
            <h3>
              <i className="key b" aria-hidden="true" />
              {thereName}
            </h3>
            <span>{hit.provenance || "Provenance not recorded"}</span>
          </header>
          <Preview url={hit.preview} label={`Matching group ${thereName}`} dark={dark} />
        </article>
      </div>

      <p className="cmp-chips">
        {scoreChips(hit).map((chip) => (
          <span className="chip m" key={chip}>
            {chip}
          </span>
        ))}
        {target && (
          <a className="sim-open btn solid" href={recordHref(target)} onClick={onClose}>
            Open {hit.okr_id} in 3D →
          </a>
        )}
      </p>

      <ValuesTable here={values} there={hit.values ?? []} hereName={hereName} thereName={thereName} />
      <p className="foot cmp-note">
        A missing value (∅) is not zero. Rows in bold have the same value on both sides. A similar structure is not a
        translation or proof of a shared meaning.
      </p>
    </div>
  );
}
