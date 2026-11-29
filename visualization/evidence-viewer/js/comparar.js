import { renderCords } from "./drawing.js";
import { el, loadRecord, nf, recordName, state } from "./lib.js";

const fact = (label, value) => el("div", {}, el("dt", {}, label), el("dd", {}, String(value)));

function sideFacts(r) {
  return el(
    "dl",
    { class: "facts" },
    fact("Cuerdas", r.pendants),
    fact("Grupos", r.group_count),
    fact("Valores faltantes", r.missing_values),
    fact("Coincidencias de pares", r.pair_count),
  );
}

export async function mount(container, path) {
  const [keyA, keyB] = path.split("/").filter(Boolean);
  const names = state.catalog.map((row) => row.key);
  const datalist = el(
    "datalist",
    { id: "record-keys" },
    names.map((key) => el("option", { value: key })),
  );
  const inputA = el("input", {
    type: "search",
    list: "record-keys",
    placeholder: "QU0487:1",
    value: keyA ?? "",
    "aria-label": "Primer quipu",
  });
  const inputB = el("input", {
    type: "search",
    list: "record-keys",
    placeholder: "QU0499:1",
    value: keyB ?? "",
    "aria-label": "Segundo quipu",
  });
  const message = el("p", { class: "muted small", "aria-live": "polite" });
  const go = el("button", { type: "button", class: "button primary" }, "Comparar");
  go.onclick = () => {
    if (names.includes(inputA.value) && names.includes(inputB.value))
      location.hash = `#/comparar/${inputA.value}/${inputB.value}`;
    else message.textContent = "Escribe claves como QU0487:1 (elige de la lista que aparece al escribir).";
  };
  const presets = state.comparisons.map((p) =>
    el(
      "li",
      {},
      el("a", { href: `#/comparar/${p.records[0]}/${p.records[1]}` }, `${p.labels[0]} y ${p.labels[1]}`),
      el("span", { class: "muted" }, ` · ${p.shared.length} valores en común, en el mismo orden`),
    ),
  );

  container.append(
    el(
      "div",
      { class: "page-head" },
      el("h2", {}, "Comparar quipus"),
      el(
        "p",
        { class: "muted" },
        "Pon dos quipus lado a lado. Si el par tiene una alineación calculada, se resaltan las cuerdas que comparten valores en el mismo orden.",
      ),
    ),
    el(
      "div",
      { class: "compare-form" },
      el("label", { class: "field" }, el("span", {}, "Quipu A"), inputA),
      el("label", { class: "field" }, el("span", {}, "Quipu B"), inputB),
      go,
      datalist,
    ),
    message,
    el("h3", { class: "section" }, "Pares publicados (Incahuasi)"),
    el("ul", { class: "pair-links" }, presets),
  );

  if (!keyA || !keyB) return;
  const [a, b] = await Promise.all([loadRecord(keyA), loadRecord(keyB)]);
  const pair = state.comparisons.find(
    (p) => (p.records[0] === keyA && p.records[1] === keyB) || (p.records[0] === keyB && p.records[1] === keyA),
  );
  const swap = pair && pair.records[0] !== keyA;
  const idsA = pair ? new Set(pair.shared.map((s) => s.cord_ids[swap ? 1 : 0])) : null;
  const idsB = pair ? new Set(pair.shared.map((s) => s.cord_ids[swap ? 0 : 1])) : null;

  const panel = (record, ids) =>
    el(
      "section",
      { class: "panel" },
      el(
        "div",
        { class: "panel-head" },
        el("h3", {}, recordName(record)),
        el("a", { class: "button", href: `#/patrones/${record.key}` }, "Abrir en Patrones"),
      ),
      el("div", { class: "compare-facts" }, sideFacts(record)),
      renderCords(record, { highlighted: ids }),
    );

  container.append(
    el("h3", { class: "section" }, `${recordName(a)} frente a ${recordName(b)}`),
    panel(a, idsA),
    panel(b, idsB),
  );
  if (pair) {
    const control = pair.order_control;
    container.append(
      el(
        "section",
        { class: "panel" },
        el("div", { class: "panel-head" }, el("h3", {}, "Qué comparten")),
        el(
          "div",
          { class: "compare-facts" },
          el(
            "p",
            {},
            `${nf(pair.shared.length)} valores aparecen en los dos quipus en el mismo orden (con cuerdas de por medio). Al mezclar el orden, el azar daría ${nf(control.null_mean, 1)} (hasta ${nf(control.null_high)}).`,
          ),
          el("p", { class: "shared-values" }, pair.shared.map((s) => s.value).join(" · ")),
          el(
            "p",
            { class: "muted small" },
            `Al buscar por números, cada quipu queda en el puesto ${pair.ranks.numeric.join(" y ")} del otro; solo con color, en los puestos ${pair.ranks.color.join(" y ")}. Valores como 10, 15 y 47 son muy comunes: parte de la coincidencia puede deberse a ellos.`,
          ),
        ),
      ),
    );
  } else {
    container.append(
      el(
        "p",
        { class: "muted small compare-note" },
        "Este par no tiene alineación calculada. Se muestran lado a lado, sin resaltar cuerdas compartidas. Una similitud de colores no es una relación entre quipus.",
      ),
    );
  }
}
