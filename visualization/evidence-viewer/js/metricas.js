import { COPY, whyText } from "./copy.js";
import { LABEL, el, keyOfKh, nf, state, svg } from "./lib.js";

const WIDTH = 360;
const PAD = 8;

// Observed value against the band the shuffled data produce (95 % of the runs). Outside the band = beats chance.
function nullChart(e) {
  const scale = e.unit === "share_difference" ? 100 : 1;
  const observed = e.observed * scale;
  const low = e.null.low * scale;
  const high = e.null.high * scale;
  const mean = e.null.mean * scale;
  const min = Math.min(0, low, observed);
  const max = Math.max(high, observed) * 1.12 || 1;
  const x = (v) => PAD + ((v - min) / (max - min)) * (WIDTH - 2 * PAD);
  const chart = svg("svg", {
    class: "chart",
    width: WIDTH,
    height: 56,
    role: "img",
    "aria-label": `Observado ${nf(observed, 1)}; azar entre ${nf(low, 1)} y ${nf(high, 1)}`,
  });
  chart.append(svg("line", { x1: PAD, x2: WIDTH - PAD, y1: 30, y2: 30, class: "axis" }));
  chart.append(
    svg("rect", { x: x(low), y: 22, width: Math.max(2, x(high) - x(low)), height: 16, rx: 3, class: "chance-band" }),
  );
  chart.append(svg("line", { x1: x(mean), x2: x(mean), y1: 20, y2: 40, class: "chance-mean" }));
  const beats = e.exceeds_null;
  chart.append(svg("circle", { cx: x(observed), cy: 30, r: 6, class: beats ? "dot beats" : "dot" }));
  chart.append(
    svg(
      "text",
      { x: x(observed), y: 14, "text-anchor": observed > (min + max) / 2 ? "end" : "start", class: "chart-label" },
      `observado ${nf(observed, e.unit === "share_difference" ? 1 : 0)}${e.unit === "share_difference" ? " pp" : ""}`,
    ),
  );
  chart.append(
    svg(
      "text",
      { x: x(mean), y: 52, "text-anchor": "middle", class: "chart-sub" },
      `azar ${nf(low, e.unit === "share_difference" ? 1 : 0)}–${nf(high, e.unit === "share_difference" ? 1 : 0)}`,
    ),
  );
  return chart;
}

function bars(e) {
  const rows = [
    ["Colores sueltos", e.precision_at_20.color_unigrams],
    ["Colores en orden", e.precision_at_20.ordered_colors],
    ["Sin ordenar (azar)", e.prevalence],
  ];
  const chart = svg("svg", {
    class: "chart",
    width: WIDTH,
    height: 64,
    role: "img",
    "aria-label": "Aciertos entre los 20 primeros",
  });
  rows.forEach(([label, value], i) => {
    chart.append(svg("text", { x: PAD, y: 14 + i * 19, class: "chart-sub" }, label));
    chart.append(
      svg("rect", {
        x: 130,
        y: 5 + i * 19,
        width: value * 200,
        height: 12,
        rx: 3,
        class: i === 2 ? "chance-band" : "dot beats",
      }),
    );
    chart.append(svg("text", { x: 134 + value * 200, y: 15 + i * 19, class: "chart-sub" }, `${nf(value * 100, 0)} %`));
  });
  return chart;
}

function pairBars(title, rows, max) {
  const chart = svg("svg", {
    class: "chart",
    width: WIDTH,
    height: 26 + rows.length * 19,
    role: "img",
    "aria-label": title,
  });
  rows.forEach(([label, value, strong], i) => {
    chart.append(svg("text", { x: PAD, y: 14 + i * 19, class: "chart-sub" }, label));
    chart.append(
      svg("rect", {
        x: 150,
        y: 5 + i * 19,
        width: Math.max(2, (value / max) * 150),
        height: 12,
        class: strong ? "dot beats" : "chance-band",
      }),
    );
    chart.append(
      svg("text", { x: 154 + (value / max) * 150, y: 15 + i * 19, class: "chart-sub" }, nf(value, value < 1 ? 2 : 0)),
    );
  });
  return chart;
}

