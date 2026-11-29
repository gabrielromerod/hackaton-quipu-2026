import { COPY, whyText } from "./copy.js";
import { LABEL, el, nf, state } from "./lib.js";

export function mount(container) {
  const experiments = (state.metrics?.experiments ?? []).filter((e) => e.role === "method");
  const count = (verdict) => experiments.filter((e) => e.verdict === verdict).length;
  const withMatch = state.catalog.filter((r) => r.pair_count > 0).length;

  container.append(
    el(
      "div",
      { class: "page-head" },
      el("h2", {}, "Qué buscamos y qué encontramos"),
      el(
        "p",
        { class: "lead" },
        `Buscamos, entre ${nf(state.catalog.length)} registros de quipus, los que tengan una estructura compatible con el modelo de Huánuco: grupos de cuerdas, sumas y colores. Probamos cada regla contra un control con datos mezclados, para saber qué detecta algo real y qué no.`,
      ),
    ),
    el(
      "div",
      { class: "cta" },
      el("a", { class: "button primary", href: "#/patrones" }, "Explorar patrones"),
      el("a", { class: "button", href: "#/3d" }, "Ver quipus en 3D"),
      el("a", { class: "button", href: "#/metricas" }, "Comparar métricas"),
    ),
    el("h3", { class: "section" }, "Resultado por prueba"),
    el(
      "p",
      { class: "muted" },
      `${count("works")} funcionaron, ${count("partial")} funcionaron en parte, ${count("fails")} no funcionaron y ${count("not_evaluable")} no se pueden evaluar con los datos que hay.`,
    ),
    el(
      "ul",
      { class: "verdicts" },
      experiments.map((e) =>
        el(
          "li",
          {},
          el("span", { class: `verdict ${e.verdict}` }, LABEL.verdict[e.verdict]),
          el("div", {}, el("strong", {}, COPY[e.id]?.name ?? e.id), el("p", { class: "muted" }, whyText(e))),
        ),
      ),
    ),
    el("h3", { class: "section" }, "Lo que sí podemos mostrar"),
    el(
      "ul",
      { class: "plain" },
      el(
        "li",
        {},
        `${nf(withMatch)} registros tienen al menos un par de grupos con la proporción de Huánuco; cada uno se puede abrir y ver qué cuerdas lo forman, y cuáles tienen el valor sin registrar.`,
      ),
      el("li", {}, "Cada quipu se puede ver en 3D, con las cuerdas de la coincidencia resaltadas."),
      el("li", {}, "El color acompaña a los grupos registrados: sirve para segmentar un quipu y explicarlo."),
    ),
    el("h3", { class: "section" }, "Lo que no podemos afirmar"),
    el(
      "ul",
      { class: "plain" },
      el(
        "li",
        {},
        "Una coincidencia muestra una estructura compatible. No es una lectura ni una traducción, ni prueba que el quipu registrara lo mismo que el de Huánuco.",
      ),
      el(
        "li",
        {},
        "El quipu de Huánuco usado como modelo es una reconstrucción moderna de un testimonio de 1549, no un quipu antiguo.",
      ),
      el(
        "li",
        {},
        "No hay etiquetas independientes: no sabemos de antemano qué quipus son «de verdad» parecidos al modelo. Por eso medimos contra controles.",
      ),
      el("li", {}, "Un valor sin registrar no es cero. Cerca de un tercio de las cuerdas no tiene valor."),
    ),
  );
}
