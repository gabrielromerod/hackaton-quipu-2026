import { PLACES, SIDES, SRC, kindOf, knotShort, knotTitle, parseHref, valueText } from "./lib.js";

const Chip = ({ source }) => {
  const [text, kind] = SRC[source] || [source, "i"];
  return <span className={`chip ${kind}`}>{text}</span>;
};

const colorKind = {
  solid: "Solid",
  twisted: "Twisted",
  mottled: "Mottled",
  change: "Color change",
  unresolved: "Unresolved",
};

function ColorDetails({ u }) {
  if (!u.color) return "Not recorded";
  const unlocated = u.color_bands?.some((b) => b.mode === "unlocated");
  return (
    <>
      <code>{u.color}</code>
      {u.color_status === "partial" ? " · partial" : ""}
      {(u.color_intervals || []).map((iv, i) => {
        const mode = iv.text.includes(":") && iv.text.includes("-") ? "other" : iv.mode;
        return (
          <div className="color-interval" key={i}>
            <strong>{colorKind[mode] || "Unresolved"}</strong>
            {iv.range_cm ? ` · ${iv.range_cm[0]}–${iv.range_cm[1]} cm` : ""}
            {iv.component_expression ? ` · source components ${iv.component_expression}` : ""}
            <br />
            {iv.components.map((c, j) => (
              <span className="color-component" key={j}>
                <span className="swatch" style={{ background: /^#[0-9a-f]{6}$/i.test(c.hex) ? c.hex : "#808080" }} />
                {c.code}
                {c.description ? ` · ${c.description}` : ""}{" "}
              </span>
            ))}
          </div>
        );
      })}
      {unlocated && <p className="foot">Gray sections have no reliable color range.</p>}
    </>
  );
}

export function RecordPanel({ world, selection, groups, onSelect }) {
  const { node, knot, group } = selection;
  if (!world || (!node && group === null))
    return (
      <aside className="panel inspector" aria-labelledby="panel-title">
        <span className="eyebrow">Record</span>
        <h2 id="panel-title">Select a cord or knot</h2>
        <p className="foot">
          Click it in the model or pick it from the cord list. The panel shows what the source records, where each
          number comes from, and how the element relates to the rest of the quipu.
        </p>
      </aside>
    );
  const { byId, steps, primary } = world;
  if (!node) {
    const g = groups.find((x) => x.number === group);
    const cords = g.cord_ids.map((id) => byId.get(id)).filter(Boolean);
    const missing = cords.filter((c) => c.userData.value == null).map((c) => c.userData.label);
    return (
      <aside className="panel inspector" aria-labelledby="panel-title">
        <span className="eyebrow">Catalog group</span>
        <h2 id="panel-title">
          G{g.number} · {g.source_group_id}
        </h2>
        <dl>
          <dt>Pendants</dt>
          <dd>{g.size}</dd>
          <dt>Subsidiaries</dt>
          <dd>{g.subs}</dd>
          <dt>Pendant total</dt>
          <dd>{g.total?.toLocaleString("en") ?? "Unavailable"}</dd>
          {missing.length > 0 && (
            <>
              <dt>Missing values</dt>
              <dd>
                {missing.length} · {missing.join(", ")}
              </dd>
            </>
          )}
          {missing.length > 0 && g.observed_sum != null && (
            <>
              <dt>Known values sum</dt>
              <dd>{g.observed_sum.toLocaleString("en")}</dd>
            </>
          )}
        </dl>
      </aside>
    );
  }
  if (node === primary) {
    const u = node.userData;
    return (
      <aside className="panel inspector" aria-labelledby="panel-title">
        <span className="eyebrow">Primary cord</span>
        <h2 id="panel-title">Primary cord</h2>
        <dl>
          <dt>Length</dt>
          <dd>
            {u.length_cm} cm <Chip source={u.length_source === "recorded" ? "recorded" : "missing"} />
            {u.length_source === "recorded" ? "" : " (drawn to span the groups)"}
          </dd>
          <dt>Color</dt>
          <dd>
            <ColorDetails u={u} />
          </dd>
          <dt>Ply</dt>
          <dd>{u.twist || "not recorded"}</dd>
          <dt>Groups</dt>
          <dd>{groups.length}</dd>
        </dl>
      </aside>
    );
  }
  const c = node.userData;
  const a = c.attachment || {};
  const term = c.termination;
  const i = steps.findIndex((s) => s.node === node);
  const parent = byId.get(c.parent_cord_id);
  const kids = steps.filter((s) => s.node.userData.parent_cord_id === c.cord_id).map((s) => s.node);

  if (knot !== null && c.knots?.[knot]) {
    const k = c.knots[knot];
    const place = k.place == null ? "not given by the record" : PLACES[k.place] || `10^${k.place}`;
    return (
      <aside className="panel inspector" aria-labelledby="panel-title">
        <span className="eyebrow">
          Knot {knot + 1} of {c.knots.length} on cord {c.label}
        </span>
        <h2 id="panel-title">{knotTitle(k)}</h2>
        <dl>
          <dt>Counts</dt>
          <dd>
            {k.value_type ?? "?"} toward the cord value ({valueText(c, true)})
          </dd>
          <dt>Place</dt>
          <dd>{place}</dd>
          <dt>Position</dt>
          <dd>
            {k.position_cm === null ? (
              "not recorded (not drawn)"
            ) : (
              <>
                {k.position_cm} cm from the attachment <Chip source={k.position_source} />
              </>
            )}
          </dd>
          <dt>Direction</dt>
          <dd>{k.direction || "not recorded"}</dd>
          <dt>Axis</dt>
          <dd>{k.axis || "not recorded"}</dd>
        </dl>
        <div className="links">
          {knot > 0 && <button onClick={() => onSelect(node, knot - 1)}>← knot {knot}</button>}
          <button onClick={() => onSelect(node, null)}>↑ cord {c.label}</button>
          {knot < c.knots.length - 1 && <button onClick={() => onSelect(node, knot + 1)}>knot {knot + 2} →</button>}
        </div>
        <p className="foot">
          Source knot <span style={{ fontFamily: "var(--f-mono)" }}>{k.knot_id ?? "?"}</span> on cord{" "}
          <span style={{ fontFamily: "var(--f-mono)" }}>{c.cord_id}</span>.
        </p>
      </aside>
    );
  }

  const link = (target, text) => (
    <button key={text} onClick={() => onSelect(target, null)}>
      {text}
    </button>
  );
  return (
    <aside className="panel inspector" aria-labelledby="panel-title">
      <span className="eyebrow">{kindOf(c, byId)}</span>
      <h2 id="panel-title">
        Cord {c.label}
        {c.direction === "up" ? " · points up" : ""}
      </h2>
      <dl>
        <dt>Value</dt>
        <dd>
          {valueText(c, true)}
          {term?.length_is_minimum && <span className="chip w">may be incomplete</span>}
        </dd>
        <dt>Knots</dt>
        <dd>
          {c.knots?.length ? (
            <div className="links">
              {c.knots.map((k, ki) => (
                <button key={ki} title={knotTitle(k)} onClick={() => onSelect(node, ki)}>
                  {knotShort(k)}
                </button>
              ))}
            </div>
          ) : (
            "none recorded"
          )}
        </dd>
        <dt>Color</dt>
        <dd>
          <ColorDetails u={c} />
        </dd>
        <dt>Attached</dt>
        <dd>
          {a.position_cm} cm <Chip source={a.position_source} />
          <br />
          side: {SIDES[a.side] || a.side || "not recorded"}
        </dd>
        <dt>Length</dt>
        <dd>
          {c.length_cm} cm <Chip source={c.length_source} />
          {term && (
            <>
              <br />
              end: {term.label || term.code}
              {term.length_is_minimum ? " — the recorded length is a minimum" : ""}
            </>
          )}
        </dd>
        <dt>Ply</dt>
        <dd>{c.twist || "not recorded"}</dd>
        {c.sum_check && (
          <>
            <dt>Subsidiaries sum</dt>
            <dd>
              {c.sum_check.children_sum ?? "not evaluable"}
              {c.sum_check.equals_value === null
                ? ""
                : c.sum_check.equals_value
                  ? " (equals the value)"
                  : " (differs from the value)"}
            </dd>
          </>
        )}
      </dl>
      <h3>Relations</h3>
      <div className="links">
        {i > 1 && link(steps[i - 1].node, "← " + steps[i - 1].node.userData.label)}
        {parent ? link(parent, "↑ parent " + parent.userData.label) : link(primary, "↑ primary cord")}
        {kids.map((k) => link(k, "↓ " + k.userData.label))}
        {i < steps.length - 1 && link(steps[i + 1].node, steps[i + 1].node.userData.label + " →")}
      </div>
      <p className="foot">
        Source cord <span style={{ fontFamily: "var(--f-mono)" }}>{c.cord_id}</span> · group {c.group_id ?? "none"} ·
        recorded order {c.order ?? "?"} · part {i} of {steps.length - 1} in reading order
      </p>
    </aside>
  );
}

const METRICS = [
  ["combined", "Overall"],
  ["knots", "Knots"],
  ["branch", "Branches"],
  ["shape", "Shape"],
  ["color", "Color"],
];

function score(metric, h) {
  const pct = Math.max(0, Math.round((1 - (h.distance || 0)) * 100));
  if (metric === "combined")
    return pct >= 85
      ? [`★ Strong ${pct}%`, "strong"]
      : pct >= 72
        ? [`Moderate ${pct}%`, "moderate"]
        : [`Weak · ${pct}%`, ""];
  if (metric === "shape")
    return [`L2 ${h.distance}`, h.distance <= 0.05 ? "strong" : h.distance <= 0.12 ? "moderate" : ""];
  if (metric === "knots") return [`Knots ${pct}%`, pct >= 80 ? "strong" : pct >= 65 ? "moderate" : ""];
  if (metric === "branch")
    return [h.distance === 0 ? "★ Exact tree" : `Branch ${pct}%`, pct >= 80 ? "strong" : "moderate"];
  return [h.exact_color_matches === h.size ? "★ Exact 100%" : `Color ${pct}%`, pct >= 85 ? "strong" : ""];
}

export function SimilarPanel({ data, group, metric, setMetric, open, onCompare }) {
  const groups = data.groups || [];
  if (!groups.length) return null;
  const grp = groups.find((g) => g.number === group);
  let shown = metric;
  let pack = grp?.metrics?.[metric];
  let note = "";
  if (grp && !pack?.neighbors?.length && metric !== "branch") {
    const alt = ["combined", "knots", "color", "shape"].find((m) => grp.metrics?.[m]?.neighbors?.length);
    if (alt) {
      shown = alt;
      pack = grp.metrics[alt];
      note = `Showing ${alt} matches (no complete data for ${metric}).`;
    }
  }
  const neighbors = pack?.neighbors || [];
  const bestPct = neighbors.length ? Math.max(0, Math.round((1 - (neighbors[0].distance || 0)) * 100)) : 0;
  return (
    <section className="panel similar-panel" aria-labelledby="similar-title">
      <div className="row between">
        <span className="eyebrow">Similar quipus</span>
        <span className="foot">
          {grp
            ? neighbors.length
              ? `${pack.searched_objects || "?"} quipus`
              : "0 matches"
            : `${groups.length} groups`}
        </span>
      </div>
      <h2 id="similar-title">{grp ? `Groups similar to G${grp.number}` : "Select a catalog group"}</h2>
      <div className="sim-tabs" role="group" aria-label="Similarity view">
        {METRICS.map(([id, label]) => (
          <button key={id} type="button" aria-pressed={metric === id} onClick={() => setMetric(id)}>
            {label}
          </button>
        ))}
      </div>
      <div className="sim-list">
        {!grp && <p className="foot">Select a group above the model to see matching groups in other quipus.</p>}
        {grp && !neighbors.length && (
          <p className="foot">
            {data.has_similarity
              ? "No matches available for this group and metric."
              : "Similarity results are unavailable for this record."}
          </p>
        )}
        {note && <p className="foot">{note}</p>}
        {shown === "combined" && neighbors.length > 0 && bestPct < 75 && (
          <div className="sim-notice">
            <strong>No strong match in corpus (closest is {bestPct}%).</strong> This group is unusual in scale, knot
            tiers, or cord count; closest available records are shown below.
          </div>
        )}
        {neighbors.map((h) => {
          const [label, cls] = score(shown, h);
          const target = parseHref(h.href);
          const position = neighbors.indexOf(h);
          return (
            <article key={h.group_uid} className={`sim-card${cls === "strong" ? " is-strong" : ""}`}>
              <div className="sim-card-head">
                <div className="sim-card-title">
                  <strong>
                    {h.okr_id || h.quipu_id} · G{h.group_number}
                  </strong>
                  <span>
                    {h.provenance || "Provenance not recorded"} · [
                    {(h.values || []).map((v) => (v == null ? "∅" : v)).join(", ")}]
                  </span>
                </div>
                <span className={`sim-score ${cls}`}>{label}</span>
              </div>
              <div className="sim-chips">
                <span className="chip m">
                  {h.size}p · {h.total != null ? h.total.toLocaleString("en") : "∅"}
                </span>
                {h.shape_distance != null && <span className="chip m">L2 {h.shape_distance}</span>}
                {h.knot_distance != null && (
                  <span className="chip m">Knots {Math.max(0, Math.round((1 - h.knot_distance) * 100))}%</span>
                )}
                {h.branch_distance != null && (
                  <span className="chip i">Branch {Math.max(0, Math.round((1 - h.branch_distance) * 100))}%</span>
                )}
                {h.total_ratio != null && <span className="chip i">{h.total_ratio}×</span>}
                {onCompare && (
                  <button type="button" className="sim-compare" onClick={() => onCompare(neighbors, position)}>
                    Compare side by side
                  </button>
                )}
                {target && (
                  <a
                    className="sim-open"
                    href={`#/${target.key}${target.group ? `/group-${target.group}` : ""}`}
                    onClick={() => open?.(target)}
                  >
                    Open 3D →
                  </a>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
