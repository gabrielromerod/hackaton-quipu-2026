// Router and data loading. Hash routes: #/resumen, #/patrones/<key>, #/3d/<key>, #/metricas.
import { el, load, state } from "./lib.js";

const VIEWS = {
  resumen: () => import("./resumen.js"),
  patrones: () => import("./patrones.js"),
  "3d": () => import("./visor3d.js"),
  metricas: () => import("./metricas.js"),
  comparar: () => import("./comparar.js"),
};
const NAV = [
  ["resumen", "Resumen"],
  ["patrones", "Patrones"],
  ["3d", "Quipu 3D"],
  ["comparar", "Comparar"],
  ["metricas", "Métricas"],
];
const $ = (id) => document.getElementById(id);

function fail(error) {
  $("view").replaceChildren(
    el(
      "p",
      { id: "error", role: "alert" },
      `${error.message}. Inicia el servidor con python visualization/serve.py y ejecuta antes python analysis/export_api.py.`,
    ),
  );
}

async function route() {
  const [name = "resumen", ...rest] = location.hash.replace(/^#\//, "").split("/").filter(Boolean);
  const key = decodeURIComponent(rest.join("/"));
  const view = VIEWS[name] ? name : "resumen";
  for (const link of $("nav").children) link.setAttribute("aria-current", String(link.dataset.view === view));
  const container = el("div", { class: view === "patrones" || view === "3d" ? "layout" : "page" });
  try {
    (await VIEWS[view]()).mount(container, key);
  } catch (error) {
    return fail(error);
  }
  $("view").replaceChildren(container);
  document.title = `${NAV.find(([id]) => id === view)[1]} · Visor de evidencia de quipus`;
  window.scrollTo(0, 0);
}

async function init() {
  $("nav").replaceChildren(...NAV.map(([id, text]) => el("a", { href: `#/${id}`, "data-view": id }, text)));
  try {
    const [manifest, catalog] = await Promise.all([load("manifest.json"), load("catalog.json")]);
    Object.assign(state, { manifest, catalog });
    state.metrics = await load("metrics.json").catch(() => null);
    state.comparisons = (await load("comparisons.json").catch(() => ({ pairs: [] }))).pairs;
  } catch (error) {
    return fail(error);
  }
  if (state.manifest.api_version !== 1)
    return fail(new Error(`Versión de API no compatible: ${state.manifest.api_version}`));
  const m = state.manifest;
  $("meta").textContent =
    `Open Quipu ${m.revision.slice(0, 7)} · OKR ${m.okr_version} · semilla ${m.seed} · ${m.permutations} mezclas`;
  window.addEventListener("hashchange", route);
  route();
}

init();
