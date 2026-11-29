(() => {
  const get = (name) => document.getElementById(`bench-${name}`);
  let selected,
    index = 0,
    timer = null,
    slideDirection = 1;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const groupColors = [0x7156a5, 0x356e9e, 0xa7582d, 0x317650, 0xad5367, 0x837024, 0x397781];
  let renderer, loader;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    loader = new THREE.GLTFLoader();
  } catch {
    // The numeric comparisons remain usable if 3D is unavailable.
  }
  const views = Object.fromEntries(
    ["overview", "ref", "hit"].map((name) => [name, { canvas: get(name), status: get(`${name}-status`) }]),
  );
  let azimuth = 0.13,
    pitch = 0.04,
    zoom = 1,
    panX = 0,
    panY = 0,
    panMode = false,
    frame;
  function draw(now) {
    frame = null;
    if (!renderer) return;
    for (const [name, view] of Object.entries(views)) {
      const { model, canvas, scene, center, radius, size } = view;
      if (!model) continue;
      const w = canvas.clientWidth,
        h = canvas.clientHeight;
      if (!w || !h) continue;
      const dpr = Math.min(1.5, devicePixelRatio);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      renderer.setSize(canvas.width, canvas.height, false);
      const ratio = w / h;
      const progress = name === "hit" && view.started != null ? Math.min(1, (now - view.started) / 480) : 1;
      const angle = azimuth + (1 - progress) ** 2 * slideDirection * 0.55;
      if (progress < 1) invalidate();
      const width = Math.abs(Math.cos(angle)) * size.x + Math.abs(Math.sin(angle)) * size.z;
      const span = (Math.max(size.y + size.z * Math.abs(pitch), width / ratio, 0.035) * 1.28) / zoom;
      const camera = new THREE.OrthographicCamera(
        (-span * ratio) / 2,
        (span * ratio) / 2,
        span / 2,
        -span / 2,
        0.001,
        100,
      );
      camera.position.set(Math.sin(angle) * radius, pitch * radius, Math.cos(angle) * radius).add(center);
      camera.lookAt(center);
      camera.translateX(-panX * span * ratio * zoom);
      camera.translateY(panY * span * zoom);
      view.camera = camera;
      renderer.render(scene, camera);
      canvas.getContext("2d").drawImage(renderer.domElement, 0, 0);
    }
  }
  function invalidate() {
    if (frame == null) frame = requestAnimationFrame(draw);
  }
  function dispose(model) {
    model?.traverse((node) => {
      if (!node.isMesh) return;
      node.geometry.dispose();
      node.material.dispose();
    });
  }
  async function load(view, url) {
    if (view.url === url) return;
    view.url = url;
    view.request?.abort();
    dispose(view.model);
    view.model = null;
    view.canvas.getContext("2d").clearRect(0, 0, view.canvas.width, view.canvas.height);
    view.status.textContent = !url ? "No exported comparison for this group." : "Loading 3D…";
    if (!url) return;
    if (!loader) {
      view.status.textContent = "3D is unavailable in this browser.";
      return;
    }
    const request = new AbortController();
    view.request = request;
    try {
      const response = await fetch(url, { signal: request.signal });
      if (!response.ok) throw Error(response.statusText);
      const bytes = await response.arrayBuffer();
      const { scene: model } = await new Promise((resolve, reject) => loader.parse(bytes, "", resolve, reject));
      if (request.signal.aborted) return dispose(model);
      const scene = new THREE.Scene();
      scene.add(model, new THREE.HemisphereLight(0xfff7e8, 0x637269, 1));
      const light = new THREE.DirectionalLight(0xfff3dc, 1.45);
      light.position.set(1, 2, 3);
      scene.add(light);
      const bounds = new THREE.Box3().setFromObject(model);
      const height = bounds.max.y - bounds.min.y;
      const width = bounds.max.x - bounds.min.x;
      if (view !== views.overview) model.scale.x = Math.max(1, Math.min(2.3, (0.38 * height) / width));
      bounds.setFromObject(model);
      const size = bounds.getSize(new THREE.Vector3());
      Object.assign(view, {
        model,
        scene,
        size,
        center: bounds.getCenter(new THREE.Vector3()),
        radius: size.length() + 1,
      });
      view.status.textContent = "";
      if (view === views.overview) markGroups(view);
      if (view === views.hit && !motion.matches) view.started = performance.now();
      invalidate();
    } catch {
      if (!request.signal.aborted) view.status.textContent = "The model could not load. The values are shown below.";
    }
  }

  function markGroups(view) {
    const boxes = new Map();
    view.model.traverse((node) => {
      const id = node.userData.group_id;
      if (!id || !node.userData.cord_id) return;
      if (!boxes.has(id)) boxes.set(id, new THREE.Box3());
      boxes.get(id).expandByObject(node);
    });
    view.boxes = [...boxes].map(([id, bounds]) => {
      bounds.expandByScalar(0.0035);
      const marker = new THREE.Box3Helper(bounds, groupColors[id - 1]);
      marker.material.transparent = true;
      view.scene.add(marker);
      return { key: `G${id}`, bounds, marker };
    });
    highlight();
  }

  function highlight() {
    for (const box of views.overview.boxes || []) {
      box.marker.material.opacity = !selected || selected === box.key ? 0.8 : 0.19;
    }
    invalidate();
  }

  function pickGroup(view, event) {
    if (!view.camera || !view.boxes) return;
    const r = view.canvas.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(
      new THREE.Vector2((2 * (event.clientX - r.left)) / r.width - 1, 1 - (2 * (event.clientY - r.top)) / r.height),
      view.camera,
    );
    const point = new THREE.Vector3();
    let nearest,
      distance = Infinity;
    for (const box of view.boxes) {
      if (!ray.ray.intersectBox(box.bounds, point)) continue;
      const next = point.distanceToSquared(ray.ray.origin);
      if (next < distance) {
        distance = next;
        nearest = box.key;
      }
    }
    if (nearest) selectGroup(nearest);
  }
  for (const view of Object.values(views)) {
    const { canvas } = view;
    let drag;
    canvas.addEventListener("pointerdown", (event) => {
      canvas.setPointerCapture(event.pointerId);
      drag = { x: event.clientX, y: event.clientY, moved: false, pan: panMode || event.shiftKey };
    });
    canvas.addEventListener("pointermove", (event) => {
      if (!drag) return;
      const dx = event.clientX - drag.x,
        dy = event.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 5) return;
      if (drag.pan) pan(dx / canvas.clientWidth, dy / canvas.clientHeight);
      else {
        azimuth -= dx * 0.012;
        pitch = Math.max(-0.65, Math.min(0.65, pitch + dy * 0.007));
      }
      drag = { ...drag, x: event.clientX, y: event.clientY, moved: true };
      invalidate();
    });
    canvas.addEventListener("pointerup", (event) => {
      if (!drag?.moved && view === views.overview) pickGroup(view, event);
    });
    canvas.addEventListener("lostpointercapture", () => {
      drag = null;
    });
    canvas.addEventListener(
      "wheel",
      (event) => {
        event.preventDefault();
        const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 120 : 1);
        setZoom(zoom * Math.exp(-Math.max(-160, Math.min(160, delta)) * 0.003));
      },
      { passive: false },
    );

    new ResizeObserver(invalidate).observe(canvas);
  }
  function setZoom(value) {
    const wasZoomed = zoom > 1;
    zoom = Math.max(0.5, Math.min(4, value));
    if (wasZoomed !== (zoom > 1)) setPanMode(zoom > 1);
    get("reset").textContent = `${Math.round(zoom * 100)}%`;
    invalidate();
  }
  function setPanMode(value) {
    panMode = value;
    get("pan").setAttribute("aria-pressed", String(value));
  }
  function pan(x, y) {
    panX = Math.max(-0.9, Math.min(0.9, panX + x / zoom));
    panY = Math.max(-0.9, Math.min(0.9, panY + y / zoom));
    invalidate();
  }
  get("pan").onclick = () => setPanMode(!panMode);
  const directions = { left: [-0.13, 0], right: [0.13, 0], up: [0, -0.13], down: [0, 0.13] };
  document.querySelectorAll("[data-pan]").forEach((button) => {
    button.onclick = () => pan(...directions[button.dataset.pan]);
  });
  get("near").onclick = () => setZoom(zoom * 1.25);
  get("far").onclick = () => setZoom(zoom / 1.25);
  get("reset").onclick = () => {
    azimuth = 0.13;
    pitch = 0.04;
    panX = panY = 0;
    setPanMode(false);
    setZoom(1);
  };
  const groupButtons = Object.entries(HUANUCO).map(([key, data]) => {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.group = key;
    button.setAttribute("aria-pressed", "false");
    button.style.borderBottom = `3px solid #${groupColors[Number(key.slice(1)) - 1].toString(16).padStart(6, "0")}`;
    const total = document.createElement("small");
    total.textContent = data.values.reduce((sum, value) => sum + value, 0).toLocaleString("en");
    button.append(key, total);
    button.onclick = () => selectGroup(key);
    return button;
  });
  get("groups").append(...groupButtons);

  function valuesText(values) {
    return values.map((v) => v?.toLocaleString("en") ?? "—").join(" · ");
  }
  function displaySlide() {
    const data = HUANUCO[selected];
    const hit = data.matches[index];
    get("hit-name").textContent = hit?.name || "No comparable groups";
    get("hit-values").textContent = hit ? valuesText(hit.values) : "";
    get("position").textContent = hit ? `${index + 1} / ${data.matches.length}` : "0 / 0";
    get("distance").textContent = hit
      ? data.single
        ? `Δ value ${hit.distance}`
        : `L2 ${hit.distance.toFixed(4)}`
      : "";
    for (const action of ["prev", "next", "play"]) get(action).disabled = data.matches.length < 2;
    get("open").hidden = !hit;
    if (hit) get("open").href = hit.href;
    load(views.hit, hit?.model);
  }
  function move(step) {
    const count = HUANUCO[selected]?.matches.length || 0;
    if (count < 2) return;
    slideDirection = step;
    index = (index + step + count) % count;
    displaySlide();
  }
  function stop() {
    clearInterval(timer);
    timer = null;
    get("play").textContent = "▶";
    get("play").setAttribute("aria-pressed", "false");
    get("play").setAttribute("aria-label", "Play carousel");
  }
  function selectGroup(key) {
    stop();
    selected = key;
    index = 0;
    slideDirection = 1;
    groupButtons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.group === key)));
    get("details").hidden = false;
    get("ref-name").textContent = `Huánuco · ${key}`;
    get("ref-values").textContent = valuesText(HUANUCO[key].values);
    highlight();
    load(views.ref, `huanuco-${key.slice(1)}.glb`);
    displaySlide();
  }
  get("prev").onclick = () => {
    stop();
    move(-1);
  };
  get("next").onclick = () => {
    stop();
    move(1);
  };
  get("play").onclick = () => {
    if (timer !== null) return stop();
    timer = setInterval(() => move(1), 4500);
    get("play").textContent = "Ⅱ";
    get("play").setAttribute("aria-pressed", "true");
    get("play").setAttribute("aria-label", "Pause carousel");
  };
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop();
  });
  get("carousel").addEventListener("keydown", (event) => {
    if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
    event.preventDefault();
    stop();
    move(event.key === "ArrowRight" ? 1 : -1);
  });
  load(views.overview, "huanuco-all.glb");
})();
