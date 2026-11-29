import CordsPanel from "../panels/CordsPanel.jsx";
import KeysHelp from "../panels/KeysHelp.jsx";
import RecordPanel from "../panels/RecordPanel.jsx";
import SetsPanel from "../panels/SetsPanel.jsx";
import SimilarPanel from "../panels/SimilarPanel.jsx";
import Icon from "../common/Icon.jsx";

// The data on the right: a tab on the edge opens it, and four tabs choose what it shows.
export default function Drawer({
  drawer,
  data,
  world,
  groups,
  selection,
  onSelect,
  metric,
  setMetric,
  onCompare,
  sets,
}) {
  const tabs = [
    ["record", "Record"],
    ["similar", "Similar"],
    ["cords", `Cords${world ? ` · ${world.steps.length - 1}` : ""}`],
    ["sets", "Sets"],
  ];
  return (
    <>
      <button
        type="button"
        className="drawer-toggle"
        aria-expanded={drawer.open}
        onClick={drawer.toggle}
        title="Data panel (D)"
      >
        <Icon name={drawer.open ? "close" : "data"} size={15} />
        <span>{drawer.open ? "Close" : "Data"}</span>
      </button>
      <aside className="drawer" aria-label="Record data" aria-hidden={!drawer.open}>
        <div className="drawer-tabs" role="tablist">
          {tabs.map(([id, text]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={drawer.tab === id}
              onClick={() => drawer.setTab(id)}
            >
              {text}
            </button>
          ))}
        </div>
        <div className="drawer-body">
          {drawer.tab === "record" && (
            <RecordPanel world={world} selection={selection} groups={groups} onSelect={onSelect} />
          )}
          {drawer.tab === "similar" && data && (
            <SimilarPanel
              data={data}
              group={selection.group}
              metric={metric}
              setMetric={setMetric}
              onCompare={onCompare}
            />
          )}
          {drawer.tab === "cords" && <CordsPanel world={world} selected={selection.node} onSelect={onSelect} />}
          {drawer.tab === "sets" && <SetsPanel sets={sets} canApply={Boolean(world)} />}
          <KeysHelp />
        </div>
      </aside>
    </>
  );
}