function visual(e) {
  if (e.kind === "benchmark")
    return pairBars(
      "Aciertos en el primer puesto",
      [
        ["Solo números", e.top_1.numeric_only, false],
        ["Puntaje combinado", e.top_1.blended, true],
        ["Intentos", e.trials, false],
      ],
      e.trials,
    );
  if (e.kind === "benchmark_f1")
    return pairBars(
      "F1 en límites de grupo",
      [
        ["Azar (límite al azar)", e.base_rate, false],
        ["Solo color", e.color_f1, false],
        ["Mejor modelo", e.joint_f1, true],
      ],
      1,
    );
  if (e.kind === "null_comparison") return nullChart(e);
  if (e.kind === "retrieval") return bars(e);
  const link = (kh) => {
    const key = keyOfKh(kh);
    return key ? el("a", { href: `#/patrones/${key}` }, kh) : kh;
  };
  return el(
    "ul",
    { class: "pair-links" },
    e.pairs.map((p) => {
      const a = keyOfKh(p.records[0]);
      const b = keyOfKh(p.records[1]);
      return el(
        "li",
        {},
        link(p.records[0]),
        " y ",
        link(p.records[1]),
        ` · puestos ${p.numeric_ranks.join(" y ")} · `,
        a && b ? el("a", { href: `#/comparar/${a}/${b}` }, "comparar") : "",
      );
    }),
  );
}

export function experimentRow(e) {
  const copy = COPY[e.id] ?? { name: e.id, question: "", result: () => "" };
  const verdict = e.role === "control" ? null : el("span", { class: `verdict ${e.verdict}` }, LABEL.verdict[e.verdict]);
  return el(
    "li",
    { class: "experiment" },
    el(
      "div",
      { class: "experiment-text" },
      el("h3", {}, copy.name, verdict),
      el("p", { class: "muted" }, copy.question),
      el("p", {}, copy.result(e)),
      el("p", { class: "why" }, whyText(e)),
    ),
    el("div", { class: "experiment-visual" }, visual(e)),
  );
}

export function mount(container) {
  const experiments = state.metrics?.experiments;
  if (!experiments) {
    container.append(
      el(
        "p",
        { id: "error", role: "alert" },
        "No hay métricas. Ejecuta python analysis/export_api.py con el análisis completo.",
      ),
    );
    return;
  }
  const methods = experiments.filter((e) => e.role === "method");
  const controls = experiments.filter((e) => e.role === "control");
  container.append(
    el(
      "div",
      { class: "page-head" },
      el("h2", {}, "Métricas: cada regla frente a su control"),
      el(
        "p",
        { class: "muted" },
        "Una regla solo vale si supera lo que daría el azar. Para cada prueba mezclamos los datos 999 veces y repetimos la misma búsqueda.",
      ),
    ),
    el(
      "div",
      { class: "howto" },
      el("strong", {}, "Cómo leer los gráficos. "),
      "La banda gris es lo que da el azar (95 % de las mezclas) y la marca vertical su promedio. El punto es lo observado: si queda fuera de la banda, la regla supera al azar.",
    ),
    el("h3", { class: "section" }, "Reglas que probamos"),
    el("ul", { class: "experiments" }, methods.map(experimentRow)),
    el("h3", { class: "section" }, "Controles"),
    el(
      "p",
      { class: "muted" },
      "Pruebas que no deberían encontrar nada especial. Sirven para saber si una regla distingue algo o solo detecta cualquier reparto parejo.",
    ),
    el("ul", { class: "experiments" }, controls.map(experimentRow)),
    el(
      "p",
      { class: "muted small" },
      `Datos: Open Quipu ${state.manifest.revision.slice(0, 7)}, semilla ${state.manifest.seed}, ${state.manifest.permutations} mezclas.`,
    ),
  );
}
