import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CAT, createEngine } from "./engine.js";
import { RecordPanel, SimilarPanel } from "./panels.jsx";
import { kindOf, pageKey, parseSets, valueText } from "./lib.js";
import HuanucoView from "./HuanucoView.jsx";
import CompareOverlay from "./CompareOverlay.jsx";
import Icon from "./Icon.jsx";

const DEFAULT_KEY = "QU0442_KH0457";

function useRoute() {
  const read = () => {
    const [, key, group] = /^#\/(QU\d+_[A-Z]+\d+)(?:\/group-(\d+))?/.exec(location.hash) || [];
    return {
      key: key || DEFAULT_KEY,
      group: group ?? null,
      page: location.hash.startsWith("#/huanuco") ? "huanuco" : "viewer",
    };
  };
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const onChange = () => setRoute(read());
    addEventListener("hashchange", onChange);
    return () => removeEventListener("hashchange", onChange);
  }, []);
  return route;
}

const label = (c) =>
  `${c.quipu_id} / ${c.okr_id}${c.alias ? ` · ${c.alias}` : ""}${c.provenance ? ` · ${c.provenance}` : ""}`;

const KEYS = [
  ["Space", "play or pause the drawing"],
  ["← →", "previous or next cord"],
  ["↑ ↓", "parent, or first subsidiary"],
  ["[ ]", "previous or next knot"],
  ["Home / End", "first cord / show all"],
  ["L", "cord labels"],
  ["G", "group boxes"],
  ["D", "data panel"],
  ["Esc", "clear the selection"],
];

