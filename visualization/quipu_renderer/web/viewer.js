// Quipu viewer. Reads QUIPU = {layout, glb (base64 .glb), highlights} set by Quipu.html() and the
// QuipuTimeline helpers from timeline.js (inlined just before this file).
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const status = $("status");
  if (!window.THREE || !THREE.GLTFLoader || !THREE.OrbitControls) {
    status.textContent = "The 3D library could not load. Check the network connection and reload the page.";
    return;
  }
  const TL = window.QuipuTimeline;
  const EXPANDED = QUIPU.layout === "expanded";
  const REDUCED = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  $("layout-note").textContent = EXPANDED
    ? "Expanded layout: every cord, subsidiaries included, hangs in its own column in reading order, so none sits in front of another. Horizontal spacing is not to scale; lengths and knot distances along each cord are."
    : "Measured layout: pendants sit at their attachment positions on the primary cord, which are often interpolated or set by order (the record says which); tight groups are widened just enough to avoid contact.";

  // --- vocabulary ----------------------------------------------------------------------------
  const SRC = {
    recorded: ["measured", "m"],
    interpolated_in_group: ["interpolated in group", "i"],
    group_start: ["group start", "i"],
    ordinal_fallback: ["by order, unmeasured", "i"],
    imputed_group_median: ["imputed: group median", "i"],
    imputed_record_median: ["imputed: record median", "i"],
    imputed_global_median: ["imputed: global median", "i"],
    spread_in_cluster: ["spread within cluster", "i"],
    missing: ["missing", "i"],
    even_split: ["range not recorded, drawn evenly", "i"],
    from_value: ["from the knot value", "i"],
    unknown: ["not recorded", "w"],
  };
  const chip = (s) => {
    const [t, k] = SRC[s] || [s, "i"];
    return `<span class="chip ${k}">${t}</span>`;
  };
  const esc = (s) =>
    String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  // Categorical palette for sets and groups: distinct hues of similar weight, readable on light and dark.
  const CAT = ["#2a6fdb", "#e8590c", "#2f9e44", "#c2255c", "#7048e8", "#0c8599", "#d9a400", "#8f5b2e"];
  const DIM = "#c4c8c2",
    PLACED = "#d9a400"; // attachment position interpolated or set by order
  const PLACES = ["units", "tens", "hundreds", "thousands", "ten thousands"];
  const KNOT_NAMES = { S: "Single knot", L: "Long knot", E: "Figure-eight knot", EE: "Double figure-eight knot" };
  const SIDES = { R: "recto", V: "verso", H: "overhand-knot attachment", U: "not recorded" };

  // A missing value is never shown as zero: "–" means no knots, "?" any other reason (the record says which).
  const valueText = (u, long) =>
    u.value !== null && u.value !== undefined
      ? String(u.value)
      : u.value_status === "no_knots"
        ? long
          ? "no knots (not zero)"
          : "–"
        : long
          ? `unknown, not zero (${u.value_status})`
          : "?";
  const kindOf = (u) => {
    if (u.cord_id === undefined) return "Primary cord";
    if (u.parent_cord_id && !byId.has(u.parent_cord_id)) return `Level-${u.level} cord (parent not in this record)`;
    if (u.direction === "up" && (u.level === 1 || u.level === -1)) return "Top cord";
    if (u.level === 1) return "Pendant";
    return u.direction === "up" ? "Top-cord subsidiary" : `Level-${u.level} subsidiary`;
  };

  // --- scene, camera, lights -----------------------------------------------------------------
  const canvas = $("view");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  const scene3 = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.0005, 50);
  scene3.add(new THREE.HemisphereLight(0xfff6ea, 0x7a847e, 0.9));
  [
    [0xfff1dc, 1.05, [1.5, 2.5, 3]],
    [0xdfe9ff, 0.5, [-2.5, 1, -2]],
    [0xffffff, 0.25, [0, -3, 1]],
  ].forEach(([color, strength, p]) => {
    const light = new THREE.DirectionalLight(color, strength);
    light.position.set(...p);
    scene3.add(light);
  });

  let needsRender = true;
  const invalidate = () => (needsRender = true);

  let model = null,
    nodes = [], // every cord node (not the primary cord)
    primary = null,
    byId = new Map(),
    steps = [], // [{id, node, knots: [knot index...]}], primary cord first
    stepOf = new Map(),
    labels = null,
    tl = null,
    box = new THREE.Box3(),
    maxDist = 20;
  const state = { mode: "recorded", sets: [], subs: true, labels: true, dim: true, follow: true };
  const sel = { node: null, knot: null, focus: new Set(), byFollow: false };

  // Zoom toward the pointer. Registered before OrbitControls so it replaces its centre-only wheel zoom.
  const ray = new THREE.Raycaster(),
    ptr = new THREE.Vector2();
  function pointerRay(e) {
    const r = canvas.getBoundingClientRect();
    ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
  }
  const shown = (o) => {
    for (; o; o = o.parent) if (!o.visible) return false;
    return true;
  };
  const pick = () =>
    model ? ray.intersectObject(model, true).find((h) => !h.object.isSprite && shown(h.object)) : null;
  function zoomAt(factor, e) {
    let p = controls.target.clone();
    if (e) {
      pointerRay(e);
      const hit = pick();
      if (hit) p = hit.point.clone();
      else
        ray.ray.intersectPlane(
          new THREE.Plane().setFromNormalAndCoplanarPoint(
            camera.getWorldDirection(new THREE.Vector3()),
            controls.target,
          ),
          p,
        );
    }
    const dist = camera.position.distanceTo(controls.target) * factor;
    if ((factor < 1 && dist < 0.004) || (factor > 1 && dist > maxDist)) return;
    camera.position.sub(p).multiplyScalar(factor).add(p);
    controls.target.sub(p).multiplyScalar(factor).add(p);
    camera.near = Math.max(dist / 300, 0.0002);
    camera.updateProjectionMatrix();
    invalidate();
  }
  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      zoomAt(Math.exp(Math.max(-100, Math.min(100, e.deltaY)) * 0.0045), e);
    },
    { passive: false },
  );
  const controls = new THREE.OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.screenSpacePanning = true;
  controls.addEventListener("change", invalidate);

  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); // follows browser zoom and moves between screens
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    invalidate();
  }
  new ResizeObserver(resize).observe(canvas);
  function frameView(dir) {
    const size = box.getSize(new THREE.Vector3()),
      center = box.getCenter(new THREE.Vector3());
    const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const d = (dir || new THREE.Vector3(0.18, 0.12, 1)).clone().normalize();
    const dist = 1.08 * Math.max(size.y / 2 / t, size.x / 2 / (t * camera.aspect)) + size.z / 2;
    camera.position.copy(center).addScaledVector(d, dist);
    camera.near = dist / 300;
    camera.far = dist * 30;
    camera.updateProjectionMatrix();
    maxDist = dist * 6;
    controls.target.copy(center);
    controls.update();
    invalidate();
  }

  // --- textures and labels -------------------------------------------------------------------
  // Plied-fibre bump texture: two strands twisting along the cord, plus fine fibre noise.
  // u runs around the cord (mirrored for S ply, held still when the ply is not recorded), v is centimetres along it.
  function plyTexture() {
    const n = 128,
      cv = document.createElement("canvas");
    cv.width = cv.height = n;
    const g = cv.getContext("2d"),
      img = g.createImageData(n, n);
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const strand = Math.pow(0.5 + 0.5 * Math.cos(2 * Math.PI * ((2 * x) / n + y / n)), 0.6);
        const fibre = 0.5 + 0.5 * Math.cos(2 * Math.PI * ((14 * x) / n + (7 * y) / n));
        const v = Math.max(0, Math.min(255, 255 * (0.72 * strand + 0.18 * fibre + 0.1 * rnd())));
        const i = 4 * (y * n + x);
        img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
        img.data[i + 3] = 255;
      }
    g.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1, 1 / 0.4); // one ply twist every 0.4 cm
    return t;
  }
  const PLY = plyTexture();

  // Text tag as a sprite of the given height (metres); dark tags for cord order, light for values.
  const tagCache = new Map();
  function tag(text, dark, height) {
    let mat = tagCache.get(text + dark);
    if (!mat) {
      const fs = 64,
        cv = document.createElement("canvas"),
        g = cv.getContext("2d");
      const font = `${dark ? 600 : 500} ${fs}px Inter, system-ui, sans-serif`;
      g.font = font;
      const w = Math.ceil(g.measureText(text).width) + 36;
      cv.width = w;
      cv.height = fs + 28;
      g.font = font;
      g.fillStyle = dark ? "rgba(28,34,32,.86)" : "rgba(255,255,255,.9)";
      g.beginPath();
      if (g.roundRect) g.roundRect(0, 0, w, cv.height, cv.height / 2);
      else g.rect(0, 0, w, cv.height);
      g.fill();
      if (!dark) {
        g.strokeStyle = "rgba(28,34,32,.25)";
        g.lineWidth = 3;
        g.stroke();
      }
      g.fillStyle = dark ? "#fff" : "#1c2220";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(text, w / 2, cv.height / 2 + 2);
      const tex = new THREE.CanvasTexture(cv);
      tex.encoding = THREE.sRGBEncoding;
      mat = new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true, toneMapped: false });
      mat.userData.aspect = w / cv.height;
      tagCache.set(text + dark, mat);
    }
    const s = new THREE.Sprite(mat);
    s.renderOrder = 10;
    s.scale.set(height * mat.userData.aspect, height, 1);
    return s;
  }

  function addLabels() {
    // About 0.55 cm tall in the expanded layout (column pitch 1.4 cm), smaller when measured.
    const h = EXPANDED ? 0.0055 : 0.0024;
    labels = new THREE.Group();
    nodes.forEach((c) => {
      const u = c.userData,
        dy = u.direction === "up" ? 1 : -1,
        [x, y, z] = u.display_start;
      let order = null;
      if (u.level === 1 || !byId.has(u.parent_cord_id)) {
        order = tag(u.label, true, h); // order tag on the other side of the primary cord
        order.position.set(x, -dy * (EXPANDED ? 0.011 : 0.006), z);
      } else if (EXPANDED) {
        order = tag(u.label, true, 0.8 * h); // subsidiary tag just past its tie
        order.position.set(x + 0.006, y - dy * 0.75 * h, z);
      }
      const value = tag(valueText(u), false, h);
      value.position.set(u.display_end[0], u.display_end[1] + dy * 1.3 * h, u.display_end[2]);
      c.userData.tags = [order, value];
      [order, value].forEach((s) => s && labels.add(s));
    });
    model.add(labels);
  }

  // Marker around a selected knot; drawn through cords so it is never hidden.
  const marker = new THREE.Mesh(
    new THREE.SphereGeometry(1, 24, 16),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.35, depthTest: false, toneMapped: false }),
  );
  marker.renderOrder = 5;
  marker.visible = false;
  scene3.add(marker);

  // --- similarity sets -----------------------------------------------------------------------
  function parseSets(text) {
    const sets = [],
      unknown = [];
    const byLabel = new Map(); // a label can repeat (cords whose parent is not in the record restart at 1)
    nodes.forEach((c) => byLabel.set(c.userData.label, [...(byLabel.get(c.userData.label) || []), c.userData.cord_id]));
    text.split("\n").forEach((line) => {
      line = line.trim();
      if (!line) return;
      let name = `Set ${sets.length + 1}`,
        spec = line;
      const colon = line.indexOf(":");
      if (colon > 0 && !/^\w+:cord:/.test(line)) {
        name = line.slice(0, colon).trim();
        spec = line.slice(colon + 1);
      }
      const ids = new Set();
      const take = (t) => {
        if (byLabel.has(t)) byLabel.get(t).forEach((id) => ids.add(id));
        else if (byId.has(t)) ids.add(t);
        else unknown.push(t);
      };
      spec
        .split(/[,;\s]+/)
        .filter(Boolean)
        .forEach((tok) => {
          const m = tok.match(/^(\d+)-(\d+)$/);
          if (!m || Math.abs(m[2] - m[1]) > 5000) return take(tok); // a range longer than any quipu is a typo
          for (let n = Math.min(+m[1], +m[2]); n <= Math.max(+m[1], +m[2]); n++) take(String(n));
        });
      sets.push({ name, ids, color: CAT[sets.length % CAT.length] });
    });
    return { sets, unknown };
  }
  // A cord takes the color of the first set naming it or, with subsidiaries, naming an ancestor.
  function setColorOf(node) {
    for (let n = node; n; n = state.subs ? byId.get(n.userData.parent_cord_id) : null) {
      const s = state.sets.find((s) => s.ids.has(n.userData.cord_id));
      if (s) return s.color;
    }
    return null;
  }

  // --- coloring and highlight ----------------------------------------------------------------
  function nodeOf(obj) {
    while (obj && !(obj.userData && (obj.userData.cord_id || obj === primary))) obj = obj.parent;
    return obj;
  }
  function applyColors() {
    if (!model) return;
    const accent = css("--accent");
    model.traverse((o) => {
      if (!o.isMesh || o.isSprite) return;
      const mt = o.material,
        base = mt.userData.base,
        name = mt.name || "";
      const node = nodeOf(o),
        cord = node && node !== primary ? node : null;
      const inferred = name === "cord_imputed_length" || name === "knot_inferred_position",
        placed = cord && cord.userData.attachment && cord.userData.attachment.position_source !== "recorded";
      let color = null,
        opacity = base.opacity,
        transparent = base.transparent;
      if (cord && state.mode === "group") color = CAT[cord.userData.root_group_index % CAT.length];
      else if (cord && state.mode === "inferred") {
        if (inferred || placed) {
          color = inferred ? accent : PLACED;
          opacity = 1;
          transparent = false;
        } else {
          color = DIM;
          opacity = 0.35;
          transparent = true;
        }
      } else if (cord && state.mode === "sets") {
        color = setColorOf(cord);
        if (!color) {
          color = DIM;
          opacity = 0.3;
          transparent = true;
        }
      }
      // Focus: the selection and its ancestors and subsidiaries keep their look; other cords fade
      // (not while the sequence plays, so the quipu stays readable as it is drawn).
      if (cord && sel.node && state.dim && !(tl && tl.playing) && !sel.focus.has(cord.userData.cord_id)) {
        opacity = Math.min(opacity, 0.16);
        transparent = true;
      }
      if (mt.vertexColors !== !color || mt.transparent !== transparent) mt.needsUpdate = true; // new shader needed
      if (color) {
        mt.vertexColors = false;
        mt.color.set(color).convertSRGBToLinear(); // hex colors are sRGB, like the legend swatches
        if (/^knot_/.test(name)) mt.color.multiplyScalar(0.62); // knots a shade darker so they stand out
      } else {
        mt.vertexColors = true;
        mt.color.setRGB(1, 1, 1);
      }
      mt.opacity = opacity;
      mt.transparent = transparent;
      mt.depthWrite = !transparent || opacity > 0.5;
      const lit = node && node === sel.node;
      mt.emissive.set(lit ? accent : "#000000");
      mt.emissiveIntensity = lit ? (sel.knot === null ? 0.5 : 0.2) : 0;
    });
    marker.material.color.set(accent);
    drawLegend();
    invalidate();
  }
  function drawLegend() {
    const key = (color, text) => `<span><i style="background:${color}"></i>${text}</span>`;
    let html;
    if (state.mode === "recorded")
      html =
        key(
          "repeating-linear-gradient(45deg,#a86540 0 4px,#f4f4f4 4px 8px)",
          "recorded colors, bands where the color changes along a cord",
        ) +
        key("#808080", "code not in palette") +
        key("#cccbc6", "no color recorded") +
        key("var(--fg);opacity:.35", "translucent: imputed length or inferred knot position");
    else if (state.mode === "group") {
      const n = new Set(nodes.map((c) => c.userData.root_group_index)).size;
      html =
        Array.from({ length: Math.min(n, CAT.length) }, (_, i) => key(CAT[i], `group ${i + 1}`)).join("") +
        (n > CAT.length ? `<span>… ${n} groups; colors repeat every ${CAT.length}</span>` : "");
    } else if (state.mode === "inferred")
      html =
        key("var(--accent)", "imputed length or inferred knot position") +
        key(PLACED, "attachment position interpolated or set by order") +
        key(DIM, "all recorded");
    else
      html = state.sets.length
        ? state.sets
            .map((s) => key(s.color, `${esc(s.name)} (${s.ids.size} cords${state.subs ? " + subsidiaries" : ""})`))
            .join("") + key(DIM, "not in a set")
        : `<span>Write sets under “Similarity sets” and press “Color sets”.</span>`;
    $("legend").innerHTML = html;
  }

  // --- drawing sequence ----------------------------------------------------------------------
  const lastProgress = [];
  function showStep(i, force) {
    const p = tl.progressOf(i);
    if (!force && lastProgress[i] === p) return;
    lastProgress[i] = p;
    const step = steps[i],
      node = step.node,
      u = node.userData;
    node.visible = p > 0;
    if (u.tags) {
      if (u.tags[0]) u.tags[0].visible = p > 0;
      u.tags[1].visible = p >= 1;
    }
    if (p <= 0) return;
    const phase = TL.stepPhase(p, step.knots.length);
    const parts = u.parts;
    if (parts.cord) {
      const g = parts.cord.geometry,
        d = u.draw || { loops: 0, tube: g.index ? g.index.count : 0 };
      g.setDrawRange(0, p >= 1 ? Infinity : d.loops + 3 * Math.floor((phase.grow * d.tube) / 3));
    }
    const ends = { recorded: 0, inferred: 0 };
    step.knots.slice(0, phase.knots).forEach((ki) => {
      const disp = u.knots[ki].display;
      ends[disp.part] = Math.max(ends[disp.part], disp.first + disp.count);
    });
    [
      ["recorded", parts.known],
      ["inferred", parts.inferred],
    ].forEach(([part, mesh]) => {
      if (!mesh) return;
      mesh.visible = p >= 1 || ends[part] > 0;
      mesh.geometry.setDrawRange(0, p >= 1 ? Infinity : ends[part]);
    });
  }
  function applyTimeline(force) {
    for (let i = 0; i < steps.length; i++) showStep(i, force);
    if (sel.node && tl.progressOf(stepOf.get(idOf(sel.node))) <= 0) select(null); // hidden by rewinding
    updateTransport();
    invalidate();
  }
  const idOf = (node) => (node === primary ? "primary_cord" : node.userData.cord_id);

  let lastCurrent = null,
    lastAnnounced = null,
    wasPlaying = false;
  function updateTransport() {
    const n = steps.length,
      drawn = Math.floor(tl.pos),
      cur = tl.current();
    const play = $("play");
    play.setAttribute("aria-label", tl.playing ? "Pause" : tl.done() ? "Play from the start" : "Play");
    play.innerHTML = tl.playing
      ? '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 5h4v14H6zM14 5h4v14h-4z" /></svg>'
      : '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 5v14l11-7z" /></svg>';
    const scrub = $("scrub");
    scrub.max = String(n);
    scrub.value = String(drawn);
    scrub.setAttribute("aria-valuetext", `${drawn} of ${n} drawn`);
    $("count").textContent = `${drawn} / ${n}`;
    $("back").disabled = $("reset").disabled = tl.pos <= 0;
    $("next").disabled = $("all").disabled = tl.done();
    if (cur !== lastCurrent || !tl.playing) {
      lastCurrent = cur;
      listItems.forEach((li, i) => {
        const p = tl.progressOf(i);
        li.classList.toggle("pending", p <= 0);
        li.classList.toggle("drawing", p > 0 && p < 1);
      });
    }
    // Follow: while playing, the record panel shows the cord being drawn.
    if (tl.playing && state.follow && cur >= 0 && (!sel.node || idOf(sel.node) !== steps[cur].id)) {
      select(steps[cur].node, null, { scroll: true, quiet: true });
      sel.byFollow = true;
    }
    if (wasPlaying !== tl.playing) {
      wasPlaying = tl.playing;
      if (!tl.playing && tl.done() && sel.byFollow)
        select(null); // a finished sequence leaves the whole quipu in view
      else applyColors(); // focus fading is off while playing
    }
    if (!tl.playing && lastAnnounced !== drawn) {
      lastAnnounced = drawn;
      announce(tl.done() ? `All ${n} parts drawn.` : `${drawn} of ${n} parts drawn.`);
    }
  }
  const announce = (text) => ($("announce").textContent = text);
  const pause = () => {
    tl.pause();
    updateTransport();
  };

  // --- record panel --------------------------------------------------------------------------
  const panel = $("panel"),
    emptyPanel = panel.innerHTML;
  const cordButton = (node, text, current) =>
    `<button type="button" data-cord="${esc(idOf(node))}"${current ? ' aria-current="true"' : ""}>${esc(text)}</button>`;
  const bandsHtml = (bands) =>
    (bands || [])
      .map(
        (b) =>
          `${b.hex.map((h) => `<span class="swatch" style="background:${h}"></span>`).join("")} ${b.from_cm}–${b.to_cm} cm${b.source && b.source !== "recorded" ? " " + chip(b.source) : ""}`,
      )
      .join("<br>");
  const knotTitle = (k) =>
    `${KNOT_NAMES[k.type] || (k.type_label ? k.type_label[0].toUpperCase() + k.type_label.slice(1) + " knot" : "Knot")}${k.type ? ` (${k.type})` : ""}`;
  const knotShort = (k) =>
    `${k.type || "?"}${k.drawn_turns ? "×" + k.drawn_turns : ""}${k.direction ? " " + k.direction : ""} · ${
      k.position_cm === null ? "no position" : k.position_cm + " cm"
    }`;

  function renderPanel() {
    const node = sel.node;
    if (!node) {
      panel.innerHTML = emptyPanel;
      return;
    }
    if (node === primary) return renderPrimary(node.userData);
    if (sel.knot !== null) return renderKnot(node, sel.knot);
    renderCord(node);
  }
  function renderPrimary(u) {
    panel.innerHTML = `<span class="eyebrow">Primary cord</span>
      <h2 id="panel-title">Primary cord</h2>
      <dl>
        <dt>Length</dt><dd>${u.length_cm} cm ${chip(u.length_source === "recorded" ? "recorded" : "missing")}${u.length_source === "recorded" ? "" : " (drawn to span the groups)"}</dd>
        <dt>Color</dt><dd>${u.color ? esc(u.color) + "<br>" + bandsHtml(u.color_bands) : "not recorded (drawn brown)"}</dd>
        <dt>Ply</dt><dd>${esc(u.twist || "not recorded")}</dd>
        <dt>Groups</dt><dd>${u.group_count}</dd>
      </dl>
      <p class="foot">${EXPANDED ? "In the expanded layout the primary cord spans the columns; its recorded color ranges are stretched to fit." : "Positions along the primary cord are to scale."}</p>`;
  }
  function renderCord(node) {
    const c = node.userData,
      a = c.attachment || {},
      i = stepOf.get(c.cord_id);
    const parent = byId.get(c.parent_cord_id);
    const kids = steps.filter((s) => s.node.userData.parent_cord_id === c.cord_id).map((s) => s.node);
    const term = c.termination;
    const knots = (c.knots || []).length
      ? `<div class="links">${c.knots
          .map(
            (k, ki) =>
              `<button type="button" data-cord="${esc(c.cord_id)}" data-knot="${ki}" title="${esc(knotTitle(k))}">${esc(knotShort(k))}</button>`,
          )
          .join("")}</div>`
      : "none recorded";
    const sum = c.sum_check
      ? `<dt>Subsidiaries sum</dt><dd>${c.sum_check.children_sum ?? "not evaluable"}${c.sum_check.equals_value === null ? "" : c.sum_check.equals_value ? " (equals the value)" : " (differs from the value)"}</dd>`
      : "";
    panel.innerHTML = `<span class="eyebrow">${esc(kindOf(c))}</span>
      <h2 id="panel-title">Cord ${esc(c.label)}${c.direction === "up" ? " · points up" : ""}</h2>
      <dl>
        <dt>Value</dt><dd>${esc(valueText(c, true))}${term && term.length_is_minimum ? ' <span class="chip w">may be incomplete</span>' : ""}</dd>
        <dt>Knots</dt><dd>${knots}</dd>
        <dt>Color</dt><dd>${esc(c.color || "not recorded")} (${esc(c.color_status)})${c.color_bands && c.color_bands.length > 1 ? "<br>" + bandsHtml(c.color_bands) : ""}</dd>
        <dt>Attached</dt><dd>${a.position_cm} cm ${chip(a.position_source)}<br>side: ${esc(SIDES[a.side] || a.side || "not recorded")}</dd>
        <dt>Length</dt><dd>${c.length_cm} cm ${chip(c.length_source)}${term ? `<br>end: ${esc(term.label || term.code)}${term.length_is_minimum ? " — the recorded length is a minimum" : ""}` : ""}</dd>
        <dt>Ply</dt><dd>${esc(c.twist || "not recorded")}</dd>${sum}
      </dl>
      <h3>Relations</h3>
      <div class="links">
        ${i > 1 ? cordButton(steps[i - 1].node, "← " + steps[i - 1].node.userData.label) : ""}
        ${parent ? cordButton(parent, "↑ parent " + parent.userData.label) : cordButton(primary, "↑ primary cord")}
        ${kids.map((k) => cordButton(k, "↓ " + k.userData.label)).join("")}
        ${i < steps.length - 1 ? cordButton(steps[i + 1].node, steps[i + 1].node.userData.label + " →") : ""}
      </div>
      <p class="foot">Source cord <span style="font-family:var(--f-mono)">${esc(c.cord_id)}</span> · group ${esc(c.group_id ?? "none")} · recorded order ${esc(c.order ?? "?")} · part ${i} of ${steps.length - 1} in reading order${c.display_shift_cm ? ` · drawn ${Math.abs(c.display_shift_cm)} cm ${c.display_shift_cm > 0 ? "right" : "left"} of its attachment` : ""}</p>`;
  }
  function renderKnot(node, ki) {
    const c = node.userData,
      k = c.knots[ki];
    const place =
      k.place === null || k.place === undefined ? "not given by the record" : PLACES[k.place] || `10^${k.place}`;
    const past = k.position_cm !== null && k.position_cm > c.length_cm;
    const turns = k.turns_source
      ? `<dt>Turns</dt><dd>${k.drawn_turns ?? "?"} ${chip(k.turns_source)}${k.turns && k.value_type && k.turns !== k.value_type && k.place === 0 ? " (differs from the value)" : ""}</dd>`
      : "";
    panel.innerHTML = `<span class="eyebrow">Knot ${ki + 1} of ${c.knots.length} on cord ${esc(c.label)}</span>
      <h2 id="panel-title">${esc(knotTitle(k))}</h2>
      <dl>
        <dt>Counts</dt><dd>${k.value_type ?? "?"} toward the cord value (${esc(valueText(c, true))})</dd>
        <dt>Place</dt><dd>${esc(place)}</dd>${turns}
        <dt>Position</dt><dd>${k.position_cm === null ? "not recorded (not drawn)" : `${k.position_cm} cm from the attachment ${chip(k.position_source)}`}${past ? ' <span class="chip w">past the recorded cord end</span>' : ""}</dd>
        <dt>Direction</dt><dd>${esc(k.direction || "not recorded")}</dd>
        <dt>Axis</dt><dd>${esc(k.axis || "not recorded")}</dd>
        <dt>Cluster</dt><dd>${esc(k.cluster_id ?? "none")}${k.cluster_ordinal !== null && k.cluster_ordinal !== undefined ? ` (cluster ${k.cluster_ordinal} on the cord)` : ""}</dd>
      </dl>
      <div class="links">
        ${ki > 0 ? `<button type="button" data-cord="${esc(c.cord_id)}" data-knot="${ki - 1}">← knot ${ki}</button>` : ""}
        ${cordButton(node, "↑ cord " + c.label)}
        ${ki < c.knots.length - 1 ? `<button type="button" data-cord="${esc(c.cord_id)}" data-knot="${ki + 1}">knot ${ki + 2} →</button>` : ""}
      </div>
      <p class="foot">Source knot <span style="font-family:var(--f-mono)">${esc(k.knot_id ?? "?")}</span> on cord <span style="font-family:var(--f-mono)">${esc(c.cord_id)}</span>. Place and value follow the record's knot value; the decimal reading is the standard interpretation for numerical cords.</p>`;
  }
  panel.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-cord]");
    if (!b) return;
    const node = b.dataset.cord === "primary_cord" ? primary : byId.get(b.dataset.cord);
    if (node) select(node, b.dataset.knot !== undefined ? +b.dataset.knot : null, { scroll: true });
  });

  // --- selection -----------------------------------------------------------------------------
  function select(node, knot = null, opts = {}) {
    if (node && tl) {
      const i = stepOf.get(idOf(node));
      if (tl.progressOf(i) < 1 && !(opts.quiet && tl.playing)) {
        tl.seek(i); // selecting a cord that is not drawn yet draws everything up to it
        applyTimeline();
      }
    }
    if (knot !== null && node && !(node.userData.knots && node.userData.knots[knot])) knot = null;
    sel.node = node;
    sel.knot = knot;
    sel.byFollow = false;
    sel.focus = new Set();
    if (node && node !== primary) {
      for (let n = node; n; n = byId.get(n.userData.parent_cord_id)) sel.focus.add(n.userData.cord_id);
      const down = (id) =>
        steps.forEach((s) => {
          if (s.node.userData.parent_cord_id === id) {
            sel.focus.add(s.id);
            down(s.id);
          }
        });
      down(node.userData.cord_id);
    }
    const disp = node && knot !== null ? node.userData.knots[knot].display : null;
    marker.visible = Boolean(disp);
    if (disp) {
      marker.position.fromArray(disp.at);
      marker.scale.setScalar(EXPANDED ? 0.0055 : 0.0028);
    }
    applyColors();
    renderPanel();
    listItems.forEach((li) => {
      const b = li.firstElementChild;
      if (node && li.dataset.id === idOf(node)) {
        b.setAttribute("aria-current", "true");
        if (opts.scroll) scrollList(li);
      } else b.removeAttribute("aria-current");
    });
    if (node && !opts.quiet) {
      const u = node.userData;
      announce(
        node === primary
          ? "Primary cord selected."
          : knot !== null
            ? `Knot ${knot + 1} of cord ${u.label} selected.`
            : `${kindOf(u)} ${u.label} selected, value ${valueText(u, true)}.`,
      );
    }
  }

  // --- cord list -----------------------------------------------------------------------------
  let listItems = [];
  // Keep an entry visible by scrolling the list only (scrollIntoView would also move the page).
  function scrollList(li) {
    const ol = $("structure");
    const top = li.offsetTop, // the list is the offset parent (position: relative)
      bottom = top + li.offsetHeight;
    if (top < ol.scrollTop) ol.scrollTop = top;
    else if (bottom > ol.scrollTop + ol.clientHeight) ol.scrollTop = bottom - ol.clientHeight;
  }
  function buildList() {
    const ol = $("structure");
    ol.innerHTML = steps
      .map((s) => {
        const u = s.node.userData,
          isRoot = s.node === primary || !byId.has(u.parent_cord_id);
        const label = s.node === primary ? "—" : u.label;
        const kind = s.node === primary ? "Primary cord" : kindOf(u);
        const value = s.node === primary ? "" : valueText(u);
        return `<li data-id="${esc(s.id)}" class="${isRoot ? "" : "sub-cord"}"><button type="button"><span>${esc(label)}</span><span class="kind">${esc(kind)}</span><span>${esc(value)}</span></button></li>`;
      })
      .join("");
    listItems = Array.from(ol.children);
    $("structure-count").textContent = `${steps.length - 1} cords`;
    ol.addEventListener("click", (e) => {
      const li = e.target.closest("li");
      if (!li) return;
      if (tl.playing) pause();
      select(li.dataset.id === "primary_cord" ? primary : byId.get(li.dataset.id));
    });
    ol.addEventListener("keydown", (e) => {
      // Arrow keys move between list entries (the buttons stay in the Tab order too).
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      const li = e.target.closest("li");
      const next = li && (e.key === "ArrowDown" ? li.nextElementSibling : li.previousElementSibling);
      if (next) {
        e.preventDefault();
        e.stopPropagation();
        next.firstElementChild.focus();
      }
    });
  }

  // --- controls ------------------------------------------------------------------------------
  const modeSel = $("mode"),
    setsBox = $("sets"),
    setMsg = $("setmsg"),
    subs = $("subs");
  function applySets() {
    const { sets, unknown } = parseSets(setsBox.value);
    state.sets = sets;
    state.subs = subs.checked;
    setMsg.hidden = !unknown.length;
    setMsg.textContent = unknown.length
      ? `Not found in this record: ${[...new Set(unknown)].slice(0, 12).join(", ")}`
      : "";
    state.mode = modeSel.value = "sets";
    applyColors();
  }
  let down = null;
  canvas.addEventListener("pointerdown", (e) => {
    down = e.button === 0 ? [e.clientX, e.clientY] : null; // only a primary-button click selects
  });
  canvas.addEventListener("pointerup", (e) => {
    // A click (not a drag) picks a knot, a cord or the primary cord; empty space clears the selection.
    const click = model && down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) <= 6;
    down = null;
    if (!click) return;
    pointerRay(e);
    const hit = pick();
    const node = hit ? nodeOf(hit.object) : null;
    if (tl && tl.playing && node) pause(); // inspecting stops the sequence where it is
    let knot = null;
    const name = hit ? hit.object.material.name || "" : "";
    if (node && node !== primary && /^knot_/.test(name)) {
      const part = name === "knot_recorded_position" ? "recorded" : "inferred";
      let best = Infinity;
      node.userData.knots.forEach((k, ki) => {
        if (!k.display || k.display.part !== part) return;
        const d = hit.point.distanceToSquared(new THREE.Vector3().fromArray(k.display.at));
        if (d < best) {
          best = d;
          knot = ki;
        }
      });
    }
    select(node, knot, { scroll: true });
  });
  modeSel.onchange = () => {
    state.mode = modeSel.value;
    applyColors();
  };
  const toggle = (id, key, apply) =>
    ($(id).onclick = () => {
      state[key] = !state[key];
      $(id).setAttribute("aria-pressed", state[key]);
      apply();
    });
  toggle("labels", "labels", () => {
    if (labels) labels.visible = state.labels;
    invalidate();
  });
  toggle("dim", "dim", applyColors);
  $("follow").onchange = (e) => (state.follow = e.target.checked);
  $("fit").onclick = () => frameView();
  $("front").onclick = () => frameView(new THREE.Vector3(0, 0, 1));
  $("oblique").onclick = () => frameView(new THREE.Vector3(0.55, 0.35, 1));
  $("zin").onclick = () => zoomAt(0.7);
  $("zout").onclick = () => zoomAt(1 / 0.7);
  $("apply").onclick = () => model && applySets();
  subs.onchange = () => {
    state.subs = subs.checked;
    if (state.mode === "sets") applyColors();
  };
  // Transport actions. With Follow on, stepping one cord forward or back selects that cord;
  // start over, show all and play leave the selection to the playback itself.
  const timelineAction = (fn, selects) => () => {
    if (!tl) return;
    fn();
    applyTimeline();
    if (selects && state.follow && tl.current() >= 0) select(steps[tl.current()].node, null, { scroll: true });
  };
  const bindTimeline = () => {
    $("play").onclick = timelineAction(tl.toggle);
    $("reset").onclick = timelineAction(tl.reset);
    $("back").onclick = timelineAction(tl.stepBack, true);
    $("next").onclick = timelineAction(tl.stepForward, true);
    $("all").onclick = timelineAction(tl.showAll);
    $("scrub").oninput = (e) => {
      tl.seek(+e.target.value - 1);
      applyTimeline();
    };
    $("speed").onchange = (e) => tl.setSpeed(+e.target.value);
  };

  // Keyboard: navigation in reading order and the cord hierarchy (outside text fields and menus).
  document.addEventListener("keydown", (e) => {
    if (!model || e.altKey || e.ctrlKey || e.metaKey) return;
    const t = e.target;
    if (t.closest && t.closest("textarea, input, select")) return;
    const current = sel.node ? stepOf.get(idOf(sel.node)) : Math.max(0, tl.current());
    const go = (i) => select(steps[Math.max(0, Math.min(steps.length - 1, i))].node, null, { scroll: true });
    const u = sel.node && sel.node !== primary ? sel.node.userData : null;
    let handled = true;
    if (e.key === " " && !(t.closest && t.closest("button"))) timelineAction(tl.toggle)();
    else if (e.key === "ArrowRight") go(sel.node ? current + 1 : current);
    else if (e.key === "ArrowLeft") go(current - 1);
    else if (e.key === "ArrowUp" && u) select(byId.get(u.parent_cord_id) || primary, null, { scroll: true });
    else if (e.key === "ArrowDown" && sel.node) {
      const kid = steps.find((s) => s.node.userData.parent_cord_id === idOf(sel.node));
      if (kid) select(kid.node, null, { scroll: true });
    } else if ((e.key === "]" || e.key === "[") && u && u.knots.length) {
      const k = sel.knot === null ? (e.key === "]" ? 0 : u.knots.length - 1) : sel.knot + (e.key === "]" ? 1 : -1);
      select(sel.node, Math.max(0, Math.min(u.knots.length - 1, k)));
    } else if (e.key === "Home") timelineAction(tl.reset)();
    else if (e.key === "End") timelineAction(tl.showAll)();
    else if (e.key === "Escape") select(null);
    else handled = false;
    if (handled) e.preventDefault();
  });

  // --- load ----------------------------------------------------------------------------------
  const preset = QUIPU.highlights || {};
  if (preset.sets && preset.sets.length) {
    setsBox.value = preset.sets
      .map((s) => `${s.label || "Set"}: ${Array.isArray(s.cords) ? s.cords.join(", ") : s.cords}`)
      .join("\n");
    subs.checked = preset.include_subsidiaries !== false;
    $("sets-panel").open = true;
  }
  const bytes = Uint8Array.from(atob(QUIPU.glb), (ch) => ch.charCodeAt(0));
  new THREE.GLTFLoader().parse(
    bytes.buffer,
    "",
    (gltf) => {
      model = gltf.scene;
      model.updateMatrixWorld(true);
      model.traverse((o) => {
        if (o.userData && o.userData.cord_id) nodes.push(o);
        else if (o.name === "primary_cord" && o.userData && o.userData.length_cm !== undefined) primary = o;
        if (!o.isMesh) return;
        o.material = o.material.clone(); // one material per mesh so each cord can be recolored
        o.material.userData.base = { opacity: o.material.opacity, transparent: o.material.transparent };
        o.material.bumpMap = PLY;
        o.material.bumpScale = /^knot_/.test(o.material.name || "") ? 0.35 : 0.7;
      });
      [primary, ...nodes].forEach((n) => {
        if (!n) return;
        const parts = {};
        n.traverse((o) => {
          if (!o.isMesh) return;
          const name = o.material.name || "";
          if (name === "knot_recorded_position") parts.known = o;
          else if (name === "knot_inferred_position") parts.inferred = o;
          else parts.cord = o;
        });
        n.userData.parts = parts;
      });
      byId = new Map(nodes.map((c) => [c.userData.cord_id, c]));
      nodes.forEach((c) => box.expandByObject(c));
      if (box.isEmpty()) box.setFromObject(model);
      addLabels();
      scene3.add(model);

      const order = TL.buildSequence(nodes.map((n) => n.userData));
      steps = [primary, ...order.map((id) => byId.get(id))].filter(Boolean).map((node) => ({
        id: idOf(node),
        node,
        knots: (node.userData.knots || []).map((k, i) => (k.display ? i : -1)).filter((i) => i >= 0),
      }));
      stepOf = new Map(steps.map((s, i) => [s.id, i]));
      canvas.setAttribute(
        "aria-label",
        `3D model of ${document.title.replace(" · 3D quipu", "")}: ${nodes.length} cords. Use the cord list for keyboard access.`,
      );
      buildList();
      tl = TL.createTimeline(steps.length, { start: REDUCED ? steps.length : 0 });
      bindTimeline();
      status.hidden = true;
      if (setsBox.value) applySets();
      else applyColors();
      resize();
      frameView();
      applyTimeline(true);
      if (!REDUCED) tl.play(); // draw the quipu part by part; reduced motion shows it complete
      updateTransport();
    },
    (err) => {
      status.textContent = "The model could not be read: " + err;
    },
  );

  // Render only when something changed: camera, playback, selection or colors.
  let last = performance.now();
  (function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.1, ((now || last) - last) / 1000);
    last = now || last;
    if (tl && tl.playing && tl.tick(dt)) applyTimeline();
    if (controls.update()) needsRender = true;
    if (needsRender) {
      renderer.render(scene3, camera);
      needsRender = false;
    }
  })();
})();
