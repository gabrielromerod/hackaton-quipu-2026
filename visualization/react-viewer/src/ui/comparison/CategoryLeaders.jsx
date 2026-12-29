const fmt = (n, digits = 2) => (typeof n === "number" && Number.isFinite(n) ? n.toFixed(digits) : "—");

// Editorial 5-column leaderboard showing which archaeological quipu wins each analytical family,
// where the currently selected quipu ranks in that family, and a one-click sort by that dimension.
export default function CategoryLeaders({ categories, selectedKey, activeSort, onPickQuipu, onSortByFamily }) {
  return (
    <section className="hc-section" aria-labelledby="cat-leaders-title">
      <header className="hc-section-head">
        <div>
          <h2 id="cat-leaders-title">Category leaders — who wins each dimension?</h2>
          <p>Click any quipu to load it into the 3D comparison above, or sort the whole catalog by one dimension.</p>
        </div>
      </header>

      <div className="hc-leaders-grid">
        {categories.map((cat) => {
          const isSorted = activeSort === `family:${cat.id}`;
          return (
            <article className={`hc-leader-card${isSorted ? " is-sorted" : ""}`} key={cat.id}>
              <header className="hc-leader-head">
                <div>
                  <h3>{cat.label}</h3>
                  <span>{cat.subtitle}</span>
                </div>
                <button
                  type="button"
                  className="btn hc-sort-btn"
                  aria-pressed={isSorted}
                  onClick={() => onSortByFamily(cat.id)}
                >
                  {isSorted ? "Sorting" : "Sort"}
                </button>
              </header>

              <ol className="hc-leader-list">
                {cat.leaders.map(({ rec, score }, i) => {
                  const active = rec.record_key === selectedKey;
                  return (
                    <li key={rec.record_key}>
                      <button
                        type="button"
                        className={`hc-leader-row${active ? " is-active" : ""}${i === 0 ? " is-first" : ""}`}
                        onClick={() => onPickQuipu(rec.record_key)}
                      >
                        <span className="hc-leader-pos mono">#{i + 1}</span>
                        <span className="hc-leader-id">
                          <strong>{rec.okr_id}</strong>
                          <small>{rec.provenance || "Unknown place"}</small>
                        </span>
                        <span className="hc-leader-score mono">{fmt(score, 2)}</span>
                      </button>
                    </li>
                  );
                })}
              </ol>

              <footer className="hc-leader-foot">
                {cat.selectedRank != null ? (
                  <>
                    Current quipu: <strong className="mono">#{cat.selectedRank}</strong> of {cat.total}{" "}
                    <span className="mono">({fmt(cat.selectedScore, 2)})</span>
                  </>
                ) : (
                  <span>Current quipu not scored in this dimension</span>
                )}
              </footer>
            </article>
          );
        })}
      </div>
    </section>
  );
}
