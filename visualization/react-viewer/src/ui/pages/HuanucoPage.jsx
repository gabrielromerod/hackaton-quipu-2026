import { useEffect, useState } from "react";
import { groupColor } from "../../domain/palette.js";
import { parseHref, recordHref } from "../../domain/routes.js";
import Icon from "../common/Icon.jsx";
import Preview from "../common/Preview.jsx";
import { useCarousel, useHuanuco } from "../hooks/useHuanuco.js";
import EqualityTable from "./EqualityTable.jsx";

const total = (values) => values.reduce((a, b) => a + b, 0);

function ModelCard({ swatch, title, detail, children }) {
  return (
    <article className="hv-card">
      <header>
        <h2>
          <i className={`key ${swatch}`} aria-hidden="true" />
          {title}
        </h2>
        <span>{detail}</span>
      </header>
      {children}
    </article>
  );
}

function CarouselControls({ carousel, count }) {
  const solo = count < 2;
  return (
    <div className="cmp-nav">
      <button type="button" aria-label="Previous match" onClick={carousel.prev} disabled={solo}>
        ‹
      </button>
      <button
        type="button"
        aria-pressed={carousel.playing}
        aria-label="Play the matches in turn"
        onClick={carousel.togglePlay}
        disabled={solo}
      >
        {carousel.playing ? "❚❚" : "▶"}
      </button>
      <button type="button" aria-label="Next match" onClick={carousel.next} disabled={solo}>
        ›
      </button>
      <span>{count ? `${carousel.index + 1} / ${count}` : "0 / 0"}</span>
    </div>
  );
}

function GroupPicker({ names, data, selected, onSelect }) {
  return (
    <div className="hv-groups" role="toolbar" aria-label="Reference groups">
      <span className="hud-label">Huánuco group</span>
      {names.map((name, i) => (
        <button
          key={name}
          type="button"
          className="group-pill"
          aria-pressed={selected === name}
          style={{ "--group-color": groupColor(i + 1) }}
          onClick={() => onSelect(name)}
        >
          <i aria-hidden="true" />
          {name} <small>{data[name].values.length}p</small>
        </button>
      ))}
    </div>
  );
}

function Ranking({ matches, index, onPick }) {
  if (matches.length < 2) return null;
  return (
    <ol className="hv-ranks" aria-label="Closest groups">
      {matches.slice(0, 40).map((m, i) => (
        <li key={m.name}>
          <button type="button" aria-pressed={i === index} onClick={() => onPick(i)}>
            {m.name}
            <small>{m.distance.toFixed(3)}</small>
          </button>
        </li>
      ))}
    </ol>
  );
}

// The Huánuco quipu against the catalog: the equalities on top (a reference group, the table, the closest catalog group),
// the whole Huánuco quipu below with the compared group in full colour.
export default function HuanucoPage({ dark, onToggleTheme }) {
  const { data, error } = useHuanuco();
  const [group, setGroup] = useState(null);
  const names = data ? Object.keys(data) : [];
  useEffect(() => {
    if (data && !group) setGroup(Object.keys(data)[0] ?? null);
  }, [data, group]);

  const entry = data && group ? data[group] : null;
  const matches = entry?.matches ?? [];
  const carousel = useCarousel(matches.length, group);
  const hit = matches[carousel.index];
  const target = hit ? parseHref(hit.href) : null;
  const number = group ? Number(group.slice(1)) : null;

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
          onClick={onToggleTheme}
        >
          <Icon name="contrast" />
        </button>
      </header>
      {error && <p className="hv-error">The Huánuco comparison is unavailable: {error}</p>}

      <section className="hv-eq" aria-label="Group comparison">
        <div className="hv-eq-bar">
          <GroupPicker names={names} data={data} selected={group} onSelect={setGroup} />
          <CarouselControls carousel={carousel} count={matches.length} />
        </div>
        {entry && (
          <div className="hv-eq-grid">
            <ModelCard
              swatch="a"
              title={`Huánuco · ${group}`}
              detail={`${entry.values.length} ${entry.values.length === 1 ? "pendant" : "pendants"} · total ${total(entry.values).toLocaleString("en")}`}
            >
              <Preview url={`/huanuco-${number}.glb`} label={`Huánuco group ${group}`} dark={dark} />
            </ModelCard>
            <EqualityTable groupName={group} values={entry.values} match={hit} />
            <ModelCard
              swatch="b"
              title={hit ? hit.name : "No similar group"}
              detail={hit ? `${hit.values.length} pendants · total ${total(hit.values).toLocaleString("en")}` : ""}
            >
              {hit ? (
                <Preview url={hit.model} label={`Matching catalog group ${hit.name}`} dark={dark} />
              ) : (
                <div className="hv-model" />
              )}
              {target && (
                <a className="sim-open" href={recordHref(target)}>
                  Open {hit.name.split(" · ")[0]} in 3D →
                </a>
              )}
            </ModelCard>
          </div>
        )}
        <Ranking matches={matches} index={carousel.index} onPick={carousel.setIndex} />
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
