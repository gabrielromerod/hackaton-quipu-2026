// Three.js scene for one quipu, ported from quipu_renderer/web/viewer.js (r147 API, same colors, same camera framing).
// The engine owns the canvas; React owns everything else and talks to it through the returned object and `on` callbacks.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import "../../quipu_renderer/web/timeline.js";
import { CAT, valueText } from "./lib.js";

export { CAT };

const TL = window.QuipuTimeline;
const DIM = "#c4c8c2";
const PLACED = "#d9a400";

export function createEngine(canvas, on) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.0005, 50);
  // Image-based light gives the fibres a soft sheen; the key light casts the shadows onto the wall behind the quipu.
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8a8a, 0.18));
  const key = new THREE.SpotLight(0xffffff, 2.6, 0, 0.62, 0.9, 0); // a pool of light: bright centre, dark edges
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.002;
  key.shadow.radius = 4;
  scene.add(key, key.target);
  const rim = new THREE.DirectionalLight(0xffffff, 0.8); // back light: a bright edge on one side of every cord
  rim.position.set(2.5, 1.2, -2);
  scene.add(rim);
  const wall = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshStandardMaterial({ color: "#e4e4e1", roughness: 1, metalness: 0, envMapIntensity: 0.25 }),
  );
  wall.receiveShadow = true;
  wall.visible = false;
  scene.add(wall);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.panSpeed = 1.25;
  controls.screenSpacePanning = true;
  controls.mouseButtons.LEFT = THREE.MOUSE.PAN;
  controls.mouseButtons.RIGHT = THREE.MOUSE.ROTATE;
  controls.touches.ONE = THREE.TOUCH.PAN;
  controls.touches.TWO = THREE.TOUCH.DOLLY_ROTATE;

  let disposed = false;
  let needsRender = true;
  let frame = null;
  const invalidate = () => {
    needsRender = true;
    if (frame === null && !disposed) frame = requestAnimationFrame(draw);
  };
  controls.addEventListener("change", invalidate);
  controls.addEventListener("start", () => {
    controls.autoRotate = false;
    flight = null;
  });

  const world = {
    model: null,
    nodes: [],
    primary: null,
    byId: new Map(),
    meshes: [],
    box: new THREE.Box3(),
    maxDist: 20,
  };
  const view = { mode: "recorded", dim: false, accent: "#a3273f" };
  const selection = { node: null, focus: new Set() };
  let groupOf = new Map();
  // Scene furniture the page can switch on and off: cord tags, clickable group boxes, colour sets.
  let labelsOn = false;
  let labelGroup = null;
  let expanded = true;
  let boxGroup = null;
  let boxMeshes = [];
  let boxesOn = true;
  let boxSelected = null;
  let sets = [];
  let setsSubs = true;
  let steps = [];

  const nodeOf = (obj) => {
    while (obj && !(obj.userData && (obj.userData.cord_id || obj === world.primary))) obj = obj.parent;
    return obj;
  };
  const idOf = (node) => (node === world.primary ? "primary_cord" : node.userData.cord_id);

  // Vivid mode boosts saturation on a copy of the vertex colors; the recorded attribute is never altered.
  const tmp = new THREE.Color();
  const hsl = { h: 0, s: 0, l: 0 };
  function vertexColors(mesh, vivid) {
    const geometry = mesh.geometry;
    if (!geometry?.attributes?.color) return;
    geometry.userData.colorOrig ??= geometry.attributes.color;
    const wanted = (() => {
      if (!vivid) return geometry.userData.colorOrig;
      if (!geometry.userData.colorVivid) {
        const source = geometry.userData.colorOrig;
        const array = new Float32Array(source.array.length);
        for (let i = 0; i < source.count; i++) {
          tmp.setRGB(source.getX(i), source.getY(i), source.getZ(i)).convertLinearToSRGB();
          tmp.getHSL(hsl);
          const s = hsl.s < 0.04 ? hsl.s : Math.min(1, hsl.s * 1.78 + 0.06);
          const l = Math.min(0.95, hsl.l < 0.48 ? hsl.l * 1.24 + 0.05 : hsl.l * 1.04);
          tmp.setHSL(hsl.h, s, l).convertSRGBToLinear();
          array.set([tmp.r, tmp.g, tmp.b], i * 3);
        }
        geometry.userData.colorVivid = new THREE.BufferAttribute(array, 3);
      }
      return geometry.userData.colorVivid;
    })();
    if (geometry.attributes.color !== wanted) {
      geometry.setAttribute("color", wanted);
      geometry.attributes.color.needsUpdate = true;
    }
  }

  // A cord takes the colour of the first set naming it or, with subsidiaries, naming one of its ancestors.
  function setColorOf(node) {
    for (let n = node; n; n = setsSubs ? world.byId.get(n.userData.parent_cord_id) : null) {
      const s = sets.find((x) => x.ids.has(n.userData.cord_id));
      if (s) return s.color;
    }
    return null;
  }

  function applyColors() {
    if (!world.model) return;
    world.model.traverse((o) => {
      if (!o.isMesh) return;
      const material = o.material;
      const base = material.userData.base;
      const name = material.name || "";
      const node = nodeOf(o);
      const cord = node && node !== world.primary ? node : null;
      const inferred = name === "cord_imputed_length" || name === "knot_inferred_position";
      const placed = cord && cord.userData.attachment && cord.userData.attachment.position_source !== "recorded";
      let color = null;
      let opacity = base.opacity;
      let transparent = base.transparent;
      if (cord && view.mode === "group") {
        const group = groupOf.get(cord.userData.cord_id);
        color = group ? CAT[(group.number - 1) % CAT.length] : DIM;
      } else if (cord && view.mode === "inferred") {
        if (inferred || placed) {
          color = inferred ? view.accent : PLACED;
          opacity = 1;
          transparent = false;
        } else {
          color = DIM;
          opacity = 0.35;
          transparent = true;
        }
      } else if (cord && view.mode === "sets") {
        color = setColorOf(cord);
        if (!color) {
          color = DIM;
          opacity = 0.3;
          transparent = true;
        }
      }
      if (cord && selection.node && view.dim && !selection.focus.has(cord.userData.cord_id)) {
        opacity = Math.min(opacity, 0.18);
        transparent = true;
      }
      if (material.vertexColors !== !color || material.transparent !== transparent) material.needsUpdate = true;
      if (color) {
        material.vertexColors = false;
        material.color.set(color).convertSRGBToLinear();
        if (/^knot_/.test(name)) material.color.multiplyScalar(0.62);
      } else {
        vertexColors(o, view.mode === "vivid");
        material.vertexColors = true;
        material.color.setRGB(1, 1, 1);
      }
      material.opacity = opacity;
      material.transparent = transparent;
      material.depthWrite = !transparent || opacity > 0.5;
      const lit = node && node === selection.node;
      material.emissive.set(lit ? view.accent : "#000000");
      material.emissiveIntensity = lit ? 0.22 : 0;
    });
    invalidate();
  }

  // How much of the screen the model may use: what is left once the toolbar above and the transport below are subtracted.
  const margins = { right: 0, top: 190, bottom: 130 };
  const fillOf = () =>
    Math.max(0.35, Math.min(0.9, 0.98 * (1 - (margins.top + margins.bottom) / Math.max(canvas.clientHeight, 1))));
  // Horizontally the model may use the full width, minus the data drawer when it is open.
  const fillX = () => Math.max(0.35, 0.94 * (1 - margins.right / Math.max(canvas.clientWidth, 1)));
  function framing(dir, bounds = world.box) {
    const center = bounds.getCenter(new THREE.Vector3());
    const normal = (dir && dir.lengthSq() ? dir : new THREE.Vector3(0, 0, 1)).clone().normalize();
    const right = new THREE.Vector3().crossVectors(camera.up, normal).normalize();
    const up = new THREE.Vector3().crossVectors(normal, right);
    const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    let dist = 0.02;
    for (const x of [bounds.min.x, bounds.max.x])
      for (const y of [bounds.min.y, bounds.max.y])
        for (const z of [bounds.min.z, bounds.max.z]) {
          const offset = new THREE.Vector3(x, y, z).sub(center);
          dist = Math.max(
            dist,
            offset.dot(normal) +
              Math.max(
                Math.abs(offset.dot(up)) / t / fillOf(),
                Math.abs(offset.dot(right)) / (t * camera.aspect) / fillX(),
              ),
          );
        }
    return { pos: center.clone().addScaledVector(normal, dist), target: center, dist };
  }

  // The camera flies between framings with an ease, so a selection glides into view instead of cutting.
  let flight = null;
  let homeDir = new THREE.Vector3(0.42, 0.22, 1);
  // One camera rule: the whole quipu is framed to fit the free area, so a small one is enlarged and a huge one shrunk.

  const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  function goTo(frame, ms = 0, from = null) {
    controls.autoRotate = false;
    world.maxDist = Math.max(frame.dist, world.box.getSize(new THREE.Vector3()).length()) * 6;
    if (!ms) {
      camera.position.copy(frame.pos);
      controls.target.copy(frame.target);
      camera.near = Math.max(0.0002, frame.dist / 500);
      camera.far = Math.max(50, frame.dist * 30);
      camera.updateProjectionMatrix();
      controls.update();
      flight = null;
    } else {
      flight = {
        t0: performance.now(),
        ms,
        fromPos: (from?.pos ?? camera.position).clone(),
        fromTarget: (from?.target ?? controls.target).clone(),
        to: frame,
      };
      camera.near = Math.max(0.0002, frame.dist / 500);
      camera.far = Math.max(50, frame.dist * 30);
      camera.updateProjectionMatrix();
    }
    invalidate();
  }
  function stepFlight(now) {
    if (!flight) return false;
    const k = Math.min(1, (performance.now() - flight.t0) / flight.ms);
    const e = ease(k);
    camera.position.lerpVectors(flight.fromPos, flight.to.pos, e);
    controls.target.lerpVectors(flight.fromTarget, flight.to.target, e);
    camera.lookAt(controls.target);
    if (k >= 1) flight = null;
    return true;
  }
  const frameView = (dir, bounds = world.box, ms = 0) =>
    world.model && !bounds.isEmpty() && goTo(framing(dir, bounds), ms);
  // A selection that is one thin cord would be blown up to fill the screen with nothing around it: keep at least a
  // third of the quipu's width and height in view, so the selection is always seen in its place.
  function withContext(bounds) {
    const full = world.box.getSize(new THREE.Vector3());
    const size = bounds.getSize(new THREE.Vector3());
    const center = bounds.getCenter(new THREE.Vector3());
    const out = bounds.clone();
    for (const axis of ["x", "y"]) {
      const want = full[axis] * 0.33;
      if (size[axis] < want) {
        out.min[axis] = center[axis] - want / 2;
        out.max[axis] = center[axis] + want / 2;
      }
    }
    return out;
  }
  const currentDir = () => camera.position.clone().sub(controls.target);

  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const pointerRay = (e) => {
    const r = canvas.getBoundingClientRect();
    pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(pointer, camera);
  };
  const shown = (o) => {
    for (; o; o = o.parent) if (!o.visible) return false;
    return true;
  };

  function zoomAt(factor, e) {
    let p = controls.target.clone();
    if (e) {
      pointerRay(e);
      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(
        camera.getWorldDirection(new THREE.Vector3()),
        controls.target,
      );
      ray.ray.intersectPlane(plane, p);
    }
    const dist = camera.position.distanceTo(controls.target) * factor;
    if ((factor < 1 && dist < 0.004) || (factor > 1 && dist > world.maxDist)) return;
    camera.position.sub(p).multiplyScalar(factor).add(p);
    controls.target.sub(p).multiplyScalar(factor).add(p);
    camera.near = Math.max(dist / 300, 0.0002);
    camera.updateProjectionMatrix();
    invalidate();
  }
  const onWheel = (e) => {
    e.preventDefault();
    e.stopImmediatePropagation();
    zoomAt(Math.exp(Math.max(-100, Math.min(100, e.deltaY)) * 0.0045), e);
  };
  canvas.addEventListener("wheel", onWheel, { passive: false, capture: true });

  // Pressing on a cord grabs it (it swings on a spring and settles); pressing on empty space moves the camera.
  // A press and release that barely moved is a click and selects what is under the pointer.
  let down = null;
  let grab = null;
  let tool = "pan";
  const hitAt = (e) => {
    pointerRay(e);
    return ray.intersectObjects(world.meshes, false).find((h) => shown(h.object));
  };
  const onDown = (e) => {
    down = { x: e.clientX, y: e.clientY };
    if (!world.model || e.button !== 0 || !e.isPrimary || e.shiftKey || e.ctrlKey || e.metaKey) return;
    const hit = hitAt(e);
    const node = hit ? nodeOf(hit.object) : null;
    const phys = node && node !== world.primary ? physById.get(node.userData.cord_id) : null;
    if (!phys) return;
    grab = {
      phys,
      plane: new THREE.Plane().setFromNormalAndCoplanarPoint(
        camera.getWorldDirection(new THREE.Vector3()).negate(),
        hit.point,
      ),
      pointerId: e.pointerId,
      moved: false,
    };
    controls.enabled = false;
    canvas.setPointerCapture(e.pointerId);
    canvas.style.cursor = "grabbing";
  };
  const onMove = (e) => {
    if (!grab || e.pointerId !== grab.pointerId || Math.hypot(e.clientX - down.x, e.clientY - down.y) <= 6) return;
    grab.moved = true;
    pointerRay(e);
    const point = new THREE.Vector3();
    if (!ray.ray.intersectPlane(grab.plane, point)) return;
    const p = grab.phys;
    const rel = point.sub(p.pivot.position);
    const denom = Math.max(0.03, rel.length());
    const angle = (v) => THREE.MathUtils.clamp(Math.asin(THREE.MathUtils.clamp(v / denom, -0.92, 0.92)), -0.85, 0.85);
    const rz = -p.dy * angle(rel.x);
    const rx = p.dy * angle(rel.z);
    p.vz = (rz - p.rz) * 14;
    p.vx = (rx - p.rx) * 14;
    p.rz = rz;
    p.rx = rx;
    physicsActive = true;
    invalidate();
  };
  const release = (e) => {
    if (!grab || e.pointerId !== grab.pointerId) return;
    grab = null;
    controls.enabled = true;
    canvas.style.cursor = tool === "pan" ? "move" : "grab";
    invalidate();
  };
  let hoverQueued = false;
  let hovered = null;
  const onHover = (e) => {
    if (grab || e.buttons || hoverQueued || !world.model) return;
    hoverQueued = true;
    const { clientX, clientY } = e;
    requestAnimationFrame(() => {
      hoverQueued = false;
      if (disposed) return;
      const hit = hitAt({ clientX, clientY });
      const node = hit ? nodeOf(hit.object) : null;
      if (node !== hovered) {
        hovered = node;
        canvas.style.cursor = node && node !== world.primary ? "pointer" : tool === "pan" ? "move" : "grab";
        on.hover?.(node && node !== world.primary ? node : null);
      }
      on.hoverMove?.(clientX, clientY);
    });
  };
  canvas.addEventListener("pointermove", onHover);
  canvas.addEventListener("pointerleave", () => on.hover?.(null));
  const onUp = (e) => {
    const moved = grab?.pointerId === e.pointerId && grab.moved;
    release(e);
    if (!down || moved || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4) return;
    const hit = hitAt(e);
    if (!hit && boxesOn && boxMeshes.length) {
      const inside = ray.intersectObjects(boxMeshes, false)[0];
      if (inside) return on.pickGroup?.(inside.object.userData.group);
    }
    on.pick?.(hit ? nodeOf(hit.object) : null);
  };
  canvas.addEventListener("pointerdown", onDown, true);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", release);

  // --- cord physics: every cord hangs from a pivot at its tie and swings as a damped spring ----------------
  let physList = [];
  let physById = new Map();
  let physicsActive = false;
  let breeze = false;
  let wave = null;
  function setupPhysics() {
    physList = [];
    physById = new Map();
    const roots = [];
    const subs = [];
    world.nodes.forEach((c) => (world.byId.has(c.userData.parent_cord_id) ? subs : roots).push(c));
    subs.sort((a, b) => (a.userData.level || 2) - (b.userData.level || 2)); // parents move before their children
    for (const c of [...roots, ...subs]) {
      const st = c.userData.display_start || [0, 0, 0];
      const pivot = new THREE.Group();
      pivot.position.set(st[0], st[1], st[2]);
      (c.parent || world.model).add(pivot);
      pivot.add(c);
      c.position.set(-st[0], -st[1], -st[2]);
      const phys = {
        cord: c,
        pivot,
        st: new THREE.Vector3(...st),
        dy: c.userData.direction === "up" ? 1 : -1,
        phase: Math.random() * 6.28,
        rx: 0,
        rz: 0,
        vx: 0,
        vz: 0,
        parentId: world.byId.has(c.userData.parent_cord_id) ? c.userData.parent_cord_id : null,
      };
      physList.push(phys);
      physById.set(c.userData.cord_id, phys);
    }
  }

  function stepPhysics(dt, now) {
    if (!physicsActive && !breeze) return false;
    const h = Math.min(0.033, Math.max(0.002, dt));
    const stiffness = 28;
    const damping = 4.6;
    let moving = false;
    let live = false;
    const tmp = new THREE.Vector3();
    for (const p of physList) {
      if (p.parentId) {
        const parent = world.byId.get(p.parentId);
        parent.updateMatrixWorld(true);
        tmp.copy(p.st);
        parent.localToWorld(tmp);
        if (p.pivot.position.distanceToSquared(tmp) > 1e-10) {
          p.pivot.position.copy(tmp);
          moving = true;
        }
      }
      if (grab?.phys !== p) {
        // A light breeze travels along the cord row as a slow wave, so the quipu is never perfectly still.
        const wind = breeze ? Math.sin(now * 1.1 + p.st.x * 7) * 0.9 + Math.sin(now * 2.3 + p.phase) * 0.25 : 0;
        p.vz += (-stiffness * p.rz - damping * p.vz + wind * 0.55) * h;
        p.vx += (-stiffness * p.rx - damping * p.vx + wind * 0.2) * h;
        p.rx += p.vx * h;
        p.rz += p.vz * h;
        if (!breeze && Math.abs(p.rx) < 1e-4 && Math.abs(p.vx) < 1e-4) p.rx = p.vx = 0;
        if (!breeze && Math.abs(p.rz) < 1e-4 && Math.abs(p.vz) < 1e-4) p.rz = p.vz = 0;
        live ||= Boolean(p.rx || p.rz || p.vx || p.vz);
      }
      if (p.pivot.rotation.x !== p.rx || p.pivot.rotation.z !== p.rz) {
        p.pivot.rotation.set(p.rx, 0, p.rz);
        moving = true;
      }
    }
    physicsActive = live || moving;
    return moving;
  }

  // A ripple runs left to right along the pendants.
  function startWave() {
    const roots = physList.filter((p) => !p.parentId && p.cord.visible).sort((a, b) => a.st.x - b.st.x);
    if (!roots.length) return;
    wave = { roots, index: 0, elapsed: 0, interval: Math.min(0.028, 1.4 / roots.length) };
    invalidate();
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

  // --- drawing sequence: each cord grows from its tie, then its knots appear (timeline.js) ------------------
  let tl = null;
  let lastProgress = [];
  function showStep(i, force) {
    const p = tl.progressOf(i);
    if (!force && lastProgress[i] === p) return;
    lastProgress[i] = p;
    const { node } = steps[i];
    const u = node.userData;
    node.visible = p > 0;
    if (u.tags) {
      if (u.tags[0]) u.tags[0].visible = p > 0;
      u.tags[1].visible = labelsOn && p >= 1;
    }
    if (p <= 0) return;
    const phase = TL.stepPhase(p, u.knotSteps.length);
    if (u.parts.cord) {
      const g = u.parts.cord.geometry;
      const d = u.draw || { loops: 0, tube: g.index ? g.index.count : 0 };
      g.setDrawRange(0, p >= 1 ? Infinity : d.loops + 3 * Math.floor((phase.grow * d.tube) / 3));
    }
    const ends = { recorded: 0, inferred: 0 };
    u.knotSteps.slice(0, phase.knots).forEach((ki) => {
      const disp = u.knots[ki].display;
      ends[disp.part] = Math.max(ends[disp.part], disp.first + disp.count);
    });
    for (const [part, mesh] of [
      ["recorded", u.parts.known],
      ["inferred", u.parts.inferred],
    ]) {
      if (!mesh) continue;
      mesh.visible = p >= 1 || ends[part] > 0;
      mesh.geometry.setDrawRange(0, p >= 1 ? Infinity : ends[part]);
    }
  }
  function applyTimeline(force) {
    for (let i = 0; i < steps.length; i++) showStep(i, force);
    renderer.shadowMap.needsUpdate = true;
    invalidate();
  }
  let lastTransport = "";
  function reportTransport(force) {
    if (!tl) return;
    const drawn = Math.floor(tl.pos);
    const sig = `${drawn}/${tl.playing}`;
    if (!force && sig === lastTransport) return;
    lastTransport = sig;
    on.transport?.({ drawn, playing: tl.playing, count: tl.count, current: tl.current() });
  }

  // The data drawer covers the right edge; shift the projection so the model stays centred in what is left visible.
  let inset = 0;
  function applyInset() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    const drop = (margins.top - margins.bottom) / 2; // centre the model between the toolbar and the transport
    if (inset || drop) camera.setViewOffset(w, h, inset / 2, -drop, w, h);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    invalidate();
  }
  const resize = () => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, world.nodes.length > 150 ? 1 : 1.5));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    applyInset();
    invalidate();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);

  let last = null;
  function draw(now) {
    frame = null;
    if (disposed) return;
    const dt = last === null ? 1 / 60 : Math.min(0.25, (now - last) / 1000);
    last = now;
    if (tl?.playing && tl.tick(dt)) {
      applyTimeline();
      reportTransport();
    }
    stepWave(dt);
    const swinging = stepPhysics(dt, now / 1000);
    if (swinging && marker.visible) placeMarker();
    const flying = stepFlight(now);
    const moving = controls.update() || flying;
    if (moving || swinging) needsRender = true;
    if (needsRender) {
      renderer.render(scene, camera);
      needsRender = false;
    }
    if (moving || swinging || tl?.playing || physicsActive || wave || breeze || controls.autoRotate) invalidate();
    else last = null;
  }

  // Plied-fibre bump texture: two strands twisting along the cord, plus fine fibre noise (as in the original viewer).
  function plyTexture() {
    const n = 128;
    const cv = document.createElement("canvas");
    cv.width = cv.height = n;
    const g = cv.getContext("2d");
    const img = g.createImageData(n, n);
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
    const texture = new THREE.CanvasTexture(cv);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(1, 1 / 0.4); // one ply twist every 0.4 cm
    return texture;
  }
  const PLY = plyTexture();

  function clearModel() {
    if (!world.model) return;
    scene.remove(world.model);
    if (boxGroup) scene.remove(boxGroup);
    boxGroup = null;
    boxMeshes = [];
    labelGroup = null;
    world.model.traverse((o) => {
      if (!o.isMesh) return;
      o.geometry.dispose();
      o.material.dispose();
    });
    Object.assign(world, { model: null, nodes: [], primary: null, byId: new Map(), meshes: [] });
    steps = [];
    tl = null;
    wave = null;
    physList = [];
    physById = new Map();
    lastProgress = [];
    selection.node = null;
    selection.focus = new Set();
  }

  // Real cords are fat relative to the gap between them. The model draws constant thin tubes (the corpus records
  // thickness for few cords), so every vertex is pushed out along its normal: the cord keeps its axis and gains volume.
  const THICKEN = { cord: 0.0014, primary: 0.0016 }; // metres added to the radius
  function thicken(node, delta) {
    node.traverse((o) => {
      if (!o.isMesh || o.geometry.userData.thick) return;
      const pos = o.geometry.attributes.position;
      const normal = o.geometry.attributes.normal;
      if (!normal) return;
      for (let i = 0; i < pos.count; i++)
        pos.setXYZ(
          i,
          pos.getX(i) + normal.getX(i) * delta,
          pos.getY(i) + normal.getY(i) * delta,
          pos.getZ(i) + normal.getZ(i) * delta,
        );
      pos.needsUpdate = true;
      o.geometry.computeBoundingSphere();
      o.geometry.computeBoundingBox();
      o.geometry.userData.thick = true;
    });
  }

  // A ring around the selected knot, drawn through cords so it is never hidden.
  const marker = new THREE.Mesh(
    new THREE.SphereGeometry(1, 24, 16),
    new THREE.MeshBasicMaterial({
      color: "#ffffff",
      transparent: true,
      opacity: 0.4,
      depthTest: false,
      toneMapped: false,
    }),
  );
  marker.renderOrder = 5;
  marker.visible = false;
  scene.add(marker);
  let markedKnot = null;
  function placeMarker() {
    if (!markedKnot) return;
    markedKnot.node.updateMatrixWorld(true);
    marker.position.fromArray(markedKnot.at);
    markedKnot.node.localToWorld(marker.position);
  }

  // Text tags as sprites: ink-on-paper for the cord order, paper-on-ink for the value.
  const tagCache = new Map();
  function tag(text, dark, height) {
    let mat = tagCache.get(text + dark);
    if (!mat) {
      const fs = 64;
      const cv = document.createElement("canvas");
      const g = cv.getContext("2d");
      const font = `${dark ? 600 : 500} ${fs}px "IBM Plex Sans", system-ui, sans-serif`;
      g.font = font;
      const w = Math.ceil(g.measureText(text).width) + 36;
      cv.width = w;
      cv.height = fs + 28;
      g.font = font;
      g.fillStyle = dark ? "rgba(10,10,10,.9)" : "rgba(255,255,255,.92)";
      g.beginPath();
      if (g.roundRect) g.roundRect(0, 0, w, cv.height, 8);
      else g.rect(0, 0, w, cv.height);
      g.fill();
      if (!dark) {
        g.strokeStyle = "rgba(10,10,10,.45)";
        g.lineWidth = 3;
        g.stroke();
      }
      g.fillStyle = dark ? "#fff" : "#0a0a0a";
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
    const h = expanded ? 0.0055 : 0.0024; // about 0.55 cm tall when expanded (column pitch 1.4 cm)
    labelGroup = new THREE.Group();
    labelGroup.visible = labelsOn;
    for (const c of world.nodes) {
      const u = c.userData;
      const dy = u.direction === "up" ? 1 : -1;
      const [x, y, z] = u.display_start;
      let order = null;
      if (u.level === 1 || !world.byId.has(u.parent_cord_id)) {
        order = tag(u.label, true, h); // order tag on the other side of the primary cord
        order.position.set(x, -dy * (expanded ? 0.011 : 0.006), z);
      } else if (expanded) {
        order = tag(u.label, true, 0.8 * h); // subsidiary tag just past its tie
        order.position.set(x + 0.006, y - dy * 0.75 * h, z);
      }
      const value = tag(valueText(u), false, h);
      value.position.set(u.display_end[0], u.display_end[1] + dy * 1.3 * h, u.display_end[2]);
      value.visible = false;
      u.tags = [order, value];
      if (order) labelGroup.add(order);
      c.add(value);
    }
    world.model.add(labelGroup);
  }

  // One translucent rectangle behind each catalog group; clicking it selects the group.
  function buildBoxes(groups) {
    boxGroup = new THREE.Group();
    boxGroup.visible = boxesOn;
    boxMeshes = [];
    world.model.updateMatrixWorld(true);
    for (const g of groups || []) {
      const box = new THREE.Box3();
      g.member_ids.forEach((id) => world.byId.get(id) && box.expandByObject(world.byId.get(id)));
      if (box.isEmpty()) continue;
      const pad = 0.006;
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const z = box.min.z - 0.004;
      const color = CAT[(g.number - 1) % CAT.length];
      const plane = new THREE.Mesh(
        new THREE.PlaneGeometry(size.x + 2 * pad, size.y + 2 * pad),
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.06,
          depthWrite: false,
          side: THREE.DoubleSide,
          toneMapped: false,
        }),
      );
      plane.position.set(center.x, center.y, z);
      plane.userData.group = g.number;
      const x0 = center.x - size.x / 2 - pad;
      const x1 = center.x + size.x / 2 + pad;
      const y0 = center.y - size.y / 2 - pad;
      const y1 = center.y + size.y / 2 + pad;
      const edge = new THREE.LineLoop(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(x0, y0, z),
          new THREE.Vector3(x1, y0, z),
          new THREE.Vector3(x1, y1, z),
          new THREE.Vector3(x0, y1, z),
        ]),
        new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.45, toneMapped: false }),
      );
      plane.userData.edge = edge;
      const name = tag(`G${g.number}`, true, 0.0055);
      name.position.set(x0 + 0.008, y1 + 0.006, z);
      boxGroup.add(plane, edge, name);
      boxMeshes.push(plane);
    }
    scene.add(boxGroup);
    paintBoxes();
  }
  function paintBoxes() {
    for (const m of boxMeshes) {
      const on = m.userData.group === boxSelected;
      m.material.opacity = on ? 0.2 : boxSelected === null ? 0.06 : 0.025;
      m.userData.edge.material.opacity = on ? 0.95 : boxSelected === null ? 0.45 : 0.2;
    }
    invalidate();
  }

  function lightRig() {
    const center = world.box.getCenter(new THREE.Vector3());
    const size = world.box.getSize(new THREE.Vector3());
    const diag = Math.max(size.length(), 0.1);
    key.position.set(center.x - diag * 0.35, center.y + diag * 0.45, center.z + diag * 1.4);
    key.target.position.copy(center);
    key.shadow.camera.near = diag * 0.3;
    key.shadow.camera.far = diag * 6;
    key.angle = Math.min(1.1, Math.atan2(diag * 0.95, diag * 1.5));
    // The wall sits a little behind the cords, so the shadows fall on it.
    wall.scale.set(diag * 40, diag * 40, 1);
    wall.position.set(center.x, center.y, world.box.min.z - diag * 0.035);
    wall.visible = true;
  }

  function showModel(gltf, groups, opts = {}) {
    clearModel();
    const model = gltf.scene;
    model.updateMatrixWorld(true);
    model.traverse((o) => {
      if (o.userData && o.userData.cord_id) world.nodes.push(o);
      else if (o.name === "primary_cord" && o.userData && o.userData.length_cm !== undefined) world.primary = o;
      if (!o.isMesh) return;
      o.material = o.material.clone(); // one material per mesh so each cord can be recolored
      o.material.userData.base = { opacity: o.material.opacity, transparent: o.material.transparent };
      o.material.envMapIntensity = 0.6;
      world.meshes.push(o);
    });
    const heavy = world.nodes.length > 400; // shadows on a very large quipu cost more than they add
    if (!heavy) {
      world.nodes.forEach((n) => thicken(n, THICKEN.cord));
      if (world.primary) thicken(world.primary, THICKEN.primary);
    }
    for (const n of [world.primary, ...world.nodes]) {
      if (!n) continue;
      const parts = {};
      n.traverse((o) => {
        if (!o.isMesh) return;
        const name = o.material.name || "";
        if (name === "knot_recorded_position") parts.known = o;
        else if (name === "knot_inferred_position") parts.inferred = o;
        else parts.cord = o;
      });
      n.userData.parts = parts;
      n.userData.knotSteps = (n.userData.knots || []).map((k, i) => (k.display ? i : -1)).filter((i) => i >= 0);
    }
    world.model = model;
    for (const mesh of world.meshes) {
      mesh.castShadow = !heavy;
      // Every cord gets the plied-fibre texture, whether or not the record gives its twist (the texture is a rope, not data).
      if (world.nodes.length <= 400) {
        mesh.material.bumpMap = PLY;
        mesh.material.bumpScale = /^knot_/.test(mesh.material.name || "") ? 0.5 : 1.6;
        mesh.material.roughness = 0.88;
      }
    }
    world.byId = new Map(world.nodes.map((c) => [c.userData.cord_id, c]));
    groupOf = new Map((groups || []).flatMap((g) => g.member_ids.map((id) => [id, g])));
    const order = TL.buildSequence(world.nodes.map((n) => n.userData));
    steps = [world.primary, ...order.map((id) => world.byId.get(id))]
      .filter(Boolean)
      .map((node) => ({ id: idOf(node), node }));
    world.box.setFromObject(model);
    scene.add(model);
    expanded = opts.expanded !== false;
    setupPhysics();
    if (world.nodes.length <= 400) addLabels();
    buildBoxes(groups);
    lightRig();
    // A sequence takes at most ~8 s at 1x: a quipu of 800 cords draws as briskly as one of 60.
    tl = TL.createTimeline(steps.length, {
      start: steps.length,
      stepSeconds: Math.min(TL.stepSeconds(steps.length), 8 / steps.length),
    });
    resize();
    // A quipu much wider than tall is seen almost head-on, so its whole length uses the width of the screen.
    const size = world.box.getSize(new THREE.Vector3());
    const dir =
      size.x / Math.max(size.y, 1e-6) > 3 ? new THREE.Vector3(0.05, 0.05, 1) : new THREE.Vector3(0.42, 0.22, 1);
    homeDir = dir;
    const home = framing(dir);
    scene.fog = new THREE.Fog(wall.material.color, home.dist * 2.6, home.dist * 9); // depth cue only; never hides the model
    // Small previews draw no wall: the page background shows, so no edge of the wall plane can ever be seen.
    if (opts.bare) {
      wall.visible = false;
      scene.fog = null;
    }
    if (opts.still) {
      goTo(home, 0);
    } else {
      // Opening shot: start from the side, a little further back, and sweep into the three-quarter view while the cords draw.
      const start = framing(new THREE.Vector3(-1.1, 0.5, 0.7));
      start.pos.sub(start.target).multiplyScalar(1.25).add(start.target);
      camera.position.copy(start.pos);
      controls.target.copy(start.target);
      goTo(home, 2600, start);
    }
    applyColors();
    applyTimeline(true);
    reportTransport(true);
    return { nodes: world.nodes, primary: world.primary, byId: world.byId, steps };
  }

  const loader = new GLTFLoader();
  return {
    // opts.still: no opening shot (used by the small previews, which show the model at once).
    load(url, groups, opts) {
      return new Promise((resolve, reject) =>
        loader.load(
          url,
          (gltf) => (disposed ? reject(new Error("disposed")) : resolve(showModel(gltf, groups, opts))),
          undefined,
          reject,
        ),
      );
    },
    setMode(mode) {
      view.mode = mode;
      applyColors();
    },
    setLabels(on) {
      labelsOn = on;
      if (labelGroup) labelGroup.visible = on;
      if (tl) applyTimeline(true);
      invalidate();
    },
    hasLabels: () => Boolean(labelGroup),
    setBoxes(on) {
      boxesOn = on;
      if (boxGroup) boxGroup.visible = on;
      invalidate();
    },
    setSelectedGroup(number) {
      boxSelected = number;
      paintBoxes();
    },
    // sets: [{ ids: Set, color }]; with `subsidiaries` a cord also takes the colour of its ancestors' sets.
    setSets(list, subsidiaries = true) {
      sets = list;
      setsSubs = subsidiaries;
      applyColors();
    },
    markKnot(node, knotIndex) {
      const disp = node && knotIndex !== null ? node.userData.knots?.[knotIndex]?.display : null;
      markedKnot = disp ? { node, at: disp.at } : null;
      marker.visible = Boolean(disp);
      if (disp) {
        marker.scale.setScalar(expanded ? 0.0055 : 0.0028);
        placeMarker();
      }
      invalidate();
    },
    setDim(dim) {
      view.dim = dim;
      applyColors();
    },
    setAccent(color) {
      view.accent = color;
      applyColors();
    },
    setTool(next) {
      tool = next;
      controls.mouseButtons.LEFT = tool === "pan" ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE;
      controls.mouseButtons.RIGHT = tool === "pan" ? THREE.MOUSE.ROTATE : THREE.MOUSE.PAN;
      canvas.style.cursor = tool === "pan" ? "move" : "grab";
    },
    // `node` is the highlighted cord (or null); `focus` the ids that keep full opacity while "Focus" is on.
    highlight(node, focus) {
      selection.node = node;
      selection.focus = focus;
      applyColors();
    },
    // Timeline: `play()` draws the quipu cord by cord (cords grow from their tie, knots appear one by one).
    play() {
      if (!tl) return;
      tl.play();
      applyTimeline();
      reportTransport(true);
    },
    pause() {
      tl?.pause();
      reportTransport(true);
    },
    seek(count) {
      if (!tl) return;
      tl.seek(count - 1);
      applyTimeline();
      reportTransport(true);
    },
    reset() {
      if (!tl) return;
      tl.reset();
      applyTimeline();
      reportTransport(true);
    },
    showAll() {
      if (!tl) return;
      tl.showAll();
      applyTimeline();
      reportTransport(true);
    },
    stepForward() {
      if (!tl) return;
      tl.stepForward();
      applyTimeline();
      reportTransport(true);
    },
    stepBack() {
      if (!tl) return;
      tl.stepBack();
      applyTimeline();
      reportTransport(true);
    },
    setSpeed(s) {
      tl?.setSpeed(s);
    },
    wave: startWave,
    setBreeze(enabled) {
      breeze = enabled;
      invalidate();
    },
    // Light and wall follow the page theme; the wall is the surface the shadows fall on.
    setTheme(dark) {
      wall.material.color.set(dark ? "#050505" : "#dcdcd9");
      if (scene.fog) scene.fog.color.copy(wall.material.color);
      renderer.toneMappingExposure = dark ? 1 : 1.1;
      invalidate();
    },
    fit: () => frameView(currentDir(), world.box, 900),
    front: () => frameView(new THREE.Vector3(0, 0, 1), world.box, 900),
    oblique: () => frameView(homeDir, world.box, 900),
    fitCords(ids) {
      const bounds = new THREE.Box3();
      ids.forEach((id) => world.byId.get(id) && bounds.expandByObject(world.byId.get(id)));
      frameView(currentDir(), withContext(bounds), 1100);
    },
    // Fly to one cord (with its subsidiaries) so the selection is never off screen.
    focusNode(node) {
      if (!node || node === world.primary) return;
      const bounds = new THREE.Box3().setFromObject(node);
      const pad = Math.max(...bounds.getSize(new THREE.Vector3()).toArray()) * 0.6;
      bounds.expandByScalar(Math.max(pad, 0.03));
      frameView(currentDir(), withContext(bounds), 1000);
    },
    // Drop the old record at once, so a slow load never leaves the previous quipu on screen.
    clear() {
      clearModel();
      wall.visible = false;
      flight = null;
      invalidate();
    },
    setInset(px, top = margins.top, bottom = margins.bottom) {
      inset = px;
      Object.assign(margins, { right: px, top, bottom });
      applyInset();
    },
    setOrbit(on_) {
      controls.autoRotate = on_;
      invalidate();
    },
    zoom: (factor) => zoomAt(factor),
    pan(dx, dy) {
      const dist = camera.position.distanceTo(controls.target);
      const step = Math.max(0.015, dist * 0.22);
      const right = new THREE.Vector3();
      const up = new THREE.Vector3();
      camera.matrixWorld.extractBasis(right, up, new THREE.Vector3());
      const delta = new THREE.Vector3().addScaledVector(right, dx * step).addScaledVector(up, dy * step);
      camera.position.add(delta);
      controls.target.add(delta);
      controls.update();
      invalidate();
    },
    dispose() {
      disposed = true;
      if (frame !== null) cancelAnimationFrame(frame);
      observer.disconnect();
      canvas.removeEventListener("wheel", onWheel, { capture: true });
      canvas.removeEventListener("pointerdown", onDown, true);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointermove", onHover);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", release);
      pmrem.dispose();
      controls.dispose();
      clearModel();
      renderer.dispose();
    },
  };
}
