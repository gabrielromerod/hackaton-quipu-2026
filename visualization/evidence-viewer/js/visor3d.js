import { el, loadRecord, picker, recordName, state } from "./lib.js";

// The 3D page is built on demand by visualization/serve.py (GET /render3d) and shown in a frame.
const pageUrl = (key, force, top) =>
  `/render3d?key=${encodeURIComponent(key)}${force ? "&force=1" : ""}${top ? "&top=1" : ""}`;

async function fetchPage(key, force, top) {
  const response = await fetch(pageUrl(key, force, top));
  if (!response.ok) {
    const type = response.headers.get("content-type") ?? "";
    const detail = type.includes("json") ? (await response.json()).error : `HTTP ${response.status}`;
    const error = new Error(detail);
    error.status = response.status;
    throw error;
  }
  await response.body?.cancel(); // only the status was needed; the frame loads the cached page itself
}

export async function mount(container, key) {
  const side = picker(key, "3d");
  const content = el("main", { "aria-label": "Quipu en 3D" });
  container.append(side, content);
  if (!key) {
    content.append(
      el(
        "section",
        { class: "empty" },
        el("h2", {}, "Elige un quipu para verlo en 3D"),
        el(
          "p",
          {},
          "Las cuerdas de cada coincidencia aparecen resaltadas con un color propio; el resto se atenúa. Para usar las coincidencias de un quipu concreto, ábrelo antes en Patrones.",
        ),
      ),
    );
    return;
  }
  const record = await loadRecord(key);
  const matches = record.evidence.filter((e) => e.status === "match");
  const topToggle = el("input", { type: "checkbox" });
  let forced = false;
  const status = el("p", { class: "muted", "aria-live": "polite" }, "Generando el modelo 3D…");
  const frameBox = el("div", { class: "frame-box" }, el("div", { class: "skeleton tall" }));
  content.append(
    el(
      "div",
      { class: "record-head" },
      el("h2", {}, recordName(record), record.alias ? ` · ${record.alias}` : ""),
      el("p", { class: "muted" }, `${record.provenance ?? "Procedencia desconocida"} · ${record.cord_count} cuerdas`),
      matches.length
        ? el(
            "p",
            {},
            `Resaltado: ${matches.length} coincidencia(s) de reglas. `,
            el("a", { href: `#/patrones/${key}` }, "Ver la evidencia"),
          )
        : el("p", { class: "muted" }, "Este quipu no tiene coincidencias de reglas; se muestra sin resaltado."),
    ),
    el(
      "label",
      { class: "check" },
      topToggle,
      " Mostrar también las cuerdas superiores (las que suben, marcadas T en el registro)",
    ),
    status,
    frameBox,
    el(
      "p",
      { class: "muted small" },
      "Rueda del ratón: acercar. Arrastrar con el botón derecho o con Mayús: mover. Clic en una cuerda: ver su registro. El visor carga Three.js desde internet.",
    ),
  );

  async function show(force) {
    forced = force || forced;
    status.textContent = "Generando el modelo 3D…";
    try {
      await fetchPage(key, forced, topToggle.checked);
      const url = pageUrl(key, forced, topToggle.checked);
      frameBox.replaceChildren(el("iframe", { title: `Modelo 3D de ${recordName(record)}`, src: url }));
      status.textContent = "Modelo 3D listo.";
    } catch (error) {
      status.textContent = "";
      const message =
        error.status === 413
          ? `Este quipu tiene ${record.cord_count} cuerdas y el modelo pesa más de 100 MB. Puede tardar y volver lenta la página.`
          : error.status === 404 && !error.message.includes("QU")
            ? "No se pudo generar el 3D. Inicia el servidor con: python visualization/serve.py"
            : `No se pudo generar el 3D: ${error.message}`;
      const box = el("div", { class: "notice-box", role: "alert" }, el("p", {}, message));
      if (error.status === 413) {
        const retry = el("button", { type: "button", class: "button" }, "Intentar de todos modos");
        retry.onclick = () => show(true);
        box.append(retry);
      }
      frameBox.replaceChildren(box);
    }
  }
  topToggle.addEventListener("input", () => show(false));
  show(false);
}
