import { PLACES, SIDES, kindOf, knotShort, knotTitle, valueText } from "../../domain/cords.js";
import { VARIABLE_SHORT_LABELS } from "../../domain/huanucoRanking.js";
import { childrenOf } from "../../domain/selection.js";
import { Card, Chip, Facts, mono } from "../common/Facts.jsx";
import ColorDetails from "./ColorDetails.jsx";

const driverNames = (keys) => keys.map((k) => VARIABLE_SHORT_LABELS[k] || k).join(", ");

function HuanucoSummary({ huanuco, activeKey }) {
  if (!huanuco) return null;
  const g = huanuco.gates || {};
  return (
    <Card
      eyebrow="Huánuco Level 1 (explainable)"
      title={huanuco.rank != null ? `Rank #${huanuco.rank} · ${Number(huanuco.S_f).toFixed(3)}` : "Excluded by C1"}
    >
      <Facts
        rows={[
          ["Similarity", `${Number(huanuco.S_f).toFixed(4)} (${huanuco.n_missing ?? 0} missing vars)`],
          ["Data quality", g.C1_evaluable ? (g.C1_fuerte ? "Strong (≥80% values)" : "Evaluable (≥50%)") : "Excluded"],
          ["Accounting", g.C3_contable ? "Benford consistent (≥0.6)" : "Non-Benford"],
          ["Data note", g.C2_advertencia || false],
          ["Strongest", huanuco.suman?.length ? driverNames(huanuco.suman) : false],
          ["Weakest", huanuco.restan?.length ? driverNames(huanuco.restan) : false],
        ]}
      />
      <div className="links">
        <a className="sim-open" href={activeKey ? `#/huanuco/${activeKey}` : "#/huanuco"}>
          Compare with Huánuco →
        </a>
      </div>
    </Card>
  );
}

export function EmptyRecord({ huanuco, activeKey }) {
  return (
    <>
      <HuanucoSummary huanuco={huanuco} activeKey={activeKey} />
      <Card eyebrow="Record" title="Select a cord or knot">
        <p className="foot">
          Click it in the model or pick it from the cord list. The panel shows what the source records, where each
          number comes from, and how the element relates to the rest of the quipu.
        </p>
      </Card>
    </>
  );
}

export function GroupRecord({ group, world }) {
  const missing = group.cord_ids
    .map((id) => world.byId.get(id))
    .filter((c) => c && c.userData.value == null)
    .map((c) => c.userData.label);
  return (
    <Card eyebrow="Catalog group" title={`G${group.number} · ${group.source_group_id}`}>
      <Facts
        rows={[
          ["Pendants", group.size],
          ["Subsidiaries", group.subs],
          ["Pendant total", group.total?.toLocaleString("en") ?? "Unavailable"],
          ["Missing values", missing.length > 0 && `${missing.length} · ${missing.join(", ")}`],
          [
            "Known values sum",
            missing.length > 0 && group.observed_sum != null && group.observed_sum.toLocaleString("en"),
          ],
        ]}
      />
    </Card>
  );
}

export function PrimaryRecord({ cord, groups, huanuco, activeKey }) {
  const recorded = cord.length_source === "recorded";
  return (
    <>
      <HuanucoSummary huanuco={huanuco} activeKey={activeKey} />
      <Card eyebrow="Primary cord" title="Primary cord">
        <Facts
          rows={[
            [
              "Length",
              <>
                {cord.length_cm} cm <Chip source={recorded ? "recorded" : "missing"} />
                {recorded ? "" : " (drawn to span the groups)"}
              </>,
            ],
            ["Color", <ColorDetails cord={cord} />],
            ["Ply", cord.twist || "not recorded"],
            ["Groups", groups.length],
          ]}
        />
      </Card>
    </>
  );
}

