import { BLOCK_NAMES } from "../../domain/huanucoRanking.js";

const fmt = (n, digits = 2) => (typeof n === "number" && Number.isFinite(n) ? n.toFixed(digits) : "∅");
const fmtPct = (n) => (typeof n === "number" && Number.isFinite(n) ? `${(n * 100).toFixed(1)}%` : "∅");
const dirLabel = (d) => (d === "directo" ? "direct" : d === "inverso" ? "reverse" : d || "direct");

// Cord-by-cord local alignment table (s_align); clicking any row lights up that exact cord pair in both 3D models.
export function CordAlignmentTable({ align, recordTitle, activePair = null, onSelectPair = null }) {
  if (!align || !align.pairs?.length) {
    return (
      <p className="hr-empty-note">
        {align && align.n_aligned === 0
          ? `No local ±25% cord sequence aligns with Huánuco for ${recordTitle}.`
          : `Cord-by-cord alignment tables are precomputed for the default Top 50 candidates; all 15 variables for ${recordTitle} are shown above.`}
      </p>
    );
  }

  return (
    <div className="hr-panel-body">
      <p className="hr-evidence-summary">
        <strong>
          {align.n_within_T9} of {align.n_aligned}
        </strong>{" "}
        aligned cords match within ±25% ({dirLabel(align.direction)} order) · Model coverage{" "}
        <strong>{fmtPct(align.coverage_model)}</strong> · Click any row to spotlight that exact pair in 3D.
      </p>

      <div className="hr-data-table-wrap">
        <table className="hr-data-table">
          <thead>
            <tr>
              <th>Cand #</th>
              <th className="num">Cand value</th>
              <th>Model #</th>
              <th className="num">Model value</th>
              <th>Block</th>
              <th>Huánuco service</th>
              <th className="num">Match</th>
            </tr>
          </thead>
          <tbody>
            {align.pairs.map((p, idx) => {
              const isSel = activePair && activePair.cand_pos === p.cand_pos && activePair.model_cord === p.model_cord;
              const cls = [
                p.match >= 0.99 ? "is-exact" : "",
                onSelectPair ? "is-clickable" : "",
                isSel ? "is-selected" : "",
              ]
                .filter(Boolean)
                .join(" ");
              return (
                <tr
                  key={`${p.cand_pos}-${p.model_cord}-${idx}`}
                  className={cls}
                  onClick={onSelectPair ? () => onSelectPair(isSel ? null : p) : undefined}
                >
                  <td className="mono">{p.cand_pos}</td>
                  <td className="num mono">{p.cand_value == null ? "∅" : p.cand_value.toLocaleString("en")}</td>
                  <td className="mono">{p.model_cord}</td>
                  <td className="num mono">{p.model_value == null ? "∅" : p.model_value.toLocaleString("en")}</td>
                  <td className="mono">{p.block}</td>
                  <td>{BLOCK_NAMES[p.block] || p.service}</td>
                  <td className="num mono">{fmt(p.match, 2)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// 12-block optimal DP segmentation table (s_blocks12) with side-by-side proportion bars.
export function ServiceBlocksTable({ blocks, recordTitle }) {
  if (!blocks?.blocks?.length) {
    return (
      <p className="hr-empty-note">
        12-block segmentation tables are precomputed for the default Top 50 candidates; all 15 variables for{" "}
        {recordTitle} are shown above.
      </p>
    );
  }

  const maxProp = Math.max(0.01, ...blocks.blocks.flatMap((b) => [b.prop || 0, b.prop_model || 0]));

  return (
    <div className="hr-panel-body">
      <p className="hr-evidence-summary">
        Optimal segmentation into Huánuco's 12 service blocks · L1 distance <strong>{fmt(blocks.L1, 4)}</strong> · Known
        total <strong>{blocks.total != null ? blocks.total.toLocaleString("en") : "—"}</strong>
        {blocks.n_incomplete > 0 && (
          <>
            {" "}
            · <strong>{blocks.n_incomplete}</strong> incomplete blocks (sums marked ≥ are lower bounds due to missing
            knots)
          </>
        )}
        .
      </p>

      <div className="hr-data-table-wrap">
        <table className="hr-data-table">
          <thead>
            <tr>
              <th>Service block</th>
              <th>Cords</th>
              <th className="num">Sum</th>
              <th className="num">Cand %</th>
              <th>Cand vs. Huánuco</th>
              <th className="num">Model %</th>
              <th className="num">Diff (pts)</th>
            </tr>
          </thead>
          <tbody>
            {blocks.blocks.map((b) => {
              const diffPts = typeof b.diff === "number" ? b.diff * 100 : null;
              const candW = ((b.prop || 0) / maxProp) * 100;
              const modelW = ((b.prop_model || 0) / maxProp) * 100;
              return (
                <tr key={b.block} className={b.incomplete ? "is-incomplete" : ""}>
                  <td>
                    <code className="hr-blk">{b.block}</code> {BLOCK_NAMES[b.block] || ""}
                  </td>
                  <td className="mono">
                    {b.cand_cords?.[0]}–{b.cand_cords?.[1]} <small>({b.n_cords})</small>
                  </td>
                  <td className="num mono">{b.sum_text}</td>
                  <td className="num mono">{fmtPct(b.prop)}</td>
                  <td className="hc-dual-bar-td">
                    <div className="hc-dual-bar" aria-hidden="true">
                      <span className="hc-dual-cand">
                        <i style={{ width: `${candW}%` }} />
                      </span>
                      <span className="hc-dual-model">
                        <i style={{ width: `${modelW}%` }} />
                      </span>
                    </div>
                  </td>
                  <td className="num mono">{fmtPct(b.prop_model)}</td>
                  <td className="num mono">
                    {diffPts == null ? "—" : `${diffPts > 0 ? "+" : ""}${diffPts.toFixed(1)}`}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
