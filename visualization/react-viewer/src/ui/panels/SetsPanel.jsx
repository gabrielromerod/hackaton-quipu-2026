// Similarity sets: the user names groups of cords and sees them coloured on the quipu. The parsing is in domain/sets.js.
export default function SetsPanel({ sets, canApply }) {
  const { text, setText, withAncestors, setWithAncestors, info, apply } = sets;
  return (
    <section className="panel sets">
      <h2 className="eyebrow">Similarity sets</h2>
      <p className="foot">
        One set per line: <code>Name: cords</code>. Use cord orders, ranges and subsidiary labels, e.g.{" "}
        <code>Block A: 1-6, 9</code> or <code>Pair: 2.1, 9.1</code>.
      </p>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        spellCheck="false"
        aria-label="Similarity sets"
        placeholder={"Block A: 1-6\nBlock B: 8-13\nPair: 2.1, 9.1"}
      />
      <div className="row">
        <button type="button" className="btn solid" onClick={apply} disabled={!canApply}>
          Color sets
        </button>
        <label className="check">
          <input type="checkbox" checked={withAncestors} onChange={(e) => setWithAncestors(e.target.checked)} /> include
          subsidiaries
        </label>
      </div>
      {info.unknown.length > 0 && (
        <p className="warn">Not found in this record: {[...new Set(info.unknown)].join(", ")}</p>
      )}
      {info.sets.length > 0 && (
        <ul className="set-legend">
          {info.sets.map((s) => (
            <li key={s.name}>
              <i style={{ background: s.color }} /> {s.name} <small>{s.ids.size} cords</small>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