export function KnotRecord({ node, knot, onSelect }) {
  const cord = node.userData;
  const k = cord.knots[knot];
  const place = k.place == null ? "not given by the record" : PLACES[k.place] || `10^${k.place}`;
  return (
    <Card eyebrow={`Knot ${knot + 1} of ${cord.knots.length} on cord ${cord.label}`} title={knotTitle(k)}>
      <Facts
        rows={[
          ["Counts", `${k.value_type ?? "?"} toward the cord value (${valueText(cord, true)})`],
          ["Place", place],
          [
            "Position",
            k.position_cm === null ? (
              "not recorded (not drawn)"
            ) : (
              <>
                {k.position_cm} cm from the attachment <Chip source={k.position_source} />
              </>
            ),
          ],
          ["Direction", k.direction || "not recorded"],
          ["Axis", k.axis || "not recorded"],
        ]}
      />
      <div className="links">
        {knot > 0 && <button onClick={() => onSelect(node, knot - 1)}>← knot {knot}</button>}
        <button onClick={() => onSelect(node, null)}>↑ cord {cord.label}</button>
        {knot < cord.knots.length - 1 && <button onClick={() => onSelect(node, knot + 1)}>knot {knot + 2} →</button>}
      </div>
      <p className="foot">
        Source knot {mono(k.knot_id ?? "?")} on cord {mono(cord.cord_id)}.
      </p>
    </Card>
  );
}

const sumNote = ({ equals_value }) =>
  equals_value === null ? "" : equals_value ? " (equals the value)" : " (differs from the value)";

function Relations({ node, world, onSelect }) {
  const { steps, byId, primary } = world;
  const at = steps.findIndex((s) => s.node === node);
  const parent = byId.get(node.userData.parent_cord_id);
  const link = (target, text) => (
    <button key={text} onClick={() => onSelect(target, null)}>
      {text}
    </button>
  );
  return (
    <div className="links">
      {at > 1 && link(steps[at - 1].node, `← ${steps[at - 1].node.userData.label}`)}
      {parent ? link(parent, `↑ parent ${parent.userData.label}`) : link(primary, "↑ primary cord")}
      {childrenOf(node, steps).map((kid) => link(kid, `↓ ${kid.userData.label}`))}
      {at < steps.length - 1 && link(steps[at + 1].node, `${steps[at + 1].node.userData.label} →`)}
    </div>
  );
}

export function CordRecord({ node, world, onSelect }) {
  const c = node.userData;
  const attachment = c.attachment || {};
  const end = c.termination;
  const at = world.steps.findIndex((s) => s.node === node);
  return (
    <Card eyebrow={kindOf(c, world.byId)} title={`Cord ${c.label}${c.direction === "up" ? " · points up" : ""}`}>
      <Facts
        rows={[
          [
            "Value",
            <>
              {valueText(c, true)}
              {end?.length_is_minimum && <span className="chip w">may be incomplete</span>}
            </>,
          ],
          [
            "Knots",
            c.knots?.length ? (
              <div className="links">
                {c.knots.map((k, i) => (
                  <button key={i} title={knotTitle(k)} onClick={() => onSelect(node, i)}>
                    {knotShort(k)}
                  </button>
                ))}
              </div>
            ) : (
              "none recorded"
            ),
          ],
          ["Color", <ColorDetails cord={c} />],
          [
            "Attached",
            <>
              {attachment.position_cm} cm <Chip source={attachment.position_source} />
              <br />
              side: {SIDES[attachment.side] || attachment.side || "not recorded"}
            </>,
          ],
          [
            "Length",
            <>
              {c.length_cm} cm <Chip source={c.length_source} />
              {end && (
                <>
                  <br />
                  end: {end.label || end.code}
                  {end.length_is_minimum ? " — the recorded length is a minimum" : ""}
                </>
              )}
            </>,
          ],
          ["Ply", c.twist || "not recorded"],
          ["Subsidiaries sum", c.sum_check && `${c.sum_check.children_sum ?? "not evaluable"}${sumNote(c.sum_check)}`],
        ]}
      />
      <h3>Relations</h3>
      <Relations node={node} world={world} onSelect={onSelect} />
      <p className="foot">
        Source cord {mono(c.cord_id)} · group {c.group_id ?? "none"} · recorded order {c.order ?? "?"} · part {at} of{" "}
        {world.steps.length - 1} in reading order
      </p>
    </Card>
  );
}