export default function App() {
  const { key, group: routeGroup, page } = useRoute();
  const canvasRef = useRef(null);
  const engineRef = useRef(null);
  const [catalog, setCatalog] = useState([]);
  const [search, setSearch] = useState("");
  const [data, setData] = useState(null);
  const [world, setWorld] = useState(null);
  const [status, setStatus] = useState("Loading the 3D model…");
  const [selection, setSelection] = useState({ node: null, knot: null, group: null });
  const [mode, setMode] = useState("recorded");
  const [dim, setDim] = useState(true);
  const [labelsOn, setLabelsOn] = useState(false);
  const [boxesOn, setBoxesOn] = useState(true);
  const [dark, setDark] = useState(() => localStorage.getItem("quipu-theme") === "dark");
  const [metric, setMetric] = useState("combined");
  const [transport, setTransport] = useState({ drawn: 0, playing: false, count: 0 });
  const [speed, setSpeed] = useState(2);
  const [drawer, setDrawer] = useState(false);
  const [tab, setTab] = useState("record");
  const [hover, setHover] = useState(null);
  const [compare, setCompare] = useState(null); // { neighbors, index } while the side-by-side view is open
  const [setsText, setSetsText] = useState("");
  const [setsSubs, setSetsSubs] = useState(true);
  const [setsInfo, setSetsInfo] = useState({ sets: [], unknown: [] });
  const hoverNode = useRef(null);

  // The same record the original page embeds, served as JSON by serve_3d.py.
  useEffect(() => {
    let current = true;
    setStatus("Loading the 3D model…");
    setSelection({ node: null, knot: null, group: null });
    setDrawer(false);
    setCompare(null);
    setTab("record");
    setWorld(null);
    setSetsInfo({ sets: [], unknown: [] });
    setMode((m) => (m === "sets" ? "recorded" : m));
    engineRef.current?.clear();
    fetch(`/api/${key}.json`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`${r.status} ${r.statusText}`))))
      .then((d) => current && setData(d))
      .catch((e) => current && setStatus(`The record could not be read: ${e.message}`));
    return () => {
      current = false;
    };
  }, [key]);

  useEffect(() => {
    fetch("/api/catalog.json")
      .then((r) => r.json())
      .then(setCatalog)
      .catch(() => {});
  }, []);

  const groups = data?.groups ?? [];
  const groupOf = useMemo(() => new Map(groups.flatMap((g) => g.member_ids.map((id) => [id, g]))), [groups]);

  const focusOf = useCallback((node, w) => {
    const focus = new Set();
    if (!node || node === w.primary) return focus;
    for (let n = node; n; n = w.byId.get(n.userData.parent_cord_id)) focus.add(n.userData.cord_id);
    const down = (id) =>
      w.steps.forEach((s) => {
        if (s.node.userData.parent_cord_id === id) {
          focus.add(s.id);
          down(s.id);
        }
      });
    down(node.userData.cord_id);
    return focus;
  }, []);

  const selectNode = useCallback(
    (node, knot = null, fly = true) => {
      if (!world) return;
      const g = node && node !== world.primary ? (groupOf.get(node.userData.cord_id)?.number ?? null) : null;
      setSelection({ node, knot, group: g });
      engineRef.current?.highlight(node, focusOf(node, world));
      if (node) {
        setTab("record");
        setDrawer(true);
        if (node !== world.primary && knot === null) engineRef.current?.focusNode(node);
      } else if (fly) {
        engineRef.current?.fit();
      }
    },
    [world, groupOf, focusOf],
  );

  const selectGroup = useCallback(
    (number) => {
      if (!world) return;
      const g = groups.find((x) => x.number === number);
      setSelection({ node: null, knot: null, group: g ? number : null });
      engineRef.current?.highlight(g ? world.primary : null, new Set(g?.member_ids ?? []));
      if (!g) engineRef.current?.highlight(null, new Set());
      if (g) {
        setTab("similar");
        setDrawer(true);
        engineRef.current?.fitCords(g.member_ids);
      }
    },
    [world, groups],
  );

  // Engine lives as long as the canvas; its callbacks always reach the latest handlers.
  const handlers = useRef({});
  handlers.current = { pick: (node) => selectNode(node, null, Boolean(node)), pickGroup: (n) => selectGroup(n) };
  useEffect(() => {
    const engine = createEngine(canvasRef.current, {
      pick: (n) => handlers.current.pick(n),
      pickGroup: (n) => handlers.current.pickGroup(n),
      transport: setTransport,
      hover: (node) => (hoverNode.current = node) || setHover(null),
      hoverMove: (x, y) => hoverNode.current && setHover({ node: hoverNode.current, x, y }),
    });
    engine.setAccent("#ffffff"); // a selected cord brightens; the rest fade (Focus), so no hue is needed
    engineRef.current = engine;
    return () => engine.dispose();
  }, []);

  useEffect(() => {
    if (!data || page !== "viewer") return;
    let current = true;
    engineRef.current
      .load(data.model_url.startsWith("/") ? data.model_url : `/${data.model_url}`, data.groups, {
        still: Boolean(routeGroup),
        expanded: data.layout === "expanded",
      })
      .then((w) => {
        if (!current) return;
        setWorld(w);
        setStatus(null);
        // Coming from a similar group: show the whole quipu at once and fly to that group. Otherwise the quipu
        // builds itself: cords grow from their ties and the knots appear one by one.
        if (routeGroup) engineRef.current.showAll();
        else {
          engineRef.current.seek(1);
          engineRef.current.play();
        }
      })
      .catch((e) => current && e.message !== "disposed" && setStatus(`The model could not be read: ${e.message}`));
    return () => {
      current = false;
    };
  }, [data, page]);

  useEffect(() => engineRef.current?.setMode(mode), [mode, world]);
  useEffect(() => engineRef.current?.setDim(dim), [dim]);
  useEffect(() => engineRef.current?.setLabels(labelsOn), [labelsOn, world]);
  useEffect(() => engineRef.current?.setBoxes(boxesOn), [boxesOn, world]);
  useEffect(() => engineRef.current?.setSelectedGroup(selection.group), [selection.group, world]);
  useEffect(() => engineRef.current?.markKnot(selection.node, selection.knot), [selection.node, selection.knot]);
  useEffect(() => engineRef.current?.setSpeed(speed), [speed, world]);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    localStorage.setItem("quipu-theme", dark ? "dark" : "light");
    engineRef.current?.setTheme(dark);
  }, [dark, world]);

  // The drawer covers the right side, so the 3D view is shifted left by half its width to stay centred on what is visible.
  useEffect(() => {
    const measure = () => {
      const width = drawer ? Math.min(430, innerWidth * 0.4) : 0;
      const head = document.querySelector(".hud-head")?.getBoundingClientRect().bottom ?? 190;
      const bar = document.querySelector(".hud-transport")?.getBoundingClientRect().top ?? innerHeight - 130;
      engineRef.current?.setInset(innerWidth > 800 ? width : 0, head + 8, innerHeight - bar + 24);
    };
    measure();
    addEventListener("resize", measure);
    return () => removeEventListener("resize", measure);
  }, [drawer, groups.length]);

  // Keyboard: the cord list can be walked without the mouse (ignored while typing in a field).
  useEffect(() => {
    const onKey = (e) => {
      if (
        /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        page !== "viewer" ||
        compare
      )
        return;
      const steps = world?.steps ?? [];
      const at = steps.findIndex((s) => s.node === selection.node);
      const go = (i) => steps[i] && selectNode(steps[i].node);
      const node = selection.node;
      const kids = node ? steps.filter((s) => s.node.userData.parent_cord_id === node.userData.cord_id) : [];
      const knots = node?.userData.knots?.length ?? 0;
      const handled = {
        " ": () => engineRef.current?.[transport.playing ? "pause" : "play"](),
        ArrowRight: () => go(Math.min(steps.length - 1, at < 0 ? 1 : at + 1)),
        ArrowLeft: () => go(Math.max(1, at < 0 ? 1 : at - 1)),
        ArrowUp: () =>
          node && node !== world.primary && selectNode(world.byId.get(node.userData.parent_cord_id) ?? world.primary),
        ArrowDown: () => kids[0] && selectNode(kids[0].node),
        "]": () => node && knots && selectNode(node, Math.min(knots - 1, (selection.knot ?? -1) + 1)),
        "[": () => node && knots && selectNode(node, Math.max(0, (selection.knot ?? 1) - 1)),
        Home: () => go(1),
        End: () => engineRef.current?.showAll(),
        Escape: () => selectNode(null, null, false),
        d: () => setDrawer((d) => !d),
        l: () => setLabelsOn((v) => !v),
        g: () => setBoxesOn((v) => !v),
      }[e.key];
      if (!handled) return;
      e.preventDefault();
      handled();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [transport.playing, selectNode, selection, world, page, compare]);

  // `#/QU_KH/group-ID` opens a record with that catalog group selected (the links from "Similar quipus").
  useEffect(() => {
    if (!world || !routeGroup) return;
    const g = groups.find((x) => String(x.source_group_id).endsWith(routeGroup));
    if (g) selectGroup(g.number);
  }, [world, routeGroup, groups, selectGroup]);

  const applySets = () => {
    if (!world) return;
    const parsed = parseSets(
      setsText,
      world.nodes.map((n) => ({ cord_id: n.userData.cord_id, label: n.userData.label })),
    );
    setSetsInfo(parsed);
    engineRef.current?.setSets(parsed.sets, setsSubs);
    if (parsed.sets.length) setMode("sets");
  };
  useEffect(() => {
    if (mode === "sets") engineRef.current?.setSets(setsInfo.sets, setsSubs);
  }, [setsSubs]);

  const total = transport.count;
  const drawn = transport.drawn;

  const options = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q ? catalog.filter((c) => label(c).toLowerCase().includes(q)) : catalog;
    return list.slice(0, 300);
  }, [catalog, search]);
  const activeKey = key;
  const activeItem = catalog.find((c) => pageKey(c.href) === activeKey);
  const title = activeItem
    ? `${activeItem.quipu_id} / ${activeItem.okr_id}${activeItem.alias ? ` · ${activeItem.alias}` : ""}`
    : key.replace("_", " / ");

  const legend = {
    recorded: "recorded Ascher colors and ranges",
    vivid: "recorded Ascher colors (contrast/saturation boosted for visibility)",
    group: `${groups.length} catalog groups, colors repeat every ${CAT.length}`,
    inferred: "imputed length, inferred knot position or interpolated attachment highlighted",
    sets: setsInfo.sets.length
      ? "cords colored by the sets written in the Sets tab"
      : "write sets in the Sets tab, then press Color sets",
  }[mode];

  const hasLabels = Boolean(world) && world.nodes.length <= 400;
  const compareGroup = compare && selection.group !== null ? groups.find((g) => g.number === selection.group) : null;

  return (
    <div className="app" data-drawer={drawer ? "open" : "closed"}>
      <canvas ref={canvasRef} className="stage-canvas" role="img" aria-label={`3D model of ${title}`} />
      <div className="vignette" aria-hidden="true" />

      {status && (
        <div className="status" role="status">
          {status}
        </div>
      )}
      {hover && world && (
        <div className="tip" style={{ left: hover.x + 14, top: hover.y + 14 }}>
          <b>Cord {hover.node.userData.label}</b>
          <span>{valueText(hover.node.userData, true)}</span>
        </div>
      )}

      <div className="hud-head">
        <header className="hud-top">
          <div className="brand">
            <h1>{title}</h1>
            <p>
              {data?.layout === "expanded" ? "Expanded layout · recorded cord order" : "Measured layout"} ·{" "}
              {world ? `${world.steps.length - 1} cords` : "…"}
            </p>
          </div>
          <div className="switcher-wrap">
            <label className="sr-only" htmlFor="catalog-search">
              Search the quipu catalog
            </label>
            <input
              id="catalog-search"
              type="search"
              placeholder="Search QU, KH or place"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <label className="sr-only" htmlFor="quipu-switcher">
              Open a quipu
            </label>
            <select id="quipu-switcher" value={activeKey} onChange={(e) => (location.hash = `#/${e.target.value}`)}>
              {!options.some((c) => pageKey(c.href) === activeKey) && <option value={activeKey}>{title}</option>}
              {options.map((c) => (
                <option key={c.href} value={pageKey(c.href)}>
                  {label(c)}
                </option>
              ))}
            </select>
            <a className="btn" href="#/huanuco">
              Compare with Huánuco
            </a>
            <button
              type="button"
              className="btn icon-only"
              aria-label={dark ? "Switch to white" : "Switch to black"}
              title={dark ? "Switch to white" : "Switch to black"}
              onClick={() => setDark((d) => !d)}
            >
              <Icon name="contrast" />
            </button>
          </div>
        </header>

        <div className="hud-row">
          <div className="hud-bar" role="toolbar" aria-label="View">
            <div className="seg">
              <label className="field select-field">
                <Icon name="palette" />
                <span className="sr-only">Color</span>
                <select value={mode} onChange={(e) => setMode(e.target.value)} aria-label="Color mode">
                  <option value="recorded">Recorded colors</option>
                  <option value="vivid">Vivid colors</option>
                  <option value="group">By group</option>
                  <option value="inferred">Inferred data</option>
                  <option value="sets">Similarity sets</option>
                </select>
              </label>
              <button
                type="button"
                className="btn"
                aria-pressed={dim}
                onClick={() => setDim((d) => !d)}
                title="Fade cords outside the selection"
              >
                <Icon name="focus" />
                Focus
              </button>
              <button
                type="button"
                className="btn"
                aria-pressed={labelsOn}
                disabled={!hasLabels}
                onClick={() => setLabelsOn((v) => !v)}
                title="Cord order and value tags (L)"
              >
                <Icon name="tag" />
                Labels
              </button>
              <button
                type="button"
                className="btn"
                aria-pressed={boxesOn}
                onClick={() => setBoxesOn((v) => !v)}
                title="Clickable catalog group boxes (G)"
              >
                <Icon name="boxes" />
                Groups
              </button>
            </div>
            <div className="seg">
              <button
                type="button"
                className="btn"
                onClick={() => engineRef.current?.fit()}
                title="Show the whole quipu"
              >
                <Icon name="fit" />
                Fit all
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => engineRef.current?.front()}
                title="Look straight at it"
              >
                <Icon name="front" />
                Front
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => engineRef.current?.oblique()}
                title="Three-quarter view"
              >
                <Icon name="cube" />
                3/4
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => engineRef.current?.wave()}
                title="Send a ripple along the hanging cords"
              >
                <Icon name="wave" />
                Wave
              </button>
            </div>
          </div>
          {groups.length > 0 && (
            <div className={`hud-groups${groups.length > 8 ? " many" : ""}`} role="toolbar" aria-label="Catalog groups">
              <span className="hud-label">Groups</span>
              <button
                type="button"
                className="group-pill"
                aria-pressed={selection.group === null}
                onClick={() => selectNode(null)}
              >
                All <small>{groups.length}</small>
              </button>
              {groups.map((g) => (
                <button
                  key={g.number}
                  type="button"
                  className="group-pill"
                  aria-pressed={selection.group === g.number}
                  style={{ "--group-color": CAT[(g.number - 1) % CAT.length] }}
                  title={`Catalog group ${g.source_group_id} · ${g.size} pendants · ${g.subs} subsidiaries`}
                  onClick={() => selectGroup(g.number)}
                >
                  <i aria-hidden="true" />G{g.number} <small>{g.size}</small>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="hud-nav">
        <div className="seg vertical" role="group" aria-label="Zoom">
          <button
            type="button"
            className="btn icon-only"
            aria-label="Zoom in"
            onClick={() => engineRef.current?.zoom(0.8)}
          >
            <Icon name="plus" />
          </button>
          <button
            type="button"
            className="btn icon-only"
            aria-label="Zoom out"
            onClick={() => engineRef.current?.zoom(1.25)}
          >
            <Icon name="minus" />
          </button>
        </div>
        <div className="nav-pad" role="group" aria-label="Move the camera up, down, left, right">
          <button
            type="button"
            className="btn icon-only np-up"
            aria-label="Move up"
            onClick={() => engineRef.current?.pan(0, 1)}
          >
            <Icon name="up" />
          </button>
          <button
            type="button"
            className="btn icon-only np-left"
            aria-label="Move left"
            onClick={() => engineRef.current?.pan(-1, 0)}
          >
            <Icon name="left" />
          </button>
          <button
            type="button"
            className="btn icon-only np-right"
            aria-label="Move right"
            onClick={() => engineRef.current?.pan(1, 0)}
          >
            <Icon name="right" />
          </button>
          <button
            type="button"
            className="btn icon-only np-down"
            aria-label="Move down"
            onClick={() => engineRef.current?.pan(0, -1)}
          >
            <Icon name="down" />
          </button>
        </div>
      </div>

      <div className="hud-transport transport" role="group" aria-label="Drawing sequence">
        <div className="seg buttons">
          <button
            type="button"
            className="btn icon-only"
            aria-label="Start over"
            title="Start over"
            disabled={drawn <= 0}
            onClick={() => engineRef.current?.reset()}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 5h2v14H6zM20 5v14L9 12z" />
            </svg>
          </button>
          <button
            type="button"
            className="btn icon-only"
            aria-label="Previous cord"
            title="Previous cord"
            disabled={drawn <= 0}
            onClick={() => engineRef.current?.stepBack()}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M17 5v14L6 12z" />
            </svg>
          </button>
          <button
            type="button"
            className="btn icon-only primary"
            aria-label={transport.playing ? "Pause" : "Play"}
            title="Play or pause (Space)"
            onClick={() => (transport.playing ? engineRef.current?.pause() : engineRef.current?.play())}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d={transport.playing ? "M6 5h4v14H6zM14 5h4v14h-4z" : "M7 5v14l11-7z"} />
            </svg>
          </button>
          <button
            type="button"
            className="btn icon-only"
            aria-label="Next cord"
            title="Next cord"
            disabled={drawn >= total}
            onClick={() => engineRef.current?.stepForward()}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M7 5v14l11-7zM17 5h2v14h-2z" />
            </svg>
          </button>
          <button
            type="button"
            className="btn icon-only"
            aria-label="Show all"
            title="Show all (End)"
            disabled={drawn >= total}
            onClick={() => engineRef.current?.showAll()}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M3 5v14l8-7zM11 5v14l8-7zM19 5h2v14h-2z" />
            </svg>
          </button>
        </div>
        <input
          type="range"
          min="0"
          max={Math.max(total, 1)}
          step="1"
          value={drawn}
          onChange={(e) => engineRef.current?.seek(+e.target.value)}
          aria-label="Cords drawn"
        />
        <span className="count" aria-hidden="true">
          {drawn} / {total}
        </span>
        <label className="field select-field compact">
          <span className="sr-only">Speed</span>
          <select value={speed} onChange={(e) => setSpeed(+e.target.value)} aria-label="Drawing speed">
            {[0.5, 1, 2, 4].map((s) => (
              <option key={s} value={s}>
                {s}×
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="hud-legend">
        {selection.node || selection.group !== null ? (
          legend
        ) : (
          <>
            <b>Click</b> a cord or a group · <b>drag</b> to move · <b>scroll</b> to zoom · <b>right-drag</b> to rotate ·{" "}
            <b>Space</b> plays
          </>
        )}
      </p>

      <button
        type="button"
        className="drawer-toggle"
        aria-expanded={drawer}
        onClick={() => setDrawer((d) => !d)}
        title="Data panel (D)"
      >
        <Icon name={drawer ? "close" : "data"} size={15} />
        <span>{drawer ? "Close" : "Data"}</span>
      </button>
      <aside className="drawer" aria-label="Record data" aria-hidden={!drawer}>
        <div className="drawer-tabs" role="tablist">
          {[
            ["record", "Record"],
            ["similar", "Similar"],
            ["cords", `Cords${world ? ` · ${world.steps.length - 1}` : ""}`],
            ["sets", "Sets"],
          ].map(([id, text]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>
              {text}
            </button>
          ))}
        </div>
        <div className="drawer-body">
          {tab === "record" && (
            <RecordPanel world={world} selection={selection} groups={groups} onSelect={selectNode} />
          )}
          {tab === "similar" && data && (
            <SimilarPanel
              data={data}
              group={selection.group}
              metric={metric}
              setMetric={setMetric}
              onCompare={(neighbors, index) => setCompare({ neighbors, index })}
            />
          )}
          {tab === "cords" && (
            <section className="panel structure" aria-labelledby="structure-title">
              <h2 id="structure-title" className="eyebrow">
                Cords in reading order
              </h2>
              <ol className="cord-list">
                {world?.steps.map((s) => {
                  const u = s.node.userData;
                  const isPrimary = s.node === world.primary;
                  const isRoot = isPrimary || !world.byId.has(u.parent_cord_id);
                  return (
                    <li key={s.id} className={isRoot ? "" : "sub-cord"}>
                      <button
                        type="button"
                        aria-current={selection.node === s.node ? "true" : undefined}
                        onClick={() => selectNode(s.node)}
                      >
                        <span>{isPrimary ? "—" : u.label}</span>
                        <span className="kind">{isPrimary ? "Primary cord" : kindOf(u, world.byId)}</span>
                        <span>{isPrimary ? "" : valueText(u)}</span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </section>
          )}
          {tab === "sets" && (
            <section className="panel sets">
              <h2 className="eyebrow">Similarity sets</h2>
              <p className="foot">
                One set per line: <code>Name: cords</code>. Use cord orders, ranges and subsidiary labels, e.g.{" "}
                <code>Block A: 1-6, 9</code> or <code>Pair: 2.1, 9.1</code>.
              </p>
              <textarea
                value={setsText}
                onChange={(e) => setSetsText(e.target.value)}
                spellCheck="false"
                aria-label="Similarity sets"
                placeholder={"Block A: 1-6\nBlock B: 8-13\nPair: 2.1, 9.1"}
              />
              <div className="row">
                <button type="button" className="btn solid" onClick={applySets} disabled={!world}>
                  Color sets
                </button>
                <label className="check">
                  <input type="checkbox" checked={setsSubs} onChange={(e) => setSetsSubs(e.target.checked)} /> include
                  subsidiaries
                </label>
              </div>
              {setsInfo.unknown.length > 0 && (
                <p className="warn">Not found in this record: {[...new Set(setsInfo.unknown)].join(", ")}</p>
              )}
              {setsInfo.sets.length > 0 && (
                <ul className="set-legend">
                  {setsInfo.sets.map((s) => (
                    <li key={s.name}>
                      <i style={{ background: s.color }} /> {s.name} <small>{s.ids.size} cords</small>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
          <details className="keys">
            <summary>Keyboard</summary>
            <dl>
              {KEYS.map(([k, what]) => (
                <div key={k}>
                  <dt>
                    <kbd>{k}</kbd>
                  </dt>
                  <dd>{what}</dd>
                </div>
              ))}
            </dl>
          </details>
        </div>
      </aside>

      {compareGroup && world && (
        <CompareOverlay
          quipuKey={key}
          group={compareGroup}
          values={compareGroup.cord_ids.map((id) => world.byId.get(id)?.userData.value ?? null)}
          neighbors={compare.neighbors}
          index={compare.index}
          setIndex={(index) => setCompare((c) => ({ ...c, index }))}
          dark={dark}
          onClose={() => setCompare(null)}
        />
      )}
      {page === "huanuco" && <HuanucoView dark={dark} onToggleTheme={() => setDark((d) => !d)} />}
    </div>
  );
}
