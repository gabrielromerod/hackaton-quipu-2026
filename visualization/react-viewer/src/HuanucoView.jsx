import { useEffect, useMemo, useState } from "react";
import { CAT } from "./engine.js";
import Preview from "./Preview.jsx";
import { parseHref, shares } from "./lib.js";
import Icon from "./Icon.jsx";

const sum = (values) => values.reduce((a, b) => a + b, 0);

// One row of the comparison: both values, each as a share of its own group's total (the quantity the analysis ranks by),
// drawn as aligned bars, and the difference in percentage points.
function Row({ i, a, b, pa, pb, top }) {
  const delta = (pa - pb) * 100;
  const close = Math.abs(delta) < 1.5;
  return (
    <div role="row" className={close ? "eq close" : "eq"}>
      <span className="n">{i + 1}</span>
      <span className="v">{a.toLocaleString("en")}</span>
      <span className="sh a">
        <i style={{ width: `${(pa / top) * 100}%` }} />
      </span>
      <span className="sh b">
        <i style={{ width: `${(pb / top) * 100}%` }} />
      </span>
      <span className="v">{b == null ? "∅" : b.toLocaleString("en")}</span>
      <span className="d">{`${delta > 0 ? "+" : ""}${delta.toFixed(1)}`}</span>
    </div>
  );
}

