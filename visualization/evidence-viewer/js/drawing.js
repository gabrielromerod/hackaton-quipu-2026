// Draws a record's level-one cords in recorded order, grouped. Shared by modules that need several drawings.
import { el, svg, swatches } from "./lib.js";

const valueLabel = (cord) =>
  cord.total_value !== null ? String(cord.total_value) : cord.value_status === "no_knots" ? "–" : "?";

export function renderCords(record, { highlighted = null, onPick = null } = {}) {
  const byId = new Map(record.cords.map((cord) => [cord.cord_id, cord]));
  const step = 22;
  const cordWidth = 12;
  const top = 46;
  const height = 110;
  const gap = 18;
  const pad = 14;
  let x = pad;
  const bands = svg("g");
  const cords = svg("g");
  record.groups.forEach((group, index) => {
    const start = x;
    bands.append(
      svg("rect", {
        class: index % 2 ? "band alt" : "band",
        x: start - 6,
        y: 4,
        width: group.cord_ids.length * step + 6,
        height: top + height + 64,
      }),
      svg("text", { x: start, y: 20, class: "glabel" }, `G${group.number}`),
      svg("text", { x: start, y: 34, class: "gsum" }, group.total === null ? "incompleto" : `= ${group.total}`),
    );
    for (const id of group.cord_ids) {
      const cord = byId.get(id);
      const colors = swatches(cord.color_pattern);
      const state = highlighted ? (highlighted.has(id) ? "sel" : "dim") : "";
      const node = svg("g", { class: `cordg ${state}`.trim() });
      node.append(
        svg(
          "title",
          {},
          `Orden ${cord.recorded_order} · ${cord.color_pattern ?? "sin color registrado"} · valor ${valueLabel(cord)}`,
        ),
      );
      node.append(
        svg("rect", { class: "cord", x, y: top, width: cordWidth, height, rx: 5, fill: colors[0] ?? "#ececec" }),
      );
      if (colors[1])
        node.append(
          svg("rect", {
            x: x + cordWidth / 2,
            y: top + 1,
            width: cordWidth / 2 - 1,
            height: height - 2,
            fill: colors[1],
            "pointer-events": "none",
          }),
        );
      const ty = top + height + 10;
      node.append(
        cord.total_value === null && cord.value_status !== "no_knots"
          ? svg("text", { x: x + 2, y: ty + 12, class: "qmark" }, "?")
          : svg("text", { x: x + 4, y: ty, transform: `rotate(90 ${x + 4} ${ty})` }, valueLabel(cord)),
      );
      if (onPick) node.onclick = () => onPick(cord);
      cords.append(node);
      x += step;
    }
    x += gap;
  });
  const chart = svg("svg", {
    width: x + pad,
    height: top + height + 72,
    role: "img",
    "aria-label": `Cuerdas de ${record.quipu_id}`,
  });
  chart.append(bands, cords);
  return el("div", { class: "drawing" }, chart);
}
