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
  $("layout-note").textContent = EXPANDED
    ? "Expanded layout · recorded cord order, with wider spacing between catalog groups."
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
  function lightScene(scene) {
    scene.add(new THREE.HemisphereLight(0xffffff, 0xa4a4a4, 0.9));
    [
      [0xffffff, 1.05, [1.5, 2.5, 3]],
      [0xffffff, 0.5, [-2.5, 1, -2]],
      [0xffffff, 0.25, [0, -3, 1]],
    ].forEach(([color, strength, p]) => {
      const light = new THREE.DirectionalLight(color, strength);
      light.position.set(...p);
      scene.add(light);
    });
  }
  lightScene(scene3);

  let needsRender = true;
  let frame = null,
    lastFrame = null;
  function requestFrame() {
    if (frame === null) frame = requestAnimationFrame(drawFrame);
  }
  function invalidate() {
    needsRender = true;
    requestFrame();
  }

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
  const state = {
    mode: "recorded",
    sets: [],
    subs: true,
    labels: false,
    groupBoxes: true,
    dim: false,
    follow: true,
    tool: "pan", // Background drag; grabbing a cord always takes priority.
    simMetric: "combined",
  };
  const sel = { node: null, knot: null, group: null, focus: new Set(), byFollow: false };
  let physList = [],
    physById = new Map(),
    grabState = null,
    physicsActive = false,
    wave = null,
    groupBoxesGroup = null,
    groupBoxItems = [];
  const simGroups = QUIPU.groups || [];
  const groupOf = new Map(simGroups.flatMap((g) => g.member_ids.map((id) => [id, g])));
  const restBounds = new Map();
  const pickMeshes = [];
  const boxMeshes = [];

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
  const pick = () => ray.intersectObjects(pickMeshes, false).find((hit) => shown(hit.object));
  function zoomAt(factor, e) {
    let p = controls.target.clone();
    if (e) {
      pointerRay(e);
      ray.ray.intersectPlane(
        new THREE.Plane().setFromNormalAndCoplanarPoint(camera.getWorldDirection(new THREE.Vector3()), controls.target),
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
  controls.enablePan = true;
  controls.panSpeed = 1.25;
  controls.screenSpacePanning = true;
  controls.addEventListener("change", invalidate);

  function setDragTool(nextTool) {
    state.tool = nextTool;
    if (nextTool === "pan") {
      // Left-drag on empty canvas pans freely UP, DOWN, LEFT, RIGHT; right-drag rotates 3D!
      controls.mouseButtons.LEFT = THREE.MOUSE.PAN;
      controls.mouseButtons.RIGHT = THREE.MOUSE.ROTATE;
    } else {
      // Classic Rotate mode: left-drag orbits 3D; right-drag or Shift-drag pans!
      controls.mouseButtons.LEFT = THREE.MOUSE.ROTATE;
      controls.mouseButtons.RIGHT = THREE.MOUSE.PAN;
    }
    document.querySelectorAll(".tool-seg button[data-tool]").forEach((b) => {
      b.setAttribute("aria-pressed", String(b.dataset.tool === nextTool));
    });
    canvas.style.cursor = nextTool === "pan" ? "move" : "grab";
  }

  function panCameraBy(dxFrac, dyFrac) {
    const dist = camera.position.distanceTo(controls.target);
    const step = Math.max(0.015, dist * 0.22);
    const right = new THREE.Vector3();
    const up = new THREE.Vector3();
    camera.matrixWorld.extractBasis(right, up, new THREE.Vector3());
    const delta = new THREE.Vector3().addScaledVector(right, dxFrac * step).addScaledVector(up, dyFrac * step);
    camera.position.add(delta);
    controls.target.add(delta);
    controls.update();
    invalidate();
  }

  let lastViewSize = "";
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, nodes.length > 150 ? 1 : 1.5));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (model && lastViewSize !== `${w}x${h}`) frameView(camera.position.clone().sub(controls.target));
    lastViewSize = `${w}x${h}`;
    invalidate();
  }
  new ResizeObserver(resize).observe(canvas);

  function frameView(dir, bounds = box) {
    if (bounds.isEmpty()) return;
    const center = bounds.getCenter(new THREE.Vector3());
    const normal = (dir && dir.lengthSq() ? dir : new THREE.Vector3(0, 0, 1)).clone().normalize();
    const right = new THREE.Vector3().crossVectors(camera.up, normal).normalize();
    const up = new THREE.Vector3().crossVectors(normal, right);
    const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const fill = 0.82;
    let dist = 0.035;
    for (const x of [bounds.min.x, bounds.max.x])
      for (const y of [bounds.min.y, bounds.max.y])
        for (const z of [bounds.min.z, bounds.max.z]) {
          const offset = new THREE.Vector3(x, y, z).sub(center);
          dist = Math.max(
            dist,
            offset.dot(normal) +
              Math.max(Math.abs(offset.dot(up)) / t, Math.abs(offset.dot(right)) / (t * camera.aspect)) / fill,
          );
        }
    camera.position.copy(center).addScaledVector(normal, dist);
    camera.near = Math.max(0.0002, dist / 500);
    camera.far = Math.max(50, dist * 30);
    camera.updateProjectionMatrix();
    maxDist = Math.max(dist, box.getSize(new THREE.Vector3()).length()) * 6;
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
  const matchPreviews = createMatchPreviews(lightScene, PLY);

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
      if (order) labels.add(order);
      c.add(value);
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
  // Helper: cache boosted vivid vertex colors without altering the exact recorded original attribute
  const _tmpCol = new THREE.Color();
  const _tmpHsl = { h: 0, s: 0, l: 0 };
  function syncVertexColorVariant(mesh, useVivid) {
    const geo = mesh.geometry;
    if (!geo || !geo.attributes || !geo.attributes.color) return;
    if (!geo.userData.colorOrig) {
      geo.userData.colorOrig = geo.attributes.color;
    }
    if (useVivid) {
      if (!geo.userData.colorVivid) {
        const src = geo.userData.colorOrig;
        const arr = new Float32Array(src.array.length);
        for (let i = 0; i < src.count; i++) {
          _tmpCol.setRGB(src.getX(i), src.getY(i), src.getZ(i)).convertLinearToSRGB();
          _tmpCol.getHSL(_tmpHsl);
          // Boost chromaticity on aged natural dyes so subtle greens, blues, ochres & reds stand out clearly
          const ns = _tmpHsl.s < 0.04 ? _tmpHsl.s : Math.min(1, _tmpHsl.s * 1.78 + 0.06);
          const nl = Math.min(0.95, _tmpHsl.l < 0.48 ? _tmpHsl.l * 1.24 + 0.05 : _tmpHsl.l * 1.04);
          _tmpCol.setHSL(_tmpHsl.h, ns, nl).convertSRGBToLinear();
          arr[i * 3] = _tmpCol.r;
          arr[i * 3 + 1] = _tmpCol.g;
          arr[i * 3 + 2] = _tmpCol.b;
        }
        geo.userData.colorVivid = new THREE.BufferAttribute(arr, 3);
      }
      if (geo.attributes.color !== geo.userData.colorVivid) {
        geo.setAttribute("color", geo.userData.colorVivid);
        geo.attributes.color.needsUpdate = true;
      }
    } else if (geo.attributes.color !== geo.userData.colorOrig) {
      geo.setAttribute("color", geo.userData.colorOrig);
      geo.attributes.color.needsUpdate = true;
    }
  }

  function applyColors() {
    if (!model) return;
    const accent = css("--accent");
    const isVivid = state.mode === "vivid";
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
      if (cord && state.mode === "group") {
        const group = groupOf.get(cord.userData.cord_id);
        color = group ? CAT[(group.number - 1) % CAT.length] : DIM;
      } else if (cord && state.mode === "inferred") {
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
      // Focus: the selection (cord or catalog group) and its ancestors and subsidiaries keep their look;
      // other cords fade (not while the sequence plays, so the quipu stays readable as it is drawn).
      if (
        cord &&
        (sel.node || sel.group !== null) &&
        state.dim &&
        !(tl && tl.playing) &&
        !sel.focus.has(cord.userData.cord_id)
      ) {
        opacity = Math.min(opacity, 0.33);
        transparent = true;
      }
      if (mt.vertexColors !== !color || mt.transparent !== transparent) mt.needsUpdate = true; // new shader needed
      if (color) {
        mt.vertexColors = false;
        mt.color.set(color).convertSRGBToLinear(); // hex colors are sRGB, like the legend swatches
        if (/^knot_/.test(name)) mt.color.multiplyScalar(0.62); // knots a shade darker so they stand out
      } else {
        syncVertexColorVariant(o, isVivid);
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
    updateGroupBoxStyles();
    drawLegend();
    invalidate();
  }

  function applySelectionColors(previousNode) {
    if (state.dim) {
      applyColors();
      return;
    }
    const accent = css("--accent");
    for (const node of new Set([previousNode, sel.node])) {
      if (!node) continue;
      const selected = node === sel.node;
      for (const mesh of Object.values(node.userData.parts)) {
        mesh.material.emissive.set(selected ? accent : "#000000");
        mesh.material.emissiveIntensity = selected ? (sel.knot === null ? 0.5 : 0.2) : 0;
      }
    }
    updateGroupBoxStyles();
    invalidate();
  }
  function drawLegend() {
    const key = (color, text) => `<span><i style="background:${color}"></i>${text}</span>`;
    let html;
    if (state.mode === "recorded" || state.mode === "vivid")
      html =
        key(
          "repeating-linear-gradient(45deg,#a86540 0 4px,#2f9e44 4px 8px)",
          state.mode === "vivid"
            ? "recorded Ascher colors (contrast/saturation boosted for visibility)"
            : "recorded Ascher colors and ranges",
        ) +
        key("#808080", "unresolved color or unlocated range") +
        key("#cccbc6", "no color recorded") +
        key("var(--fg);opacity:.35", "translucent: imputed length or inferred knot position");
    else if (state.mode === "group") {
      const n = simGroups.length;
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
      u.tags[1].visible = state.labels && p >= 1;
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
    lastTransport = "",
    wasPlaying = false;
  function updateTransport() {
    const n = steps.length,
      drawn = Math.floor(tl.pos),
      cur = tl.current();
    const transport = `${drawn}/${cur}/${tl.playing}`;
    if (lastTransport === transport) return;
    lastTransport = transport;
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
      if (!tl.playing) renderSimilarPanel();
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
  const colorKind = {
    solid: "Solid",
    mottled: "Mottled fibers",
    barber_pole: "Twisted colors",
    other: "Complex notation",
    components_only: "Recorded components · arrangement uncertain",
    components_partial: "Partially identified components",
  };
  function colorDetails(u) {
    if (!u.color) return "Not recorded";
    const intervals = u.color_intervals || [];
    const unlocated = u.color_bands?.some((b) => b.mode === "unlocated");
    return (
      `<code>${esc(u.color)}</code>${u.color_status === "partial" ? " · partial" : ""}` +
      intervals
        .map((iv) => {
          const mode = iv.text.includes(":") && iv.text.includes("-") ? "other" : iv.mode;
          const components = iv.components
            .map((component) => {
              const hex = /^#[0-9a-f]{6}$/i.test(component.hex) ? component.hex : "#808080";
              return `<span class="color-component"><span class="swatch" style="background:${hex}"></span>${esc(component.code)}${component.description ? " · " + esc(component.description) : ""}</span>`;
            })
            .join(" ");
          const range = iv.range_cm ? `${iv.range_cm[0]}–${iv.range_cm[1]} cm` : "";
          const source = iv.component_expression ? ` · source components ${esc(iv.component_expression)}` : "";
          return `<div class="color-interval"><strong>${colorKind[mode] || "Unresolved"}</strong>${range ? " · " + range : ""}${source}<br>${components}</div>`;
        })
        .join("") +
      (unlocated ? '<p class="foot">Gray sections have no reliable color range.</p>' : "")
    );
  }
  const knotTitle = (k) =>
    `${KNOT_NAMES[k.type] || (k.type_label ? k.type_label[0].toUpperCase() + k.type_label.slice(1) + " knot" : "Knot")}${k.type ? ` (${k.type})` : ""}`;
  const knotShort = (k) =>
    `${k.type || "?"}${k.drawn_turns ? "×" + k.drawn_turns : ""}${k.direction ? " " + k.direction : ""} · ${
      k.position_cm === null ? "no position" : k.position_cm + " cm"
    }`;

  function renderPanel() {
    const node = sel.node;
    if (!node) {
      const group = simGroups.find((g) => g.number === sel.group);
      if (!group) {
        panel.innerHTML = emptyPanel;
        return;
      }
      const cords = group.cord_ids.map((id) => byId.get(id)).filter(Boolean);
      const missing = cords.filter((c) => c.userData.value == null).map((c) => c.userData.label);
      panel.innerHTML = `<span class="eyebrow">Catalog group</span>
        <h2 id="panel-title">G${group.number} · ${group.source_group_id}</h2>
        <dl><dt>Pendants</dt><dd>${group.size}</dd><dt>Subsidiaries</dt><dd>${group.subs}</dd>
        <dt>Pendant total</dt><dd>${group.total?.toLocaleString("en") ?? "Unavailable"}</dd>
        ${missing.length ? `<dt>Missing values</dt><dd>${missing.length} · ${esc(missing.join(", "))}</dd>` : ""}
        ${missing.length && group.observed_sum != null ? `<dt>Known values sum</dt><dd>${group.observed_sum.toLocaleString("en")}</dd>` : ""}</dl>`;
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
        <dt>Color</dt><dd>${colorDetails(u)}</dd>
        <dt>Ply</dt><dd>${esc(u.twist || "not recorded")}</dd>
        <dt>Groups</dt><dd>${simGroups.length}</dd>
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
        <dt>Color</dt><dd>${colorDetails(c)}</dd>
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

  // --- cord spring-pendulum physics (touch, grab & swing real .glb cords) --------------------
  function setupCordPhysics() {
    physList = [];
    physById = new Map();
    const roots = [];
    const subs = [];
    nodes.forEach((c) => {
      if (byId.has(c.userData.parent_cord_id)) subs.push(c);
      else roots.push(c);
    });
    // Sort subsidiaries by level so parent pivots always update before their children
    subs.sort((a, b) => (a.userData.level || 2) - (b.userData.level || 2));
    [...roots, ...subs].forEach((c) => {
      const st = c.userData.display_start || [0, 0, 0];
      const en = c.userData.display_end || [st[0], st[1] - 0.2, st[2]];
      const pivot = new THREE.Group();
      pivot.position.set(st[0], st[1], st[2]);
      const parentObj = c.parent || model;
      parentObj.add(pivot);
      pivot.add(c);
      c.position.set(-st[0], -st[1], -st[2]);
      const len = Math.max(0.04, Math.hypot(en[0] - st[0], en[1] - st[1], en[2] - st[2]));
      const phys = {
        cord: c,
        pivot,
        st: new THREE.Vector3(st[0], st[1], st[2]),
        len,
        dy: c.userData.direction === "up" ? 1 : -1,
        rx: 0,
        rz: 0,
        vx: 0,
        vz: 0,
        parentId: byId.has(c.userData.parent_cord_id) ? c.userData.parent_cord_id : null,
      };
      physList.push(phys);
      physById.set(c.userData.cord_id, phys);
    });
  }

  function stepCordPhysics(dt) {
    if (!physicsActive) return false;
    const stepDt = Math.min(0.033, Math.max(0.002, dt));
    const k = 28.0; // spring stiffness
    const damp = 4.6; // realistic textile damping
    let moving = false;
    let needsStep = false;
    const tmp = new THREE.Vector3();

    for (const p of physList) {
      if (p.parentId) {
        const parentNode = byId.get(p.parentId);
        if (parentNode) {
          parentNode.updateMatrixWorld(true);
          tmp.copy(p.st);
          parentNode.localToWorld(tmp);
          if (p.pivot.position.distanceToSquared(tmp) > 1e-10) {
            p.pivot.position.copy(tmp);
            moving = true;
          }
        }
      }
      if (!grabState || grabState.phys !== p) {
        const ax = -k * p.rx - damp * p.vx;
        const az = -k * p.rz - damp * p.vz;
        p.vx += ax * stepDt;
        p.vz += az * stepDt;
        p.rx += p.vx * stepDt;
        p.rz += p.vz * stepDt;
        if (Math.abs(p.rx) < 1e-4 && Math.abs(p.vx) < 1e-4) p.rx = p.vx = 0;
        if (Math.abs(p.rz) < 1e-4 && Math.abs(p.vz) < 1e-4) p.rz = p.vz = 0;
      }
      if (grabState?.phys !== p) needsStep ||= Boolean(p.rx || p.rz || p.vx || p.vz);
      if (p.pivot.rotation.x !== p.rx || p.pivot.rotation.z !== p.rz) {
        p.pivot.rotation.set(p.rx, 0, p.rz);
        moving = true;
      }
    }

    if (moving && sel.node && sel.knot !== null && marker.visible) {
      const disp =
        sel.node.userData.knots && sel.node.userData.knots[sel.knot] && sel.node.userData.knots[sel.knot].display;
      if (disp) {
        sel.node.updateMatrixWorld(true);
        marker.position.fromArray(disp.at);
        sel.node.localToWorld(marker.position);
      }
    }
    physicsActive = needsStep || moving;
    return moving;
  }

  function triggerWave() {
    const roots = physList.filter((p) => !p.parentId && p.cord.visible).sort((a, b) => a.st.x - b.st.x);
    if (!roots.length) return;
    wave = { roots, index: 0, elapsed: 0, interval: Math.min(0.028, 1.4 / roots.length) };
    requestFrame();
  }

  function stepWave(dt) {
    if (!wave) return;
    wave.elapsed += dt;
    while (wave.index < wave.roots.length && wave.index * wave.interval <= wave.elapsed) {
      const p = wave.roots[wave.index++];
      p.vz += 2.3;
      p.vx += 1.4;
      physicsActive = true;
    }
    if (wave.index === wave.roots.length) wave = null;
  }

  // Capture the cord before OrbitControls can start a background drag.
  canvas.addEventListener(
    "pointerdown",
    (e) => {
      if (!model || e.button !== 0 || !e.isPrimary || e.shiftKey || e.ctrlKey || e.metaKey) return;
      pointerRay(e);
      const hit = pick();
      const node = hit ? nodeOf(hit.object) : null;
      if (!node || node === primary) return;
      const phys = physById.get(node.userData.cord_id);
      if (!phys) return;
      const viewDir = camera.getWorldDirection(new THREE.Vector3()).negate();
      grabState = {
        phys,
        plane: new THREE.Plane().setFromNormalAndCoplanarPoint(viewDir, hit.point),
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        moved: false,
      };
      controls.enabled = false;
      canvas.setPointerCapture(e.pointerId);
      canvas.style.cursor = "grabbing";
    },
    true,
  );

  canvas.addEventListener("pointermove", (e) => {
    if (!grabState || e.pointerId !== grabState.pointerId) return;
    if (Math.hypot(e.clientX - grabState.startX, e.clientY - grabState.startY) <= 6) return;
    grabState.moved = true;
    pointerRay(e);
    const pt = new THREE.Vector3();
    if (!ray.ray.intersectPlane(grabState.plane, pt)) return;
    const p = grabState.phys;
    const rel = pt.sub(p.pivot.position);
    const maxAngle = 0.85;
    const denom = Math.max(0.03, rel.length());
    const angle = (v) =>
      THREE.MathUtils.clamp(Math.asin(THREE.MathUtils.clamp(v / denom, -0.92, 0.92)), -maxAngle, maxAngle);
    const rz = -p.dy * angle(rel.x);
    const rx = p.dy * angle(rel.z);
    p.vz = (rz - p.rz) * 14;
    p.vx = (rx - p.rx) * 14;
    p.rz = rz;
    p.rx = rx;
    physicsActive = true;
    invalidate();
  });

  function releaseGrab(e) {
    if (!grabState || e.pointerId !== grabState.pointerId) return;
    physicsActive ||= grabState.moved;
    grabState = null;
    controls.enabled = true;
    canvas.style.cursor = state.tool === "pan" ? "move" : "grab";
    invalidate();
  }
  window.addEventListener("pointerup", releaseGrab);
  window.addEventListener("pointercancel", releaseGrab);
  canvas.addEventListener("lostpointercapture", releaseGrab);

  // Bound each contiguous run of a catalog group at rest. A catalog group can occupy several runs.
  function buildGroupBoxes() {
    if (!simGroups.length) return;
    groupBoxesGroup = new THREE.Group();
    const roots = nodes
      .filter((c) => !byId.has(c.userData.parent_cord_id))
      .sort((a, b) => a.userData.display_start[0] - b.userData.display_start[0]);
    const rootBounds = new Map(roots.map((c) => [c, new THREE.Box3()]));
    nodes.forEach((c) => {
      let root = c;
      while (byId.has(root.userData.parent_cord_id)) root = byId.get(root.userData.parent_cord_id);
      rootBounds.get(root).union(restBounds.get(c.userData.cord_id));
    });
    const runs = [];
    for (const root of roots) {
      const group = groupOf.get(root.userData.cord_id);
      const prior = runs[runs.length - 1];
      if (prior && prior.group === group) prior.bounds.union(rootBounds.get(root));
      else runs.push({ group, bounds: rootBounds.get(root).clone() });
    }
    const pad = EXPANDED ? 0.005 : 0.0025;
    runs.forEach(({ group, bounds }, i) => {
      if (!group || bounds.isEmpty()) return;
      const prev = runs[i - 1]?.bounds;
      const next = runs[i + 1]?.bounds;
      const left = prev
        ? Math.max(bounds.min.x - pad, (prev.max.x + bounds.min.x) / 2 + pad * 0.18)
        : bounds.min.x - pad;
      const right = next
        ? Math.min(bounds.max.x + pad, (next.min.x + bounds.max.x) / 2 - pad * 0.18)
        : bounds.max.x + pad;
      if (right <= left) return;
      const top = Math.max(0.024, bounds.max.y + 0.012);
      const bottom = bounds.min.y - 0.008;
      const z = box.min.z - 0.004;
      const hue = CAT[(group.number - 1) % CAT.length];
      const fillMat = new THREE.MeshBasicMaterial({
        color: hue,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const fill = new THREE.Mesh(new THREE.PlaneGeometry(right - left, top - bottom), fillMat);
      fill.userData.groupNumber = group.number;
      boxMeshes.push(fill);
      fill.position.set((left + right) / 2, (top + bottom) / 2, z);
      const points = [
        [left, bottom],
        [right, bottom],
        [right, top],
        [left, top],
      ].map(([x, y]) => new THREE.Vector3(x, y, z + 0.0005));
      const borderMat = new THREE.LineBasicMaterial({ color: hue, transparent: true });
      const border = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(points), borderMat);
      const labelPosition = [(left + right) / 2, top - 0.005, z + 0.001];
      groupBoxesGroup.add(fill, border);
      groupBoxItems.push({ number: group.number, fillMat, borderMat, labelPosition, width: right - left });
    });
    scene3.add(groupBoxesGroup);
    groupBoxesGroup.updateMatrixWorld(true);
    updateGroupBoxStyles();
  }

  function updateGroupBoxStyles() {
    if (!groupBoxesGroup) return;
    groupBoxesGroup.visible = state.groupBoxes;
    groupBoxItems.forEach((item) => {
      const active = sel.group === item.number;
      item.fillMat.opacity = active ? 0.23 : 0.065;
      item.borderMat.opacity = active ? 1 : 0.5;
      if (!item.header && (active || (simGroups.length <= 80 && item.width >= 0.014))) {
        item.header = tag(`G${item.number}`, true, 0.008);
        item.header.position.set(...item.labelPosition);
        groupBoxesGroup.add(item.header);
      }
      if (item.header) item.header.visible = item.width >= item.header.scale.x || active;
    });
  }

  function frameGroup(group) {
    const bounds = new THREE.Box3();
    group.member_ids.forEach((id) => {
      if (restBounds.has(id)) bounds.union(restBounds.get(id));
    });
    frameView(undefined, bounds);
  }

  function renderSimilarPanel() {
    const simPanel = $("similar-panel");
    const listEl = $("similar-list");
    matchPreviews.clear();
    const titleEl = $("similar-title");
    const countEl = $("similar-count");
    if (!simGroups.length) {
      simPanel.hidden = true;
      return;
    }
    simPanel.hidden = false;
    document.querySelectorAll("#sim-tabs button").forEach((b) => {
      b.setAttribute("aria-pressed", String(b.dataset.metric === state.simMetric));
    });
    const grp = simGroups.find((g) => g.number === sel.group);
    if (!grp) {
      titleEl.textContent = "Select a catalog group";
      countEl.textContent = `${simGroups.length} groups`;
      listEl.innerHTML = `<p class="foot">Select a group above the model to see matching groups in other quipus.</p>`;
      return;
    }
    titleEl.textContent = `Groups similar to G${grp.number}`;

    let metric = state.simMetric;
    let pack = grp.metrics && grp.metrics[metric];
    let note = "";
    if ((!pack || !pack.neighbors || !pack.neighbors.length) && metric !== "branch") {
      for (const alt of ["combined", "knots", "color", "shape"]) {
        if (grp.metrics && grp.metrics[alt] && grp.metrics[alt].neighbors && grp.metrics[alt].neighbors.length) {
          metric = alt;
          pack = grp.metrics[alt];
          note = `Showing ${alt} matches (no complete data for ${state.simMetric}).`;
          break;
        }
      }
    }
    if (!pack || !pack.neighbors || !pack.neighbors.length) {
      countEl.textContent = "0 matches";
      listEl.innerHTML = `<p class="foot">${QUIPU.has_similarity ? "No matches available for this group and metric." : "Similarity results are unavailable for this record."}</p>`;
      return;
    }
    countEl.textContent = `${pack.searched_objects || "?"} quipus`;
    const chunks = [];
    if (pack.neighbors.some((h) => h.preview))
      chunks.push('<p class="foot">Matched groups · select a preview to open the full 3D record</p>');
    if (note) chunks.push(`<p class="foot">${esc(note)}</p>`);
    if (metric === "combined" && pack.neighbors.length) {
      const bestPct = Math.max(0, Math.round((1 - (pack.neighbors[0].distance || 0)) * 100));
      if (bestPct < 75) {
        chunks.push(
          `<div class="sim-notice"><strong>No strong match in corpus (closest is ${bestPct}%).</strong> This group is unusual in scale, knot tiers, or cord count; closest available records are shown below.</div>`,
        );
      }
    }
    pack.neighbors.forEach((h) => {
      const pct = Math.max(0, Math.round((1 - (h.distance || 0)) * 100));
      let scoreLabel = `${pct}%`;
      let scoreCls = "";
      if (metric === "combined") {
        scoreLabel = pct >= 85 ? `★ Strong ${pct}%` : pct >= 72 ? `Moderate ${pct}%` : `Weak · ${pct}%`;
        scoreCls = pct >= 85 ? "strong" : pct >= 72 ? "moderate" : "";
      } else if (metric === "shape") {
        scoreLabel = `L2 ${h.distance}`;
        scoreCls = h.distance <= 0.05 ? "strong" : h.distance <= 0.12 ? "moderate" : "";
      } else if (metric === "knots") {
        scoreLabel = `Knots ${pct}%`;
        scoreCls = pct >= 80 ? "strong" : pct >= 65 ? "moderate" : "";
      } else if (metric === "branch") {
        scoreLabel = h.distance === 0 ? "★ Exact tree" : `Branch ${pct}%`;
        scoreCls = pct >= 80 ? "strong" : "moderate";
      } else if (metric === "color") {
        scoreLabel = h.exact_color_matches === h.size ? "★ Exact 100%" : `Color ${pct}%`;
        scoreCls = pct >= 85 ? "strong" : "";
      }

      const chips = [];
      chips.push(`<span class="chip m">${h.size}p · ${h.total != null ? h.total.toLocaleString("en") : "∅"}</span>`);
      if (h.shape_distance != null) chips.push(`<span class="chip m">L2 ${h.shape_distance}</span>`);
      if (h.knot_distance != null)
        chips.push(`<span class="chip m">Knots ${Math.max(0, Math.round((1 - h.knot_distance) * 100))}%</span>`);
      if (h.branch_distance != null)
        chips.push(`<span class="chip i">Branch ${Math.max(0, Math.round((1 - h.branch_distance) * 100))}%</span>`);
      if (h.total_ratio != null) chips.push(`<span class="chip i">${h.total_ratio}×</span>`);
      const openHref = h.href ? esc(h.href) : "";
      const openBtn = openHref
        ? `<a class="sim-open" href="${openHref}" title="Open ${esc(h.okr_id)} with the matching catalog group highlighted">Open 3D →</a>`
        : "";

      chunks.push(
        `<article class="sim-card${scoreCls === "strong" ? " is-strong" : ""}">` +
          `<div class="sim-card-head">` +
          `<div class="sim-card-title"><strong>${esc(h.okr_id || h.quipu_id)} · G${h.group_number}</strong><span>${esc(h.provenance || "Provenance not recorded")} · [${(h.values || []).map((v) => (v == null ? "∅" : v)).join(", ")}]</span></div>` +
          `<span class="sim-score ${scoreCls}">${esc(scoreLabel)}</span>` +
          `</div>` +
          (h.preview
            ? `<a class="sim-mini-wrap" href="${openHref}"><canvas width="360" height="134" data-preview="${esc(h.preview)}" role="img" aria-label="Matched group G${h.group_number} in ${esc(h.okr_id || h.quipu_id)}"></canvas></a>`
            : "") +
          `<div class="sim-chips">${chips.join("")}${openBtn}</div>` +
          `</article>`,
      );
    });
    listEl.innerHTML = chunks.join("");
    matchPreviews.mount(listEl);
  }

  function selectGroup(groupNumber, opts = {}) {
    const previousNode = sel.node;
    if (groupNumber === null || groupNumber === undefined) {
      sel.group = null;
      sel.node = null;
      sel.knot = null;
      sel.focus = new Set();
      marker.visible = false;
      applySelectionColors(previousNode);
      renderPanel();
      updateGroupPills();
      renderSimilarPanel();
      if (opts.frame) frameView();
      return;
    }
    const grp = simGroups.find((g) => g.number === groupNumber);
    if (!grp) return;
    if (tl && tl.playing) pause();
    if (tl && !tl.done()) {
      tl.showAll();
      applyTimeline();
    }
    sel.group = groupNumber;
    sel.node = null;
    sel.knot = null;
    sel.byFollow = false;
    sel.focus = new Set(grp.member_ids);
    marker.visible = false;
    applySelectionColors(previousNode);
    updateGroupPills();
    renderSimilarPanel();
    renderPanel();
    announce(`Group G${groupNumber} selected (${grp.size} cords).`);
  }

  function updateGroupPills() {
    $("fit-group").disabled = sel.group === null;
    document.querySelectorAll("#group-bar .group-pill").forEach((b) => {
      const g = b.dataset.group === "all" ? null : Number(b.dataset.group);
      b.setAttribute("aria-pressed", String(sel.group === g));
    });
  }

  function initGroupsAndSimilarity() {
    const bar = $("group-bar");
    if (!simGroups.length) return;
    bar.hidden = false;
    bar.innerHTML =
      `<button type="button" class="group-pill" data-group="all" aria-pressed="true">All <small>${simGroups.length} groups</small></button>` +
      simGroups
        .map((g) => {
          const color = CAT[(g.number - 1) % CAT.length];
          const source = `Catalog group ${g.source_group_id} · ${g.size} pendants · ${g.subs} subsidiaries`;
          return `<button type="button" class="group-pill" data-group="${g.number}" aria-pressed="false" title="${esc(source)}" style="--group-color:${color}"><i aria-hidden="true"></i>G${g.number} <small>${g.size} ${g.size === 1 ? "pendant" : "pendants"}</small></button>`;
        })
        .join("");
    bar.addEventListener("click", (e) => {
      const btn = e.target.closest(".group-pill");
      if (!btn) return;
      if (btn.dataset.group === "all") selectGroup(null, { frame: true });
      else selectGroup(Number(btn.dataset.group));
    });
    $("sim-tabs").addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-metric]");
      if (!btn) return;
      state.simMetric = btn.dataset.metric;
      renderSimilarPanel();
    });
    renderSimilarPanel();
  }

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
    const previousNode = sel.node;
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
    const nextGroup = node && node !== primary ? (groupOf.get(node.userData.cord_id)?.number ?? null) : null;
    if (nextGroup !== sel.group) {
      sel.group = nextGroup;
      updateGroupPills();
      if (!opts.quiet) renderSimilarPanel();
    }
    const disp = node && knot !== null ? node.userData.knots[knot].display : null;
    marker.visible = Boolean(disp);
    if (disp && node) {
      node.updateMatrixWorld(true);
      marker.position.fromArray(disp.at);
      node.localToWorld(marker.position);
      marker.scale.setScalar(EXPANDED ? 0.0055 : 0.0028);
    }
    applySelectionColors(previousNode);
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
    if (!e.isPrimary) return;
    down = e.button === 0 ? [e.clientX, e.clientY] : null; // only a primary-button click selects
  });
  canvas.addEventListener("pointerup", (e) => {
    if (!e.isPrimary) return;
    const click = model && down && !grabState?.moved && Math.hypot(e.clientX - down[0], e.clientY - down[1]) <= 6;
    down = null;
    if (!click) return;
    pointerRay(e);
    const hit = pick();
    const node = hit ? nodeOf(hit.object) : null;
    if (!node && state.groupBoxes) {
      const groupHit = ray.intersectObjects(boxMeshes, false)[0];
      if (groupHit) {
        selectGroup(groupHit.object.userData.groupNumber);
        return;
      }
    }
    if (tl && tl.playing && node) pause(); // inspecting stops the sequence where it is
    let knot = null;
    const name = hit ? hit.object.material.name || "" : "";
    if (node && node !== primary && /^knot_/.test(name)) {
      const part = name === "knot_recorded_position" ? "recorded" : "inferred";
      let best = Infinity;
      const point = node.worldToLocal(hit.point.clone());
      node.userData.knots.forEach((k, ki) => {
        if (!k.display || k.display.part !== part) return;
        const d = point.distanceToSquared(new THREE.Vector3().fromArray(k.display.at));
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
    if (state.labels && !labels) {
      addLabels();
      applyTimeline(true);
    }
    if (labels) labels.visible = state.labels;
    nodes.forEach((c) => {
      if (c.userData.tags && c.userData.tags[1]) {
        const p = tl ? tl.progressOf(stepOf.get(c.userData.cord_id)) : 1;
        c.userData.tags[1].visible = state.labels && p >= 1;
      }
    });
    updateGroupBoxStyles();
    invalidate();
  });
  toggle("group-boxes", "groupBoxes", () => {
    updateGroupBoxStyles();
    invalidate();
  });
  toggle("dim", "dim", applyColors);
  document.querySelectorAll(".tool-seg button[data-tool]").forEach((btn) => {
    btn.onclick = () => setDragTool(btn.dataset.tool);
  });
  $("wave").onclick = () => triggerWave();
  // On-screen directional D-pad (supports click AND press-and-hold smooth panning!)
  const bindPanBtn = (id, dx, dy) => {
    const btn = $(id);
    if (!btn) return;
    let timer = null;
    const stop = () => {
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
    };
    btn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      panCameraBy(dx, dy);
      stop();
      timer = setInterval(() => panCameraBy(dx, dy), 75);
    });
    btn.addEventListener("pointerup", stop);
    btn.addEventListener("pointerleave", stop);
    btn.addEventListener("pointercancel", stop);
  };
  bindPanBtn("pan-up", 0, 0.7);
  bindPanBtn("pan-down", 0, -0.7);
  bindPanBtn("pan-left", -0.7, 0);
  bindPanBtn("pan-right", 0.7, 0);

  const catalog = QUIPU.catalog || [];
  if (catalog.length > 1) {
    const selectRecord = $("quipu-switcher");
    const search = $("catalog-search");
    const current = catalog.find((item) => item.href === QUIPU.active_page);
    const fillCatalog = () => {
      const query = search.value.trim().toLowerCase();
      const matches = catalog.filter((item) =>
        [item.quipu_id, item.okr_id, item.alias, item.provenance].some((field) => field?.toLowerCase().includes(query)),
      );
      selectRecord.replaceChildren(
        new Option(query ? `${matches.length} matching records` : `${catalog.length} catalog records`, ""),
      );
      for (const item of matches) {
        const label = [`${item.quipu_id} / ${item.okr_id}`, item.alias, item.provenance].filter(Boolean).join(" · ");
        selectRecord.add(new Option(label, item.href, false, !query && item === current));
      }
      if (query) selectRecord.selectedIndex = 0;
    };
    search.oninput = fillCatalog;
    search.onkeydown = (event) => {
      if (event.key === "Enter" && selectRecord.options.length === 2) location.href = selectRecord.options[1].value;
    };
    selectRecord.onchange = () => {
      if (selectRecord.value) location.href = selectRecord.value;
    };
    fillCatalog();
    $("switcher-wrap").hidden = false;
  }
  $("follow").onchange = (e) => (state.follow = e.target.checked);
  $("fit").onclick = () => frameView();
  $("fit-group").onclick = () => {
    const group = simGroups.find((g) => g.number === sel.group);
    if (group) frameGroup(group);
  };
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
    } else if (e.key === "w" || e.key === "W") panCameraBy(0, 0.75);
    else if (e.key === "s" || e.key === "S") panCameraBy(0, -0.75);
    else if (e.key === "a" || e.key === "A") panCameraBy(-0.75, 0);
    else if (e.key === "d" || e.key === "D") panCameraBy(0.75, 0);
    else if (e.key === "Home") timelineAction(tl.reset)();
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
  function selectFromHash() {
    if (!tl) return;
    const sourceGroup = location.hash.match(/^#group-(\d+)$/i);
    const legacyGroup = location.hash.match(/^#G(\d+)$/i);
    const target = sourceGroup
      ? simGroups.find((g) => g.source_group_id === Number(sourceGroup[1]))?.number
      : Number(legacyGroup?.[1]);
    if (!target) return;
    selectGroup(target);
    const bar = $("group-bar");
    const button = bar.querySelector(`[data-group="${target}"]`);
    if (button) bar.scrollLeft += button.getBoundingClientRect().left - bar.getBoundingClientRect().left - 12;
  }
  window.addEventListener("hashchange", selectFromHash);

  function showModel(gltf) {
    model = gltf.scene;
    model.updateMatrixWorld(true);
    model.traverse((o) => {
      if (o.userData && o.userData.cord_id) nodes.push(o);
      else if (o.name === "primary_cord" && o.userData && o.userData.length_cm !== undefined) primary = o;
      if (!o.isMesh) return;
      o.material = o.material.clone(); // one material per mesh so each cord can be recolored
      o.material.userData.base = { opacity: o.material.opacity, transparent: o.material.transparent };
      pickMeshes.push(o);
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
    if (nodes.length <= 150) {
      for (const mesh of pickMeshes) {
        if (!nodeOf(mesh)?.userData.twist) continue;
        mesh.material.bumpMap = PLY;
        mesh.material.bumpScale = /^knot_/.test(mesh.material.name || "") ? 0.2 : 0.5;
      }
    }
    byId = new Map(nodes.map((c) => [c.userData.cord_id, c]));
    nodes.forEach((c) => restBounds.set(c.userData.cord_id, new THREE.Box3().setFromObject(c)));
    box.setFromObject(model);
    scene3.add(model);
    setupCordPhysics();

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
    initGroupsAndSimilarity();
    buildGroupBoxes();
    setDragTool(state.tool);
    tl = TL.createTimeline(steps.length, { start: steps.length });
    bindTimeline();
    status.hidden = true;
    if (setsBox.value) applySets();
    else applyColors();
    resize();
    frameView();
    applyTimeline(true);
    selectFromHash();
    updateTransport();
  }

  const loader = new THREE.GLTFLoader();
  function modelError(error) {
    status.textContent = "The model could not be read: " + error;
  }
  if (QUIPU.model_url) {
    loader.load(QUIPU.model_url, showModel, undefined, modelError);
  } else {
    const bytes = Uint8Array.fromBase64
      ? Uint8Array.fromBase64(QUIPU.glb)
      : Uint8Array.from(atob(QUIPU.glb), (ch) => ch.charCodeAt(0));
    delete QUIPU.glb;
    loader.parse(bytes.buffer, "", showModel, modelError);
  }

  // Let the canvas sleep between input, playback and active cord motion.
  function drawFrame(now) {
    const dt = lastFrame === null ? 1 / 60 : Math.min(0.1, (now - lastFrame) / 1000);
    lastFrame = now;
    if (tl?.playing && tl.tick(dt)) applyTimeline();
    stepWave(dt);
    if (stepCordPhysics(dt)) needsRender = true;
    const cameraMoving = controls.update();
    if (cameraMoving) needsRender = true;
    if (needsRender) {
      renderer.render(scene3, camera);
      needsRender = false;
    }
    frame = null;
    if (cameraMoving || tl?.playing || physicsActive || wave) requestFrame();
    else lastFrame = null;
  }
})();
