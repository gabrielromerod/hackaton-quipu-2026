import {
  LABEL,
  el,
  featureText,
  loadRecord,
  nf,
  pct,
  picker,
  recordName,
  setInk,
  settings,
  state,
  svg,
  swatches,
} from "./lib.js";

const valueLabel = (cord) =>
  cord.total_value !== null ? String(cord.total_value) : cord.value_status === "no_knots" ? "–" : "?";

export async function mount(container, key) {
  key ||= state.manifest.default_record;
  const record = await loadRecord(key);
  const view = { selected: record.evidence.findIndex((e) => e.status === "match"), filter: "all", picked: null };
  if (view.selected < 0) view.selected = null;

  const evidenceList = el("ul", { class: "evidence" });
  const drawing = el("div", { class: "drawing", tabindex: "0" });
  const detail = el(
    "div",
    { class: "detail", "aria-live": "polite" },
    el("p", { class: "muted" }, "Pulsa una cuerda del dibujo para ver su registro de origen."),
  );
  const segment = el(
    "div",
    { class: "seg", role: "group", "aria-label": "Filtrar evidencia" },
    [
      ["all", "Todo"],
      ["match", "Coincidencias"],
      ["incomplete", "Incompletas"],
    ].map(([id, text]) => {
      const button = el("button", { type: "button", "data-filter": id }, text);
      button.onclick = () => {
        view.filter = id;
        drawEvidence();
      };
      return button;
    }),
  );

  const inkToggle = el(
    "div",
    { class: "seg", role: "group", "aria-label": "Aspecto de las cuerdas" },
    [
      [true, "Tinta"],
      [false, "Color real"],
    ].map(([value, text]) => {
      const button = el("button", { type: "button" }, text);
      button.setAttribute("aria-pressed", String(settings.ink === value));
      button.onclick = () => {
        setInk(value);
        for (const b of inkToggle.children) b.setAttribute("aria-pressed", String(b === button));
        drawCords();
        if (view.pickedCord) drawDetail(view.pickedCord);
      };
      return button;
    }),
  );

  function drawEvidence() {
    for (const button of segment.children)
      button.setAttribute("aria-pressed", String(button.dataset.filter === view.filter));
    const items = record.evidence
      .map((item, index) => ({ item, index }))
      .filter(
        ({ item }) =>
          view.filter === "all" ||
          (view.filter === "match" ? item.status === "match" : item.status.includes("incomplete")),
      );
    evidenceList.replaceChildren(
      ...(items.length
        ? items.slice(0, 200).map(({ item, index }) => {
            const groups = item.group_indexes.map((g) => `G${record.groups[g].number}`).join(" + ");
            const note =
              item.status === "match"
                ? item.rule === "pair"
                  ? `${nf(item.totals[0])} y ${nf(item.totals[1])}; el primer grupo aporta ${pct(item.first_share, 2)}`
                  : `estado ${nf(item.state_total)}, local ${nf(item.local_total)}`
                : item.missing_cord_ids.length
                  ? `${item.missing_cord_ids.length} valor(es) sin registrar`
                  : "No evaluado";
            const button = el(
              "button",
              { type: "button", "aria-pressed": String(view.selected === index) },
              el("span", { class: `badge ${item.status}` }, LABEL.window[item.status] ?? item.status),
              el("span", { class: "rule" }, `${LABEL.rule[item.rule] ?? item.rule} · ${groups}`),
              el("span", { class: "note" }, note),
            );
            button.onclick = () => {
              view.selected = view.selected === index ? null : index;
              drawEvidence();
              drawCords();
            };
            return el("li", {}, button);
          })
        : [el("li", { class: "empty-note" }, "Este quipu no tiene ventanas de este tipo.")]),
    );
  }

  function drawCords() {
    const highlighted = view.selected === null ? null : new Set(record.evidence[view.selected].cord_ids);
    const byId = new Map(record.cords.map((cord) => [cord.cord_id, cord]));
    const step = 22,
      cordWidth = 12,
      top = 46,
      height = 120,
      gap = 18,
      pad = 14;
    let x = pad;
    const bands = svg("g");
    const cords = svg("g");
    record.groups.forEach((group, index) => {
      const start = x;
      const issue = group.issues.length > 0;
      bands.append(
        svg("rect", {
          class: index % 2 ? "band alt" : "band",
          x: start - 6,
          y: 4,
          width: group.cord_ids.length * step + 6,
          height: top + height + 64,
          rx: 6,
        }),
        svg(
          "text",
          { x: start, y: 20, class: issue ? "glabel issue" : "glabel" },
          `G${group.number}${issue ? " · revisar" : ""}`,
        ),
        svg("text", { x: start, y: 34, class: "gsum" }, group.total === null ? "incompleto" : `= ${group.total}`),
      );
      for (const id of group.cord_ids) {
        const cord = byId.get(id);
        const colors = swatches(cord.color_pattern);
        const classes = [
          "cordg",
          highlighted ? (highlighted.has(id) ? "sel" : "dim") : "",
          view.picked === id ? "picked" : "",
        ]
          .join(" ")
          .trim();
        const node = svg("g", {
          class: classes,
          tabindex: 0,
          role: "button",
          "aria-label": `Cuerda ${cord.recorded_order}, valor ${valueLabel(cord)}`,
        });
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
        const pick = () => {
          view.picked = id;
          view.pickedCord = cord;
          drawDetail(cord);
          drawCords();
        };
        node.onclick = pick;
        node.onkeydown = (event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            pick();
          }
        };
        cords.append(node);
        x += step;
      }
      x += gap;
    });
    const scroll = drawing.scrollLeft;
    const chart = svg("svg", {
      width: x + pad,
      height: top + height + 72,
      role: "img",
      "aria-label": "Cuerdas del quipu en el orden registrado",
    });
    chart.append(bands, cords);
    drawing.replaceChildren(chart);
    drawing.scrollLeft = scroll;
  }

  function drawDetail(cord) {
    const colors = swatches(cord.color_pattern);
    const color = el(
      "dd",
      {},
      [...colors].reverse().map((hex) => el("span", { class: "swatch", style: `background:${hex}` })),
      cord.color_pattern
        ? `${cord.color_pattern} · ${LABEL.color[cord.color_status] ?? cord.color_status}`
        : `sin color registrado · ${LABEL.color[cord.color_status] ?? cord.color_status}`,
    );
    const rows = [
      ["Cuerda", el("dd", {}, cord.cord_id)],
      ["Orden registrado", el("dd", {}, String(cord.recorded_order))],
      [
        "Valor",
        el(
          "dd",
          {},
          cord.total_value === null
            ? `no disponible (${LABEL.value[cord.value_status] ?? cord.value_status})`
            : String(cord.total_value),
        ),
      ],
      ["Color", color],
      [
        "Espaciado tras el grupo",
        el(
          "dd",
          {},
          cord.group_spacing_cm === null ? "no disponible" : `${cord.group_spacing_cm} cm (se lee una vez por grupo)`,
        ),
      ],
      ["Nivel", el("dd", {}, `${cord.okr_level}${cord.okr_classification ? " · " + cord.okr_classification : ""}`)],
    ];
    if (cord.source_measurement)
      rows.push([
        "Medición de origen",
        el(
          "dd",
          {},
          `largo ${cord.source_measurement.length_cm ?? "?"} cm, anclaje ${cord.source_measurement.attachment_cm ?? "?"} cm`,
        ),
      ]);
    detail.replaceChildren(
      el(
        "dl",
        {},
        rows.flatMap(([label, dd]) => [el("dt", {}, label), dd]),
      ),
    );
  }

  const similar = el(
    "section",
    { class: "panel" },
    el("div", { class: "panel-head" }, el("h3", {}, "Quipus parecidos a este")),
    record.neighbors?.length
      ? el(
          "ul",
          { class: "neighbors" },
          record.neighbors.map((n) => {
            const row = state.catalog.find((item) => item.key === n.record);
            const link = el("a", { href: `#/patrones/${n.record}` }, row ? recordName(row) : n.record);
            const compare = el("a", { href: `#/comparar/${record.key}/${n.record}` }, "comparar lado a lado");
            const why = n.terms
              .slice(0, 3)
              .map(([feature]) => featureText(feature))
              .join(" · ");
            return el(
              "li",
              {},
              link,
              el(
                "span",
                { class: "muted" },
                ` · ${row?.provenance ?? "procedencia desconocida"} · similitud ${nf(n.score, 2)} · `,
              ),
              compare,
              el("p", { class: "muted small" }, `Se parecen en: ${why}.`),
            );
          }),
        )
      : el("p", { class: "empty-note" }, "No hay quipus parecidos calculados para este registro."),
    el(
      "p",
      { class: "muted small note-foot" },
      "Parecidos por la estructura de colores y de grupos de cada quipu, no por su significado. No hay etiquetas independientes que digan cuáles se parecen «de verdad».",
    ),
  );

  const facts = [
    ["Cuerdas", record.pendants],
    ["Total con subsidiarias", record.cord_count],
    ["Grupos", record.group_count],
    ["Valores faltantes", record.missing_values, record.missing_values > 0],
    ["Colores inciertos", record.uncertain_colors, record.uncertain_colors > 0],
    ["Coincidencias de pares", record.pair_count],
  ];

  container.append(
    picker(key, "patrones"),
    el(
      "main",
      { "aria-label": "Quipu seleccionado" },
      el(
        "div",
        { class: "record-head" },
        el("h2", {}, recordName(record), record.alias ? ` · ${record.alias}` : ""),
        el(
          "p",
          { class: "muted" },
          `${record.provenance ?? "Procedencia desconocida"} · ${record.museum ?? "Museo desconocido"}`,
        ),
        el(
          "dl",
          { class: "facts" },
          facts.map(([label, value, warn]) =>
            el("div", {}, el("dt", {}, label), el("dd", { class: warn ? "warn" : "" }, String(value))),
          ),
        ),
        el("a", { class: "button", href: `#/3d/${key}` }, "Ver este quipu en 3D"),
      ),
      el(
        "section",
        { class: "panel" },
        el("div", { class: "panel-head" }, el("h3", {}, "Evidencia"), segment),
        evidenceList,
      ),
      el(
        "section",
        { class: "panel" },
        el(
          "div",
          { class: "panel-head" },
          el("h3", {}, "Cuerdas en el orden registrado"),
          el(
            "div",
            { class: "panel-tools" },
            inkToggle,
            el(
              "ul",
              { class: "legend", "aria-label": "Leyenda" },
              el("li", {}, el("span", { class: "key key-q" }, "?"), " valor sin registrar"),
              el("li", {}, el("span", { class: "key" }, "–"), " sin nudos"),
              el("li", {}, el("span", { class: "key key-sel" }), " regla seleccionada"),
            ),
          ),
        ),
        drawing,
      ),
      el(
        "section",
        { class: "panel" },
        el("div", { class: "panel-head" }, el("h3", {}, "Cuerda seleccionada")),
        detail,
      ),
      similar,
    ),
  );
  drawEvidence();
  drawCords();
}
