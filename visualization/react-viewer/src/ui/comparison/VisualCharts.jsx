import { BLOCK_NAMES, VARIABLE_FAMILIES, familyScore } from "../../domain/huanucoRanking.js";

const fmt = (n, d = 2) => (typeof n === "number" && Number.isFinite(n) ? n.toFixed(d) : "—");

// 5-axis editorial radar chart comparing the selected quipu's 5 family scores against the corpus median.
export function FamilyRadarChart({ selected, medians, weights, onSelectFamily }) {
  const size = 260;
  const cx = size / 2;
  const cy = size / 2 + 4;
  const radius = 84;
  const rings = [0.25, 0.5, 0.75, 1];

  const medianRecord = { s: medians?.byVar || {} };
  const axes = VARIABLE_FAMILIES.map((fam, i) => {
    const angle = -Math.PI / 2 + (i * 2 * Math.PI) / VARIABLE_FAMILIES.length;
    const cand = familyScore(selected, fam.keys, weights) ?? 0;
    const med = familyScore(medianRecord, fam.keys, weights) ?? 0;
    return { ...fam, angle, cand, med };
  });

  const pt = (angle, val) => [cx + Math.cos(angle) * radius * val, cy + Math.sin(angle) * radius * val];
  const poly = (getter) => axes.map((a) => pt(a.angle, getter(a)).join(",")).join(" ");

  return (
    <figure className="hc-chart-card">
      <figcaption className="hc-chart-head">
        <div>
          <h3>5-dimension fingerprint</h3>
          <span>Selected quipu vs. corpus median (click an axis to sort)</span>
        </div>
        <div className="hc-legend" aria-hidden="true">
          <span>
            <i className="sw-cand" /> Selected
          </span>
          <span>
            <i className="sw-med" /> Corpus median
          </span>
        </div>
      </figcaption>

      <div className="hc-radar-wrap">
        <svg
          viewBox={`0 0 ${size} ${size}`}
          className="hc-radar-svg"
          role="img"
          aria-label="5-dimension similarity radar"
        >
          {rings.map((r) => (
            <polygon key={r} points={axes.map((a) => pt(a.angle, r).join(",")).join(" ")} className="hc-radar-ring" />
          ))}
          {axes.map((a) => {
            const [x2, y2] = pt(a.angle, 1);
            return <line key={a.id} x1={cx} y1={cy} x2={x2} y2={y2} className="hc-radar-axis" />;
          })}

          <polygon points={poly((a) => a.med)} className="hc-radar-med" />
          <polygon points={poly((a) => a.cand)} className="hc-radar-cand" />

          {axes.map((a) => {
            const [px, py] = pt(a.angle, a.cand);
            const [lx, ly] = pt(a.angle, 1.24);
            const anchor = Math.abs(Math.cos(a.angle)) < 0.2 ? "middle" : Math.cos(a.angle) > 0 ? "start" : "end";
            return (
              <g key={a.id} className="hc-radar-node" onClick={() => onSelectFamily?.(a.id)}>
                <circle cx={px} cy={py} r="4.5" className="hc-radar-dot" />
                <text x={lx} y={ly} textAnchor={anchor} className="hc-radar-lbl">
                  {a.label.split(" ")[0]}
                </text>
                <text x={lx} y={ly + 12} textAnchor={anchor} className="hc-radar-val">
                  {fmt(a.cand, 2)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </figure>
  );
}

// Corpus score distribution histogram (all C1-evaluable quipus) marking where the selected quipu sits.
export function CorpusDistributionChart({ ranked, selected, corpusMedian }) {
  const evaluable = ranked.filter((r) => r.gates?.C1_evaluable && typeof r.S_f === "number");
  const binsCount = 24;
  const minV = 0;
  const maxV = Math.max(0.8, ...evaluable.map((r) => r.S_f));
  const bins = Array.from({ length: binsCount }, () => 0);
  for (const r of evaluable) {
    const idx = Math.min(binsCount - 1, Math.max(0, Math.floor(((r.S_f - minV) / (maxV - minV)) * binsCount)));
    bins[idx] += 1;
  }
  const maxBin = Math.max(1, ...bins);

  const w = 380;
  const h = 195;
  const padL = 24;
  const padR = 14;
  const padT = 28;
  const padB = 28;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const barW = plotW / binsCount;

  const xOf = (val) => padL + Math.min(1, Math.max(0, (val - minV) / (maxV - minV))) * plotW;
  const selScore = typeof selected?.S_f === "number" ? selected.S_f : null;
  const belowCount = selScore != null ? evaluable.filter((r) => r.S_f <= selScore).length : 0;
  const pctRank = evaluable.length ? ((belowCount / evaluable.length) * 100).toFixed(1) : "—";
  const medX = typeof corpusMedian === "number" ? xOf(corpusMedian) : null;
  const selX = selScore != null ? xOf(selScore) : null;

  return (
    <figure className="hc-chart-card">
      <figcaption className="hc-chart-head">
        <div>
          <h3>Position across {evaluable.length} evaluable quipus</h3>
          <span>
            {selScore != null
              ? `Higher than ${pctRank}% of the corpus (${selScore.toFixed(3)} vs. median ${fmt(corpusMedian, 3)})`
              : "Distribution of overall similarity scores"}
          </span>
        </div>
        {selScore != null && <span className="hc-pct-badge mono">{pctRank}th pct</span>}
      </figcaption>

      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="hc-hist-svg"
        role="img"
        aria-label="Corpus score distribution histogram"
      >
        {[0.25, 0.5, 0.75, 1].map((t) => {
          const y = padT + plotH * (1 - t);
          return <line key={t} x1={padL} y1={y} x2={w - padR} y2={y} className="hc-grid-line" />;
        })}

        {bins.map((count, i) => {
          const bh = (count / maxBin) * plotH;
          const x = padL + i * barW + 1;
          const y = padT + plotH - bh;
          const binHi = minV + ((i + 1) / binsCount) * (maxV - minV);
          const isAbove = selScore != null && binHi <= selScore + (maxV - minV) / binsCount;
          return (
            <rect
              key={i}
              x={x}
              y={y}
              width={Math.max(2, barW - 2)}
              height={Math.max(0, bh)}
              className={isAbove ? "hc-hist-bar is-below" : "hc-hist-bar"}
            />
          );
        })}

        <line x1={padL} y1={padT + plotH} x2={w - padR} y2={padT + plotH} className="hc-axis-base" />

        {medX != null && (
          <g>
            <line x1={medX} y1={padT} x2={medX} y2={padT + plotH} className="hc-med-line" />
            <text x={medX} y={padT - 6} textAnchor="middle" className="hc-axis-lbl">
              median {fmt(corpusMedian, 2)}
            </text>
          </g>
        )}

        {selX != null && (
          <g>
            <line x1={selX} y1={padT - 4} x2={selX} y2={padT + plotH} className="hc-sel-line" />
            <circle cx={selX} cy={padT - 4} r="4" className="hc-sel-dot" />
            <text
              x={Math.min(w - padR - 2, Math.max(padL + 24, selX))}
              y={padT - 12}
              textAnchor={selX > w - 70 ? "end" : "middle"}
              className="hc-sel-lbl"
            >
              {selected.okr_id} ({selScore.toFixed(3)})
            </text>
          </g>
        )}

        {[0, 0.2, 0.4, 0.6, Number(maxV.toFixed(1))].map((tick) => (
          <text key={tick} x={xOf(tick)} y={h - 8} textAnchor="middle" className="hc-axis-lbl">
            {tick.toFixed(1)}
          </text>
        ))}
      </svg>
    </figure>
  );
}

// Interactive paired bar chart for Huánuco's 12 service blocks (B01–B12); clicking a block highlights it in 3D.
export function ServiceBlocksChart({ blocks, activeBlock, onSelectBlock }) {
  if (!blocks?.blocks?.length) return null;
  const rows = blocks.blocks;
  const maxP = Math.max(0.05, ...rows.flatMap((b) => [b.prop || 0, b.prop_model || 0]));
  const w = 680;
  const h = 156;
  const padL = 28;
  const padR = 12;
  const padT = 14;
  const padB = 28;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const slotW = plotW / rows.length;
  const bw = Math.max(8, slotW * 0.34);

  return (
    <div className="hc-blocks-chart-wrap">
      <div className="hc-blocks-chart-meta">
        <span>Click any block bar to highlight its cords on both 3D quipus above</span>
        <div className="hc-legend" aria-hidden="true">
          <span>
            <i className="sw-cand" /> Candidate %
          </span>
          <span>
            <i className="sw-med" /> Huánuco %
          </span>
        </div>
      </div>
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="hc-blocks-svg"
        role="img"
        aria-label="12 Huánuco service blocks comparison"
      >
        {[0.5, 1].map((t) => (
          <line
            key={t}
            x1={padL}
            y1={padT + plotH * (1 - t)}
            x2={w - padR}
            y2={padT + plotH * (1 - t)}
            className="hc-grid-line"
          />
        ))}
        {rows.map((b, i) => {
          const x0 = padL + i * slotW + slotW * 0.14;
          const ch = ((b.prop || 0) / maxP) * plotH;
          const mh = ((b.prop_model || 0) / maxP) * plotH;
          const isAct = activeBlock === b.block;
          return (
            <g
              key={b.block}
              className={`hc-blk-group${isAct ? " is-active" : ""}`}
              onClick={() => onSelectBlock?.(isAct ? null : b.block)}
            >
              <title>
                {`${b.block} · ${BLOCK_NAMES[b.block] || ""}: Candidate ${((b.prop || 0) * 100).toFixed(1)}% vs Huánuco ${((b.prop_model || 0) * 100).toFixed(1)}%`}
              </title>
              <rect x={x0} y={padT + plotH - ch} width={bw} height={Math.max(1, ch)} className="hc-blk-cand" />
              <rect
                x={x0 + bw + 2}
                y={padT + plotH - mh}
                width={bw}
                height={Math.max(1, mh)}
                className="hc-blk-model"
              />
              <text x={x0 + bw} y={h - 9} textAnchor="middle" className="hc-axis-lbl">
                {b.block}
              </text>
            </g>
          );
        })}
        <line x1={padL} y1={padT + plotH} x2={w - padR} y2={padT + plotH} className="hc-axis-base" />
      </svg>
    </div>
  );
}
