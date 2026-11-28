// Quipu viewer. Reads QUIPU = {layout, glb (base64 .glb), highlights} set by Quipu.html().
(function () {
  const status = document.getElementById("status");
  if (!window.THREE || !THREE.GLTFLoader || !THREE.OrbitControls) {
    status.textContent = "The 3D library could not load. Check the network connection and reload the page.";
    return;
  }
  const EXPANDED = QUIPU.layout === "expanded";
  document.getElementById("layout-note").textContent = EXPANDED
    ? "Expanded layout: every cord, subsidiaries included, hangs in its own column in recorded order, so none sits in front of another (horizontal spacing is not to scale)."
    : "Measured layout: pendants sit at their attachment positions on the primary cord, which are often interpolated or set by order (the cord record says which); tight groups are widened just enough to avoid contact.";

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

  // --- scene, camera, lights -----------------------------------------------------------------
  const canvas = document.getElementById("view");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  const scene3 = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.0005, 50);
  scene3.add(new THREE.HemisphereLight(0xfff6ea, 0x7a847e, 0.9));
  const key = new THREE.DirectionalLight(0xfff1dc, 1.05);
  key.position.set(1.5, 2.5, 3);
  scene3.add(key);
  const rim = new THREE.DirectionalLight(0xdfe9ff, 0.5);
  rim.position.set(-2.5, 1, -2);
  scene3.add(rim);
  const low = new THREE.DirectionalLight(0xffffff, 0.25);
  low.position.set(0, -3, 1);
  scene3.add(low);

  let model = null,
    cords = [],
    byId = new Map(),
    labels = null,
    box = new THREE.Box3(),
    selected = null,
    maxDist = 20;
  const state = { mode: "recorded", sets: [], subs: true };

  // Zoom toward the pointer. Registered before OrbitControls so it replaces its centre-only wheel zoom.
  const ray = new THREE.Raycaster(),
    ptr = new THREE.Vector2();
  function pointerRay(e) {
    const r = canvas.getBoundingClientRect();
    ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
  }
  function zoomAt(factor, e) {
    let p = controls.target.clone();
    if (e) {
      pointerRay(e);
      const hit = model && ray.intersectObject(model, true).find((h) => !h.object.isSprite);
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

  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); // follows browser zoom and moves between screens
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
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

  function addLabels() {
    // About 0.55 cm tall in the expanded layout (column pitch 1.4 cm), smaller when measured.
    const h = EXPANDED ? 0.0055 : 0.0024;
    labels = new THREE.Group();
    cords.forEach((c) => {
      const u = c.userData,
        dy = u.direction === "up" ? 1 : -1,
        [x, y, z] = u.display_start;
      if (u.level === 1) {
        // order tag on the other side of the primary cord
        const s = tag(u.label, true, h);
        s.position.set(x, -dy * (EXPANDED ? 0.011 : 0.006), z);
        labels.add(s);
      } else if (EXPANDED) {
        // subsidiary tag just past its tie
        const s = tag(u.label, true, 0.8 * h);
        s.position.set(x + 0.006, y - dy * 0.75 * h, z);
        labels.add(s);
      }
      const v = tag(valueText(u), false, h);
      v.position.set(u.display_end[0], u.display_end[1] + dy * 1.3 * h, u.display_end[2]);
      labels.add(v);
    });
    model.add(labels);
  }

  // --- similarity sets -----------------------------------------------------------------------
  function parseSets(text) {
    const sets = [],
      unknown = [];
    const byLabel = new Map(); // a label can repeat (cords whose parent is not in the record restart at 1)
    cords.forEach((c) => byLabel.set(c.userData.label, [...(byLabel.get(c.userData.label) || []), c.userData.cord_id]));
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

  // --- coloring ------------------------------------------------------------------------------
  function cordOf(obj) {
    while (obj && !(obj.userData && obj.userData.cord_id)) obj = obj.parent;
    return obj;
  }
  function applyColors() {
    if (!model) return;
    const accent = css("--accent");
    model.traverse((o) => {
      if (!o.isMesh) return;
      const mt = o.material,
        base = mt.userData.base,
        name = mt.name || "";
      const cord = cordOf(o),
        inferred = name === "cord_imputed_length" || name === "knot_inferred_position",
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
    });
    drawLegend();
  }
  function drawLegend() {
    const key = (color, text) => `<span><i style="background:${color}"></i>${text}</span>`;
    let html;
    if (state.mode === "recorded")
      html =
        key(
          "repeating-linear-gradient(45deg,#a86540 0 4px,#f4f4f4 4px 8px)",
          "recorded colors (barber pole and mottled patterns as recorded)",
        ) +
        key("#808080", "code not in palette") +
        key("#cccbc6", "no color recorded") +
        key("var(--fg);opacity:.35", "translucent: imputed length or inferred knot position");
    else if (state.mode === "group") {
      const n = new Set(cords.map((c) => c.userData.root_group_index)).size;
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
        : `<span>Write sets in the panel on the right and press “Color sets”.</span>`;
    document.getElementById("legend").innerHTML = html;
  }

  // --- cord record panel ---------------------------------------------------------------------
  const panel = document.getElementById("panel"),
    emptyPanel = panel.innerHTML;
  function select(node) {
    if (selected)
      selected.traverse((o) => {
        if (o.isMesh) o.material.emissive.setRGB(0, 0, 0);
      });
    selected = node;
    if (!node) {
      panel.innerHTML = emptyPanel;
      return;
    }
    node.traverse((o) => {
      if (o.isMesh) o.material.emissive.set(css("--accent"));
    });
    const c = node.userData,
      a = c.attachment || {};
    const value = valueText(c, true);
    const knots = (c.knots || []).length
      ? c.knots
          .map(
            (k) =>
              `${esc(k.type || "?")}${k.turns ? " ×" + k.turns : ""}${k.direction ? " " + k.direction : ""} ${k.position_cm === null ? "position not recorded" : `at ${k.position_cm} cm${k.position_cm > c.length_cm ? " (past the cord end)" : ""}`} ${chip(k.position_source)}`,
          )
          .join("<br>")
      : "none recorded";
    const orphan = c.parent_cord_id && !byId.has(c.parent_cord_id);
    const kind = orphan
      ? `Level-${c.level} cord (parent not in this record)`
      : c.level === 1
        ? "Pendant"
        : c.level < 0
          ? "Top-cord branch"
          : "Level-" + c.level + " subsidiary";
    const sum = c.sum_check
      ? `<dt>Children sum</dt><dd>${c.sum_check.children_sum ?? "not evaluable"}${c.sum_check.equals_value === null ? "" : c.sum_check.equals_value ? " (equals value)" : " (differs)"}</dd>`
      : "";
    panel.innerHTML = `<span class="eyebrow">Cord record</span>
    <h2>${kind} ${esc(c.label)}${c.direction === "up" ? " · points up" : ""}</h2>
    <dl>
      <dt>Value</dt><dd>${esc(value)}</dd>
      <dt>Color</dt><dd>${esc(c.color || "not recorded")} (${esc(c.color_status)})</dd>
      <dt>Attachment</dt><dd>${a.position_cm} cm ${chip(a.position_source)} · side ${esc(a.side || "unknown")}</dd>
      <dt>Length</dt><dd>${c.length_cm} cm ${chip(c.length_source)}</dd>
      <dt>Twist</dt><dd>${esc(c.twist || "unknown")}</dd>
      <dt>Knots</dt><dd>${knots}</dd>${sum}
    </dl>
    <p class="foot">Source cord: <span style="font-family:var(--f-mono)">${esc(c.cord_id)}</span></p>`;
  }

  // --- controls ------------------------------------------------------------------------------
  const modeSel = document.getElementById("mode"),
    setsBox = document.getElementById("sets");
  const setMsg = document.getElementById("setmsg"),
    subs = document.getElementById("subs"),
    lbl = document.getElementById("labels");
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
    // a click (not a drag) picks the nearest cord; the primary cord or empty space clears the panel
    const click = model && down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) <= 4;
    down = null;
    if (!click) return;
    pointerRay(e);
    const hit = ray.intersectObject(model, true).find((h) => !h.object.isSprite);
    select(hit ? cordOf(hit.object) : null);
  });
  modeSel.onchange = () => {
    state.mode = modeSel.value;
    applyColors();
  };
  lbl.onclick = () => {
    if (!labels) return;
    labels.visible = !labels.visible;
    lbl.setAttribute("aria-pressed", labels.visible);
  };
  document.getElementById("fit").onclick = () => frameView();
  document.getElementById("front").onclick = () => frameView(new THREE.Vector3(0, 0, 1));
  document.getElementById("oblique").onclick = () => frameView(new THREE.Vector3(0.55, 0.35, 1));
  document.getElementById("zin").onclick = () => zoomAt(0.7);
  document.getElementById("zout").onclick = () => zoomAt(1 / 0.7);
  document.getElementById("apply").onclick = () => {
    if (model) applySets();
  };
  subs.onchange = () => {
    state.subs = subs.checked;
    if (state.mode === "sets") applyColors();
  };
  addEventListener("resize", resize);

  // --- load ----------------------------------------------------------------------------------
  const preset = QUIPU.highlights || {};
  if (preset.sets && preset.sets.length) {
    setsBox.value = preset.sets
      .map((s) => `${s.label || "Set"}: ${Array.isArray(s.cords) ? s.cords.join(", ") : s.cords}`)
      .join("\n");
    subs.checked = preset.include_subsidiaries !== false;
  }
  const bytes = Uint8Array.from(atob(QUIPU.glb), (ch) => ch.charCodeAt(0));
  new THREE.GLTFLoader().parse(
    bytes.buffer,
    "",
    (gltf) => {
      model = gltf.scene;
      model.updateMatrixWorld(true);
      model.traverse((o) => {
        if (o.userData && o.userData.cord_id) cords.push(o);
        if (!o.isMesh) return;
        o.material = o.material.clone(); // one material per mesh so each cord can be recolored
        o.material.userData.base = { opacity: o.material.opacity, transparent: o.material.transparent };
        o.material.emissiveIntensity = 0.5; // selection glow strength
        o.material.bumpMap = PLY;
        o.material.bumpScale = /^knot_/.test(o.material.name || "") ? 0.35 : 0.7;
      });
      byId = new Map(cords.map((c) => [c.userData.cord_id, c]));
      cords.forEach((c) => box.expandByObject(c));
      if (box.isEmpty()) box.setFromObject(model);
      addLabels();
      scene3.add(model);
      status.hidden = true;
      if (setsBox.value) applySets();
      else applyColors();
      resize();
      frameView();
    },
    (err) => {
      status.textContent = "The model could not be read: " + err;
    },
  );
  (function loop() {
    requestAnimationFrame(loop);
    controls.update();
    renderer.render(scene3, camera);
  })();
})();