export default function HuanucoView({ dark, onToggleTheme }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [group, setGroup] = useState(null);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    fetch("/api/huanuco.json")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`${r.status} ${r.statusText}`))))
      .then((d) => {
        setData(d);
        setGroup(Object.keys(d)[0] ?? null);
      })
      .catch((e) => setError(e.message));
  }, []);

  useEffect(() => setIndex(0), [group]);
  const entry = data && group ? data[group] : null;
  const matches = entry?.matches ?? [];
  const hit = matches[index];
  const number = group ? Number(group.slice(1)) : null;

  useEffect(() => {
    if (!playing || matches.length < 2) return;
    const timer = setInterval(() => setIndex((i) => (i + 1) % matches.length), 3200);
    return () => clearInterval(timer);
  }, [playing, matches.length]);

  const target = useMemo(() => (hit ? parseHref(hit.href) : null), [hit]);
  const groups = data ? Object.keys(data) : [];
  const pa = entry ? shares(entry.values) : [];
  const pb = hit ? shares(hit.values) : [];
  const rows = entry ? entry.values.length : 0;
  const top = Math.max(0.0001, ...pa, ...pb); // the longest share fills its bar, so the bars read at any scale
  const closeRows = entry ? entry.values.filter((_, i) => Math.abs(pa[i] - (pb[i] ?? 0)) * 100 < 1.5).length : 0;

  return (
    <div className="hv">
      <header className="hv-top">
        <a className="btn" href="#/">
          <Icon name="back" />
          3D catalog
        </a>
        <h1>Huánuco</h1>
        <button
          type="button"
          className="btn icon-only"
          aria-label={dark ? "Switch to white" : "Switch to black"}
          title={dark ? "Switch to white" : "Switch to black"}
          onClick={onToggleTheme}
        >
          <Icon name="contrast" />
        </button>
      </header>
      {error && <p className="hv-error">The Huánuco comparison is unavailable: {error}</p>}

      <section className="hv-eq" aria-label="Group comparison">
        <div className="hv-eq-bar">
          <div className="hv-groups" role="toolbar" aria-label="Reference groups">
            <span className="hud-label">Huánuco group</span>
            {groups.map((g, i) => (
              <button
                key={g}
                type="button"
                className="group-pill"
                aria-pressed={group === g}
                style={{ "--group-color": CAT[i % CAT.length] }}
                onClick={() => setGroup(g)}
              >
                <i aria-hidden="true" />
                {g} <small>{data[g].values.length}p</small>
              </button>
            ))}
          </div>
          <div className="cmp-nav">
            <button
              type="button"
              aria-label="Previous match"
              onClick={() => setIndex((i) => (i - 1 + matches.length) % matches.length)}
              disabled={matches.length < 2}
            >
              ‹
            </button>
            <button
              type="button"
              aria-pressed={playing}
              aria-label="Play the matches in turn"
              onClick={() => setPlaying((p) => !p)}
              disabled={matches.length < 2}
            >
              {playing ? "❚❚" : "▶"}
            </button>
            <button
              type="button"
              aria-label="Next match"
              onClick={() => setIndex((i) => (i + 1) % matches.length)}
              disabled={matches.length < 2}
            >
              ›
            </button>
            <span>{matches.length ? `${index + 1} / ${matches.length}` : "0 / 0"}</span>
          </div>
        </div>

        {entry && (
          <div className="hv-eq-grid">
            <article className="hv-card">
              <header>
                <h2>
                  <i className="key a" aria-hidden="true" />
                  Huánuco · {group}
                </h2>
                <span>
                  {entry.values.length} {entry.values.length === 1 ? "pendant" : "pendants"} · total{" "}
                  {sum(entry.values).toLocaleString("en")}
                </span>
              </header>
              <Preview url={`/huanuco-${number}.glb`} label={`Huánuco group ${group}`} dark={dark} />
            </article>

            <div className="hv-table" role="table" aria-label="Values compared in reading order">
              <div className="hv-score">
                <b>{hit ? hit.distance.toFixed(3) : "—"}</b>
                <span>distance · lower is closer</span>
                <small>
                  {closeRows} of {rows} {rows === 1 ? "value" : "values"} within 1.5 points
                </small>
              </div>
              <div className="eq-keys" aria-hidden="true">
                <span className="k a">
                  <i className="key a" /> Huánuco · {group}
                </span>
                <span className="k b">
                  {hit ? hit.name : ""} <i className="key b" />
                </span>
              </div>
              <div role="row" className="eq head">
                <span className="n">#</span>
                <span className="v">value</span>
                <span className="sh a" title="share of the Huánuco group total">
                  ◂ share
                </span>
                <span className="sh b" title="share of the catalog group total">
                  share ▸
                </span>
                <span className="v">value</span>
                <span className="d">Δ pts</span>
              </div>
              <div className="eq-body">
                {entry.values.map((a, i) => (
                  <Row key={i} i={i} a={a} b={hit?.values[i]} pa={pa[i]} pb={pb[i] ?? 0} top={top} />
                ))}
              </div>
              <p className="foot">
                Each value is read as a share of its own group's total, so groups of different scale can be compared.
                Bold rows differ by under 1.5 points.
              </p>
            </div>

            <article className="hv-card">
              <header>
                <h2>
                  <i className="key b" aria-hidden="true" />
                  {hit ? hit.name : "No similar group"}
                </h2>
                <span>
                  {hit ? `${hit.values.length} pendants · total ${sum(hit.values).toLocaleString("en")}` : ""}
                </span>
              </header>
              {hit ? (
                <Preview url={hit.model} label={`Matching catalog group ${hit.name}`} dark={dark} />
              ) : (
                <div className="hv-model" />
              )}
              {target && (
                <a className="sim-open" href={`#/${target.key}/group-${target.group}`}>
                  Open {hit.name.split(" · ")[0]} in 3D →
                </a>
              )}
            </article>
          </div>
        )}

        {matches.length > 1 && (
          <ol className="hv-ranks" aria-label="Closest groups">
            {matches.slice(0, 40).map((m, i) => (
              <li key={m.name}>
                <button type="button" aria-pressed={i === index} onClick={() => setIndex(i)}>
                  {m.name}
                  <small>{m.distance.toFixed(3)}</small>
                </button>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="hv-where" aria-label="Where the compared group sits in the Huánuco quipu">
        <header>
          <h2>Where {group} sits in the Huánuco quipu</h2>
          <span>The cords being compared are in full colour; the rest are faded.</span>
        </header>
        <Preview url="/huanuco-all.glb" label="Full Huánuco quipu" dark={dark} group={number} />
      </section>
    </div>
  );
}
