import { useEffect, useMemo, useRef, useState } from "react";
import { valueText } from "../../domain/cords.js";
import CompareOverlay from "../pages/CompareOverlay.jsx";
import { useCatalog } from "../hooks/useCatalog.js";
import { useDrawer } from "../hooks/useDrawer.js";
import { useKeyboard } from "../hooks/useKeyboard.js";
import { useRecord } from "../hooks/useRecord.js";
import { useScene } from "../hooks/useScene.js";
import { useSceneSettings, useStageInsets } from "../hooks/useSceneSettings.js";
import { useSelection } from "../hooks/useSelection.js";
import { useSets } from "../hooks/useSets.js";
import { useWorld } from "../hooks/useWorld.js";
import Drawer from "./Drawer.jsx";
import GroupStrip from "./GroupStrip.jsx";
import Header from "./Header.jsx";
import NavPad from "./NavPad.jsx";
import { HoverTip, Legend, StageStatus } from "./Overlays.jsx";
import Toolbar from "./Toolbar.jsx";
import Transport from "./Transport.jsx";

const NO_GROUPS = [];
const IDLE_TRANSPORT = { drawn: 0, playing: false, count: 0 };

// A quipu on a full-screen stage with the controls floating over it. This component only wires hooks to components:
// the record (useRecord), the 3D scene (useScene, useWorld), the selection (useSelection) and the view settings.
export default function ViewerPage({ route, dark, onToggleTheme }) {
  const { key, group: routeGroup, page } = route;
  const canvasRef = useRef(null);
  const handlers = useRef({});
  const hoverNode = useRef(null);
  const [transport, setTransport] = useState(IDLE_TRANSPORT);
  const [hover, setHover] = useState(null);
  const [compare, setCompare] = useState(null); // { neighbors, index } while the side-by-side view is open
  const [view, setView] = useState({ mode: "recorded", dim: true, labels: false, speed: 2, metric: "combined" });
  const drawer = useDrawer();

  // One setter per view setting, created once so hooks that depend on them do not re-run on every render.
  const setters = useMemo(() => {
    const patch = (name) => (value) =>
      setView((v) => ({ ...v, [name]: typeof value === "function" ? value(v[name]) : value }));
    return {
      setMode: patch("mode"),
      setDim: patch("dim"),
      setLabels: patch("labels"),
      setSpeed: patch("speed"),
      setMetric: patch("metric"),
    };
  }, []);

  const scene = useScene(canvasRef, handlers);
  const { data, error } = useRecord(key);
  const { world, status } = useWorld(scene, { data, error, atGroup: Boolean(routeGroup) });
  const groups = data?.groups ?? NO_GROUPS;
  const { selection, selectNode, selectGroup } = useSelection(scene, world, groups, drawer);
  const sets = useSets(scene, world, { mode: view.mode, setMode: setters.setMode });
  const catalog = useCatalog(key);

  handlers.current = {
    pick: (node) => selectNode(node, null, Boolean(node)),
    pickGroup: selectGroup,
    hover: (node) => {
      hoverNode.current = node;
      if (!node) setHover(null);
    },
    hoverMove: (x, y) => hoverNode.current && setHover({ node: hoverNode.current, x, y }),
    transport: setTransport,
  };

  useSceneSettings(scene, world, { ...view, dark });
  useStageInsets(scene, drawer.open, groups.length);

  // A new record starts with the drawer closed and no comparison open.
  useEffect(() => {
    drawer.close();
    setCompare(null);
  }, [key]);

  // `#/QU_KH/group-ID` opens a record with that catalog group selected (the links from "Similar quipus").
  useEffect(() => {
    if (!world || !routeGroup) return;
    const group = groups.find((g) => String(g.source_group_id).endsWith(routeGroup));
    if (group) selectGroup(group.number);
  }, [world, routeGroup, groups, selectGroup]);

  const keyState = {
    steps: world?.steps ?? [],
    selected: selection.node,
    knot: selection.knot,
    primary: world?.primary,
    byId: world?.byId,
  };
  const run = (command) =>
    ({
      "toggle-play": () => (transport.playing ? scene.pause() : scene.play()),
      select: () => selectNode(command.node, command.knot),
      "show-all": () => scene.showAll(),
      clear: () => selectNode(null, null, false),
      "toggle-drawer": () => drawer.toggle(),
      "toggle-labels": () => setters.setLabels((on) => !on),
    })[command.type]();
  useKeyboard({ disabled: !world || Boolean(compare) || page !== "viewer", state: keyState, run });

  const title = catalog.active
    ? `${catalog.active.quipu_id} / ${catalog.active.okr_id}${catalog.active.alias ? ` · ${catalog.active.alias}` : ""}`
    : key.replace("_", " / ");
  const subtitle = `${data?.layout === "expanded" ? "Expanded layout · recorded cord order" : "Measured layout"} · ${world ? `${world.steps.length - 1} cords` : "…"}`;
  const compareGroup = compare && groups.find((g) => g.number === selection.group);

  return (
    <>
      <div className="app" data-drawer={drawer.open ? "open" : "closed"}>
        <canvas ref={canvasRef} className="stage-canvas" role="img" aria-label={`3D model of ${title}`} />
        <div className="vignette" aria-hidden="true" />
        <StageStatus message={status} />
        {world && <HoverTip hover={hover} />}

        <div className="hud-head">
          <Header
            title={title}
            subtitle={subtitle}
            catalog={catalog}
            activeKey={key}
            dark={dark}
            onToggleTheme={onToggleTheme}
          />
          <div className="hud-row">
            <Toolbar
              scene={scene}
              view={{ ...view, ...setters }}
              canLabel={Boolean(world) && world.nodes.length <= 400}
            />
            <GroupStrip
              groups={groups}
              selected={selection.group}
              onAll={() => selectNode(null)}
              onGroup={selectGroup}
            />
          </div>
        </div>

        <NavPad scene={scene} />
        <Transport scene={scene} state={transport} speed={view.speed} setSpeed={setters.setSpeed} />
        <Legend
          mode={view.mode}
          selected={Boolean(selection.node) || selection.group !== null}
          hasSets={sets.info.sets.length > 0}
        />

        <Drawer
          drawer={drawer}
          data={data}
          world={world}
          groups={groups}
          selection={selection}
          onSelect={selectNode}
          metric={view.metric}
          setMetric={setters.setMetric}
          onCompare={(neighbors, index) => setCompare({ neighbors, index })}
          sets={sets}
        />
      </div>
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
    </>
  );
}
