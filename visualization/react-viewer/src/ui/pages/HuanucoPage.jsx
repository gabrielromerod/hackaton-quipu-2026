import { useEffect, useState } from "react";
import { parseHref } from "../../domain/routes.js";
import Icon from "../common/Icon.jsx";
import { LicenseFooter } from "../common/LicenseNotice.jsx";
import ComparisonGrid from "../comparison/ComparisonGrid.jsx";
import { CarouselControls, GroupPicker, Ranking } from "../comparison/Controls.jsx";
import HuanucoRankingView from "../comparison/HuanucoRankingView.jsx";
import { useCarousel, useHuanuco, useHuanucoRanking } from "../hooks/useHuanuco.js";

const total = (values) => values.reduce((a, b) => a + b, 0).toLocaleString("en");
const pendants = (n) => `${n} ${n === 1 ? "pendant" : "pendants"}`;

// What the big number means for this reference group. A single-pendant group has one value, so its distance is the
// difference of totals, not a share distance; and groups with equal proportions tie at exactly 0.
function scoreCaption(entry, hit) {
  if (entry.single) return "difference of totals · lower is closer";
  if (hit?.distance === 0) {
    const ties = entry.matches.filter((m) => m.distance === 0).length;
    return `same proportions · ${ties} groups tie at 0 and are listed by name, not by merit`;
  }
  return "distance · lower is closer";
}

// The Huánuco reference group as the first side of the comparison.
function referenceSide(group, entry) {
  const number = Number(group.slice(1));
  return {
    swatch: "a",
    title: `Huánuco · ${group}`,
    name: `Huánuco · ${group}`,
    detail: `${pendants(entry.values.length)} · total ${total(entry.values)}`,
    values: entry.values,
    model: { url: `/huanuco-${number}.glb`, label: `Huánuco group ${group}` },
    whole: { url: "/huanuco-all.glb", label: "Huánuco", group: number, groupLabel: group },
  };
}

// The closest catalog group as the second side.
function matchSide(hit) {
  const target = parseHref(hit.href);
  const quipu = hit.name.split(" · ")[0];
  return {
    swatch: "b",
    title: hit.name,
    name: hit.name,
    detail: `${pendants(hit.values.length)} · total ${total(hit.values)}`,
    values: hit.values,
    model: { url: hit.model, label: `Matching catalog group ${hit.name}` },
    whole: target && {
      url: `/${target.key}.glb`,
      label: quipu,
      group: Number(target.group),
      groupLabel: hit.name.split(" · ")[1],
    },
    open: target && { target, label: `Open ${quipu} in 3D →` },
  };
}

// The Huánuco quipu against the catalog: defaults to Juan Aquino Espinoza's Level 1 explainable ranking (586 quipus,
// 15 variables, adjustable weights, top-50 evidence) with a toggle to the G1–G7 group-by-group proportion comparison.
export default function HuanucoPage({ dark, onToggleTheme, initialKey = null }) {
  const [view, setView] = useState("ranking");
  const ranking = useHuanucoRanking();
  const { data, error } = useHuanuco();
  const [group, setGroup] = useState(null);
  useEffect(() => {
    if (data && !group) setGroup(Object.keys(data)[0] ?? null);
  }, [data, group]);

  const entry = data && group ? data[group] : null;
  const matches = entry?.matches ?? [];
  const carousel = useCarousel(matches.length, group);
  const hit = matches[carousel.index];
  const names = data ? Object.keys(data) : [];
  const sizes = Object.fromEntries(names.map((n) => [n, data[n].values.length]));

  return (
    <div className="hv">
      <header className="hv-top">
        <a className="btn" href="#/">
          <Icon name="back" />
          3D catalog
        </a>
        <h1>Huánuco</h1>
        <div className="hv-top-right">
          <div className="seg" role="tablist" aria-label="Huánuco comparison mode">
            <button
              type="button"
              className="btn"
              role="tab"
              aria-selected={view === "ranking"}
              onClick={() => setView("ranking")}
            >
              Full-quipu ranking
            </button>
            <button
              type="button"
              className="btn"
              role="tab"
              aria-selected={view === "groups"}
              onClick={() => setView("groups")}
            >
              Group proportions (G1–G7)
            </button>
          </div>
          <a className="btn" href="#/architecture">
            Architecture
          </a>
          <button
            type="button"
            className="btn icon-only"
            aria-label={dark ? "Switch to white" : "Switch to black"}
            onClick={onToggleTheme}
          >
            <Icon name="contrast" />
          </button>
        </div>
      </header>

      {view === "ranking" ? (
        <HuanucoRankingView data={ranking.data} error={ranking.error} dark={dark} initialKey={initialKey} />
      ) : (
        <>
          {error && <p className="hv-error">The Huánuco comparison is unavailable: {error}</p>}
          <section className="hv-eq" aria-label="Group comparison">
            <div className="hv-eq-bar">
              <GroupPicker names={names} sizes={sizes} selected={group} onSelect={setGroup} label="Huánuco group" />
              <CarouselControls
                index={carousel.index}
                count={matches.length}
                onPrev={carousel.prev}
                onNext={carousel.next}
                playing={carousel.playing}
                onTogglePlay={carousel.togglePlay}
              />
            </div>
            {entry && (
              <ComparisonGrid
                a={referenceSide(group, entry)}
                b={hit && matchSide(hit)}
                score={{ value: hit ? hit.distance.toFixed(3) : "—", caption: scoreCaption(entry, hit) }}
                dark={dark}
              />
            )}
            <Ranking matches={matches} index={carousel.index} onPick={carousel.setIndex} />
          </section>
        </>
      )}
      <LicenseFooter />
    </div>
  );
}
