// Shared helpers. The viewer only reads the files described in docs/front-back-contract.md.
export const API = new URLSearchParams(location.search).get("api") || "../../dataset/processed/api/v1";
const SVG = "http://www.w3.org/2000/svg";

export const state = { manifest: null, catalog: [], metrics: null, comparisons: [], records: new Map() };

// "Tinta" draws cords in grays (by luminance) to match the event's ink-on-paper look; "Color" shows the recorded colors.
export const settings = { ink: localStorage.getItem("quipu-ink") !== "0" };
export function setInk(value) {
  settings.ink = value;
  localStorage.setItem("quipu-ink", value ? "1" : "0");
}
function toGray(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const y = Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b);
  return `rgb(${y},${y},${y})`;
}

export async function load(path) {
  const response = await fetch(`${API}/${path}`);
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  return response.json();
}

export async function loadRecord(key) {
  if (!state.records.has(key))
    state.records.set(key, { ...(await load(`records/${key.replace(":", "_")}.json`)), key });
  return state.records.get(key);
}

export function el(tag, attributes = {}, ...children) {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (value !== false && value !== null && value !== undefined)
      element.setAttribute(name, value === true ? "" : value);
  }
  element.append(...children.flat().filter((child) => child !== null && child !== undefined && child !== false));
  return element;
}

export function svg(tag, attributes = {}, text) {
  const element = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  if (text !== undefined) element.textContent = text;
  return element;
}

export const nf = (value, digits = 0) =>
  Number(value).toLocaleString("es", { maximumFractionDigits: digits, minimumFractionDigits: digits });
export const pct = (value, digits = 1) => `${nf(value * 100, digits)} %`;

// Colors: first two Ascher codes of the expression that the palette knows; the exact expression stays in the detail.
export function swatches(expression) {
  const codes = (expression || "").match(/[0-9]?[A-Z]{1,2}/g) || [];
  return codes
    .filter((code) => state.manifest.palette[code])
    .slice(0, 2)
    .map((code) => (settings.ink ? toGray(state.manifest.palette[code].hex) : state.manifest.palette[code].hex));
}

export const LABEL = {
  window: {
    match: "coincide",
    incomplete: "incompleto",
    outside_tolerance: "fuera de tolerancia",
    below_minimum: "total muy pequeño",
    ruled_out_incomplete: "descartado con datos parciales",
  },
  rule: { pair: "pares", full: "plantilla completa" },
  value: {
    available: "disponible",
    no_knots: "sin nudos",
    omitted_knots: "nudos omitidos",
    invalid_contribution: "contribución inválida",
  },
  color: { complete: "completo", partial: "parcial", absent: "ausente" },
  verdict: {
    works: "Funcionó",
    partial: "Funcionó en parte",
    fails: "No funcionó",
    not_evaluable: "No se puede evaluar",
  },
};

export const recordName = (r) => `${r.quipu_id}${r.okr_id ? " / " + r.okr_id : ""}`;

// Left-hand record picker shared by the pattern and 3D views.
export function picker(currentKey, base) {
  const search = el("input", {
    type: "search",
    id: "search",
    placeholder: "QU0448, KH0463, Pachacamac",
    autocomplete: "off",
  });
  const onlyMatch = el("input", { type: "checkbox" });
  const onlyMissing = el("input", { type: "checkbox" });
  const count = el("p", { class: "muted", "aria-live": "polite" });
  const list = el("ul", { class: "record-list" });
  const draw = () => {
    const query = search.value.trim().toLowerCase();
    const rows = state.catalog.filter(
      (row) =>
        (!query ||
          [row.key, row.quipu_id, row.okr_id, row.alias, row.provenance].join(" ").toLowerCase().includes(query)) &&
        (!onlyMatch.checked || row.pair_count > 0) &&
        (!onlyMissing.checked || row.missing_values > 0),
    );
    count.textContent = `${rows.length} de ${state.catalog.length} quipus${rows.length > 300 ? " · se muestran 300" : ""}`;
    list.replaceChildren(
      ...(rows.length
        ? rows.slice(0, 300).map((row) => {
            const title = el("strong", {}, recordName(row));
            if (row.pair_count > 0) title.append(el("span", { class: "hit" }, `${row.pair_count} coincid.`));
            const button = el(
              "button",
              { type: "button", "aria-current": String(row.key === currentKey) },
              title,
              el(
                "small",
                {},
                `${row.provenance ?? "Procedencia desconocida"} · ${row.pendants} cuerdas · ${row.missing_values} sin valor`,
              ),
            );
            button.onclick = () => {
              location.hash = `#/${base}/${row.key}`;
            };
            return el("li", {}, button);
          })
        : [el("li", { class: "empty-note" }, "Ningún quipu cumple estos filtros.")]),
    );
  };
  for (const input of [search, onlyMatch, onlyMissing]) input.addEventListener("input", draw);
  draw();
  return el(
    "aside",
    { "aria-label": "Quipus" },
    el(
      "div",
      { class: "filters" },
      el("label", { class: "field" }, el("span", {}, "Buscar quipu"), search),
      el("label", { class: "check" }, onlyMatch, " Con coincidencia de pares"),
      el("label", { class: "check" }, onlyMissing, " Con valores faltantes"),
      count,
    ),
    list,
  );
}

// Plain-Spanish reading of a similarity feature name from the retrieval study (for example `color-pair:W>AB`).
export function featureText(feature) {
  const [kind, value = ""] = feature.split(/:(.*)/s);
  const chain = value.split(">").join(" → ");
  const text = {
    "color-pair": `colores seguidos ${chain}`,
    "color-triplet": `tres colores seguidos ${chain}`,
    color: `usa el color ${value}`,
    "within-color": `repite color dentro de un grupo`,
    "within-value": `repite valores dentro de un grupo`,
    "value-decade": `valores de orden de magnitud parecido`,
    "group-size": `grupos de tamaño parecido`,
    "has-subsidiary": `tiene cuerdas subsidiarias`,
    "top-cord": `tiene cuerda superior`,
  };
  return text[kind] ?? feature;
}

export const keyOfKh = (kh) => state.catalog.find((row) => row.okr_id === kh)?.key ?? null;
