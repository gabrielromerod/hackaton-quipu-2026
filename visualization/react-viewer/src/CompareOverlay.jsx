import { useEffect } from "react";
import Preview from "./Preview.jsx";
import { parseHref } from "./lib.js";
import Icon from "./Icon.jsx";

const pct = (d) => (d == null ? null : Math.max(0, Math.round((1 - d) * 100)));

// Side by side: the selected group of this quipu against one similar group of another quipu, both as 3D models,
// with their values in the same order so equal numbers can be seen at a glance. Scores come from the analysis; nothing
// is recomputed here.
export default function CompareOverlay({ quipuKey, group, values, neighbors, index, setIndex, dark, onClose }) {
  const hit = neighbors[index];
  const here = `${quipuKey}_G${group.source_group_id}.glb?view=mesh-v3`;
  const target = parseHref(hit?.href);
  const rows = Math.max(values.length, hit?.values?.length ?? 0);
  const label = (v) => (v == null ? "∅" : v.toLocaleString("en"));

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") setIndex((index + 1) % neighbors.length);
      if (e.key === "ArrowLeft") setIndex((index - 1 + neighbors.length) % neighbors.length);
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [index, neighbors.length, onClose, setIndex]);

  if (!hit) return null;
  const chips = [
    pct(hit.distance) != null && `Overall ${pct(hit.distance)}%`,
    hit.shape_distance != null && `Shape L2 ${hit.shape_distance}`,
    hit.knot_distance != null && `Knots ${pct(hit.knot_distance)}%`,
    hit.branch_distance != null && `Branches ${pct(hit.branch_distance)}%`,
    hit.total_ratio != null && `Total ratio ${hit.total_ratio}×`,
  ].filter(Boolean);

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
            onClick={() => setIndex((index - 1 + neighbors.length) % neighbors.length)}
            disabled={neighbors.length < 2}
          >
            ‹
          </button>
          <span>
            {index + 1} / {neighbors.length}
          </span>
          <button
            type="button"
            aria-label="Next match"
            onClick={() => setIndex((index + 1) % neighbors.length)}
            disabled={neighbors.length < 2}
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
          <Preview url={here} label={`Group G${group.number} of this quipu`} dark={dark} />
        </article>
        <article className="hv-card">
          <header>
            <h3>
              <i className="key b" aria-hidden="true" />
              {hit.okr_id || hit.quipu_id} · G{hit.group_number}
            </h3>
            <span>{hit.provenance || "Provenance not recorded"}</span>
          </header>
          <Preview url={hit.preview} label={`Matching group ${hit.okr_id} G${hit.group_number}`} dark={dark} />
        </article>
      </div>

      <p className="cmp-chips">
        {chips.map((c) => (
          <span className="chip m" key={c}>
            {c}
          </span>
        ))}
        {target && (
          <a className="sim-open btn solid" href={`#/${target.key}/group-${target.group}`} onClick={onClose}>
            Open {hit.okr_id} in 3D →
          </a>
        )}
      </p>

      <div className="cmp-values" role="table" aria-label="Values in reading order">
        <div role="row" className="cmp-head">
          <span>#</span>
          <span>
            <i className="key a" aria-hidden="true" />
            This quipu · G{group.number}
          </span>
          <span>
            <i className="key b" aria-hidden="true" />
            {hit.okr_id} · G{hit.group_number}
          </span>
        </div>
        {Array.from({ length: rows }, (_, i) => {
          const a = values[i];
          const b = hit.values?.[i];
          const same = a != null && a === b;
          return (
            <div role="row" key={i} className={same ? "same" : ""}>
              <span>{i + 1}</span>
              <span>{i < values.length ? label(a) : ""}</span>
              <span>{i < (hit.values?.length ?? 0) ? label(b) : ""}</span>
            </div>
          );
        })}
      </div>
      <p className="foot cmp-note">
        A missing value (∅) is not zero. Rows in bold have the same value on both sides. A similar structure is not a
        translation or proof of a shared meaning.
      </p>
    </div>
  );
}
