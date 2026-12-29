import { Fragment } from "react";
import { VARIABLE_FAMILIES, WEIGHT_PRESETS } from "../../domain/huanucoRanking.js";

function toneOf(raw, median) {
  if (raw == null || !Number.isFinite(raw)) return "muted";
  if (raw >= Math.max(0.6, (median ?? 0.5) + 0.08)) return "strong";
  if (raw <= Math.min(0.35, (median ?? 0.5) - 0.08)) return "low";
  return "mid";
}

// Inline full 15-variable breakdown with live per-variable weight sliders, corpus-median ticks on every bar,
// and sensitivity presets — rendered directly on the page below the 3D stage.
export default function VariablesBreakdown({
  selected,
  varsMeta,
  weights,
  medians = {},
  preset,
  onPreset,
  onWeightChange,
  onReset,
}) {
  const byKey = Object.fromEntries(varsMeta.map((v) => [v.key, v]));

  return (
    <section className="hc-section" aria-labelledby="all-vars-title">
      <header className="hc-section-head">
        <div>
          <h2 id="all-vars-title">All 15 explainable criteria &amp; live weights</h2>
          <p>
            Adjust any weight or preset to recompute the ranking in real time. Each bar marks the corpus median with a
            vertical tick; <strong>{selected.n_missing}</strong> of {varsMeta.length} variables are missing (∅ ≠ 0).
          </p>
        </div>
        {preset !== "default" && (
          <button type="button" className="btn" onClick={onReset}>
            Reset default weights
          </button>
        )}
      </header>

      <div className="hc-controls-strip">
        <div className="hc-control-group" role="group" aria-label="Weight presets">
          <span className="hr-micro-label">Weight preset</span>
          <div className="seg hr-preset-seg">
            {WEIGHT_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                className="btn"
                aria-pressed={preset === p.id}
                onClick={() => onPreset(p.id)}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="hr-data-table-wrap">
        <table className="hr-var-table">
          <thead>
            <tr>
              <th>Criterion</th>
              <th>Similarity vs. corpus median</th>
              <th>Weight</th>
              <th className="num">Contribution</th>
            </tr>
          </thead>
          <tbody>
            {VARIABLE_FAMILIES.map((family) => {
              const items = family.keys.map((k) => byKey[k]).filter(Boolean);
              if (!items.length) return null;
              return (
                <Fragment key={family.id}>
                  <tr className="hr-family-row">
                    <th colSpan={4} scope="colgroup">
                      {family.label} <small>— {family.subtitle}</small>
                    </th>
                  </tr>
                  {items.map((v) => {
                    const raw = selected.s?.[v.key];
                    const missing = raw == null || !Number.isFinite(raw);
                    const med = medians[v.key];
                    const w = weights[v.key] ?? 0;
                    const c = selected.contrib?.[v.key] ?? 0;
                    const tone = toneOf(raw, med);
                    return (
                      <tr key={v.key} className={w === 0 ? "is-muted" : ""}>
                        <td className="hr-var-name-cell">
                          <strong>{v.label}</strong>
                          <span className="hr-var-sub">
                            <code>{v.key}</code>
                            {v.nota ? ` · ${v.nota}` : ""}
                          </span>
                        </td>
                        <td className="hr-bar-td">
                          <span className="hr-bar-cell">
                            <span
                              className={`hr-bar is-${tone}`}
                              title={
                                med != null
                                  ? `Score ${missing ? "∅" : raw.toFixed(2)} · corpus median ${med.toFixed(2)}`
                                  : undefined
                              }
                            >
                              <i style={{ width: `${missing ? 0 : Math.min(100, raw * 100)}%` }} />
                              {typeof med === "number" && Number.isFinite(med) && (
                                <b className="hr-med-tick" style={{ left: `${Math.min(100, med * 100)}%` }} />
                              )}
                            </span>
                            <span className="mono">{missing ? "∅" : raw.toFixed(2)}</span>
                          </span>
                        </td>
                        <td className="hr-weight-td">
                          <label className="hr-inline-slider">
                            <input
                              type="range"
                              min="0"
                              max="1"
                              step="0.05"
                              aria-label={`Weight for ${v.label}`}
                              value={w}
                              onChange={(e) => onWeightChange(v.key, Number(e.target.value))}
                            />
                            <span className="mono">{w.toFixed(2)}</span>
                          </label>
                        </td>
                        <td className="num mono">{w === 0 || missing ? "—" : `+${c.toFixed(3)}`}</td>
                      </tr>
                    );
                  })}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
