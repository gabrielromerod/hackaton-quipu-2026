import { VARIABLE_FAMILIES, WEIGHT_PRESETS } from "../../domain/huanucoRanking.js";

// Clean top toolbar: search, sort criterion, previous/next stepper (with keyboard hint), and live quality filters
// placed right where the count updates.
export default function RankingBar({
  query,
  setQuery,
  preset,
  onPreset,
  onSortByFamily,
  index,
  total,
  onStep,
  filters,
}) {
  const familyLabel = preset.startsWith("family:")
    ? VARIABLE_FAMILIES.find((f) => f.id === preset.slice(7))?.label || preset.slice(7)
    : null;

  return (
    <div className="hc-toolbar-stack">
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

      <div className="hc-filter-bar" role="group" aria-label="Catalog quality filters">
        <span className="hr-micro-label">Filter</span>
        <div className="hr-filter-pills">
          <button
            type="button"
            className="btn"
            aria-pressed={filters.onlyEvaluable}
            onClick={() => filters.setOnlyEvaluable((v) => !v)}
            title="C1 quality gate: ≥50% recorded values and ≥5 cords"
          >
            Evaluable (C1)
          </button>
          <button
            type="button"
            className="btn"
            aria-pressed={filters.onlyStrong}
            onClick={() => filters.setOnlyStrong((v) => !v)}
            title="Strong C1 subset: ≥80% recorded values"
          >
            Strong ≥80%
          </button>
          <button
            type="button"
            className="btn"
            aria-pressed={filters.onlyAccounting}
            onClick={() => filters.setOnlyAccounting((v) => !v)}
            title="C3 accounting signal: Benford leading-digit cosine ≥ 0.6"
          >
            Accounting
          </button>
          <button
            type="button"
            className="btn"
            aria-pressed={filters.onlyWithEvidence}
            onClick={() => filters.setOnlyWithEvidence((v) => !v)}
            title="Records with bundled cord-by-cord and 12-block tables"
          >
            Cord tables
          </button>
        </div>
        <span className="hc-kbd-hint">Use ← → to browse</span>
      </div>
    </div>
  );
}
