import { VISUAL_CRITERIA } from "../../domain/criterionHighlight.js";
import { BLOCK_NAMES, VARIABLE_SHORT_LABELS } from "../../domain/huanucoRanking.js";

const fmt = (n, digits = 2) => (typeof n === "number" && Number.isFinite(n) ? n.toFixed(digits) : "∅");
const fmtPct = (n) => (typeof n === "number" && Number.isFinite(n) ? `${(n * 100).toFixed(1)}%` : "∅");
const dirLabel = (d) => (d === "directo" ? "direct" : d === "inverso" ? "reverse" : d || "direct");

function scoreTone(v) {
  if (typeof v !== "number" || !Number.isFinite(v)) return "muted";
  if (v >= 0.65) return "strong";
  if (v >= 0.4) return "mid";
  return "low";
}

function criterionScore(selected, id) {
  if (!selected?.s) return null;
  if (id === "color") {
    const vals = [selected.s.s_color_bound, selected.s.s_seriation, selected.s.s_cycle].filter(
      (v) => typeof v === "number" && Number.isFinite(v),
    );
    return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
  }
  const v = selected.s[id];
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function honestHeadline(selected) {
  const align = selected.evidence?.s_align;
  if (align && align.n_aligned > 0) {
    return `${align.n_within_T9} of ${align.n_aligned} aligned cords match within ±25%`;
  }
  if (!selected.gates?.C1_evaluable) {
    return "Excluded by C1 quality gate (<50% recorded values)";
  }
  const top = (selected.suman || []).slice(0, 2).map((k) => VARIABLE_SHORT_LABELS[k] || k);
  if (top.length) {
    return `No ±25% sequence run · strongest in ${top.join(" & ")}`;
  }
  return `${selected.cord_count ?? "?"} cords · ${selected.n_missing} of 15 variables missing`;
}

// Concise, data-backed explanation of what is currently lit up on both 3D quipus.
function HighlightNote({ criterion, selected, activeBlock, onSelectBlock, activePair, onSelectPair }) {
  const align = selected.evidence?.s_align;
  const blocks = selected.evidence?.s_blocks12?.blocks || [];
  const meta = VISUAL_CRITERIA.find((c) => c.id === criterion);

  if (criterion === "s_align") {
    if (!align || align.n_aligned === 0) {
      return (
        <div className="hc-note">
          <p>
            No local ±25% cord sequence aligns with Huánuco's 26 pendants for this quipu. Try{" "}
            <strong>12 service blocks</strong> or <strong>Relative color</strong> above to inspect what drives its
            score.
          </p>
        </div>
      );
    }
    const topPairs = (align.pairs || []).filter((p) => (p.match ?? 0) > 0).slice(0, 5);
    return (
      <div className="hc-note">
        <p>
          <strong>
            {align.n_within_T9} of {align.n_aligned}
          </strong>{" "}
          cords align within ±25% ({dirLabel(align.direction)} order), covering{" "}
          <strong>{fmtPct(align.coverage_model)}</strong> of Huánuco.
          {activePair && (
            <>
              {" "}
              <button type="button" className="hc-inline-reset" onClick={() => onSelectPair(null)}>
                Show full stretch
              </button>
            </>
          )}
        </p>
        {topPairs.length > 0 && (
          <ul className="hc-pair-list">
            {topPairs.map((p, i) => {
              const isAct = activePair && activePair.cand_pos === p.cand_pos && activePair.model_cord === p.model_cord;
              return (
                <li key={`${p.cand_pos}-${p.model_cord}-${i}`}>
                  <button
                    type="button"
                    className={`hc-pair-btn${isAct ? " is-active" : ""}`}
                    onClick={() => onSelectPair(isAct ? null : p)}
                  >
                    <span className="mono">
                      #{p.model_cord} ({p.model_value ?? "∅"}) ↔ #{p.cand_pos} ({p.cand_value ?? "∅"})
                    </span>
                    <small>{BLOCK_NAMES[p.block] || p.block}</small>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    );
  }

  if (criterion === "s_blocks12") {
    const current = blocks.find((b) => b.block === activeBlock);
    return (
      <div className="hc-note">
        <p>
          {current ? (
            <>
              <strong>
                {current.block} · {BLOCK_NAMES[current.block]}
              </strong>
              : cords{" "}
              <code>
                {current.cand_cords?.[0]}–{current.cand_cords?.[1]}
              </code>{" "}
              ({fmtPct(current.prop)} vs. Huánuco {fmtPct(current.prop_model)}).
            </>
          ) : (
            meta?.description
          )}
        </p>
        {blocks.length > 0 && (
          <div className="hc-block-pills" role="group" aria-label="Highlight a Huánuco block">
            <button
              type="button"
              className="btn"
              aria-pressed={activeBlock === null}
              onClick={() => onSelectBlock(null)}
            >
              All
            </button>
            {blocks.map((b) => (
              <button
                key={b.block}
                type="button"
                className="btn"
                aria-pressed={activeBlock === b.block}
                title={`${b.block}: ${BLOCK_NAMES[b.block] || ""}`}
                onClick={() => onSelectBlock(activeBlock === b.block ? null : b.block)}
              >
                {b.block}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  const sc = criterionScore(selected, criterion);
  return (
    <div className="hc-note">
      <p>
        <strong>Score {fmt(sc, 2)}</strong> — {meta?.description}
      </p>
    </div>
  );
}

// Right-hand column beside the two large 3D models:
// big score with corpus-median baseline, interactive criterion buttons that light up both quipus, and smooth scroll
// down to the full category leaders and 15-variable table (no pop-up).
export default function CriterionPanel({
  selected,
  evaluableCount,
  corpusMedian,
  weights = {},
  criterion,
  onSelectCriterion,
  activeBlock,
  onSelectBlock,
  activePair,
  onSelectPair,
  onJumpDown,
  customWeights,
}) {
  const deltaMed =
    typeof selected.S_f === "number" && typeof corpusMedian === "number" ? selected.S_f - corpusMedian : null;
  const tone = scoreTone(selected.S_f);

  return (
    <div className="hv-table hc-panel">
      <div className={`hv-score hc-score-box is-${tone}`}>
        <div className="hc-score-top">
          <b>{typeof selected.S_f === "number" ? selected.S_f.toFixed(3) : "—"}</b>
          {deltaMed != null && (
            <span className={`hc-median-pill ${deltaMed >= 0 ? "is-pos" : "is-neg"} mono`}>
              {deltaMed >= 0 ? "+" : ""}
              {deltaMed.toFixed(3)} vs median
            </span>
          )}
        </div>
        <span>
          {selected.rank != null ? `Rank #${selected.rank} of ${evaluableCount}` : "Unranked (C1)"}
          {customWeights && selected.defaultRank != null ? ` · default #${selected.defaultRank}` : ""} · median{" "}
          {fmt(corpusMedian, 3)}
        </span>
        <small>{honestHeadline(selected)}</small>
      </div>

      <div className="hc-criteria-wrap">
        <p className="hc-label">All {VISUAL_CRITERIA.length} criteria — click any to highlight both 3D quipus</p>
        <div className="hc-criteria" role="radiogroup" aria-label="Highlight any of the 15 criteria on both 3D quipus">
          {VISUAL_CRITERIA.map((c) => {
            const score = criterionScore(selected, c.id);
            const w = weights[c.id];
            const active = criterion === c.id;
            const t = scoreTone(score);
            return (
              <button
                key={c.id}
                type="button"
                role="radio"
                aria-checked={active}
                className={`hc-crit-btn is-${t}${active ? " is-active" : ""}${w === 0 ? " is-zero-w" : ""}`}
                onClick={() => onSelectCriterion(c.id)}
              >
                <span className="hc-crit-text">
                  <strong>{c.label}</strong>
                  <small>
                    {c.short}
                    {typeof w === "number" ? ` · w ${w.toFixed(2)}` : ""}
                  </small>
                </span>
                <span className="hc-crit-val mono">{fmt(score, 2)}</span>
                <span className="hc-crit-bar" aria-hidden="true">
                  <i style={{ width: `${score == null ? 0 : Math.min(100, score * 100)}%` }} />
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <HighlightNote
        criterion={criterion}
        selected={selected}
        activeBlock={activeBlock}
        onSelectBlock={onSelectBlock}
        activePair={activePair}
        onSelectPair={onSelectPair}
      />

      <button type="button" className="btn hc-more-btn" onClick={onJumpDown}>
        <span>↓ Category leaders &amp; all 15 criteria</span>
      </button>
    </div>
  );
}
