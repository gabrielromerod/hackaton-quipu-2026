import { VARIABLE_FAMILIES, WEIGHT_PRESETS } from "../../domain/huanucoRanking.js";

// Clean single-row top toolbar: search, sort criterion, and previous/next stepper.
export default function RankingBar({ query, setQuery, preset, onPreset, onSortByFamily, index, total, onStep }) {
  const familyLabel = preset.startsWith("family:")
    ? VARIABLE_FAMILIES.find((f) => f.id === preset.slice(7))?.label || preset.slice(7)
    : null;

  return (
    <div className="hv-eq-bar hc-bar">
      <div className="hc-search-group">
        <label className="sr-only" htmlFor="hc-search">
          Search catalog quipus
        </label>
        <input
          id="hc-search"
          type="search"
          className="hc-search"
          placeholder="Search QU, KH, place, or #rank"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <label className="select-field" htmlFor="hc-sort">
          <span className="hc-sort-prefix">Order by</span>
          <select
            id="hc-sort"
            value={preset}
            onChange={(e) => {
              const val = e.target.value;
              if (val.startsWith("family:")) onSortByFamily(val.slice(7));
              else onPreset(val);
            }}
          >
            {WEIGHT_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
            {familyLabel && <option value={preset}>Category: {familyLabel}</option>}
            {preset === "custom" && <option value="custom">Custom weights</option>}
          </select>
        </label>
      </div>

      <div className="cmp-nav" title="Use ← and → keys to step through candidates">
        <button type="button" onClick={() => onStep(-1)} disabled={!total} aria-label="Previous quipu (Left arrow)">
          ‹
        </button>
        <button type="button" onClick={() => onStep(1)} disabled={!total} aria-label="Next quipu (Right arrow)">
          ›
        </button>
        <span className="mono">
          {total ? index + 1 : 0} / {total}
        </span>
      </div>
    </div>
  );
}
