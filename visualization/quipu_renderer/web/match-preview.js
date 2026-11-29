/* Show the actual group meshes in the cards, with a single shared WebGL renderer. */
function createMatchPreviews(lightScene, ply) {
  const width = 360;
  const height = 134;
  const loader = new THREE.GLTFLoader();
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let renderer;
  let observer;
  let controller;
  const running = new Set();
  let frame = null;

  function dispose(root) {
    root.traverse((node) => {
      if (!node.isMesh) return;
      node.geometry.dispose();
      node.material.dispose();
    });
  }

  function clear() {
    observer?.disconnect();
    controller?.abort();
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    for (const preview of running) dispose(preview.scene);
    running.clear();
  }

  function render(preview, progress) {
    const time = progress * preview.cords.length;
    preview.cords.forEach(({ node, meshes }, i) => {
      const part = Math.max(0, Math.min(1, time - i));
      node.visible = part > 0;
      for (const mesh of meshes) {
        const cutoff = /^knot_/.test(mesh.material.name) ? Number(part > 0.78) : part;
        mesh.geometry.setDrawRange(0, 3 * Math.floor((mesh.geometry.index.count * cutoff) / 3));
      }
    });
    renderer.render(preview.scene, preview.camera);
    const ctx = preview.canvas.getContext("2d");
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(renderer.domElement, 0, 0);
  }

  function step(now) {
    for (const item of running) {
      item.start ??= now;
      const progress = Math.min(1, (now - item.start) / 680);
      if (progress < 1 && now - (item.last ?? -Infinity) < 32) continue;
      item.last = now;
      render(item, progress);
      if (progress === 1) {
        dispose(item.scene);
        running.delete(item);
      }
    }
    frame = running.size ? requestAnimationFrame(step) : null;
  }

  async function load(canvas, signal) {
    try {
      renderer ??= new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setSize(width, height, false);
      renderer.outputEncoding = THREE.sRGBEncoding;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.1;
      const response = await fetch(canvas.dataset.preview, { signal });
      if (!response.ok) throw Error(response.statusText);
      const bytes = await response.arrayBuffer();
      const gltf = await new Promise((resolve, reject) => loader.parse(bytes, "", resolve, reject));
      if (signal.aborted) {
        dispose(gltf.scene);
        return;
      }
      const scene = new THREE.Scene();
      lightScene(scene);
      scene.add(gltf.scene);
      const cords = [];
      gltf.scene.traverse((node) => {
        if (!node.userData.cord_id) return;
        const meshes = [];
        node.traverse((mesh) => {
          if (!mesh.isMesh) return;
          meshes.push(mesh);
          if (node.userData.twist) {
            mesh.material = mesh.material.clone();
            mesh.material.bumpMap = ply;
            mesh.material.bumpScale = 0.4;
          }
        });
        cords.push({ node, meshes });
      });
      const bounds = new THREE.Box3().setFromObject(gltf.scene);
      const extent = bounds.getSize(new THREE.Vector3());
      // The expanded layout uses display spacing. Widen narrow silhouettes for a readable thumbnail.
      gltf.scene.scale.x = THREE.MathUtils.clamp((0.4 * extent.y) / extent.x, 1, 2.7);
      bounds.setFromObject(gltf.scene);
      const size = bounds.getSize(new THREE.Vector3());
      const center = bounds.getCenter(new THREE.Vector3());
      const aspect = width / height;
      const span = Math.max(0.03, size.y, size.x / aspect) * 1.13;
      const camera = new THREE.OrthographicCamera(
        (-span * aspect) / 2,
        (span * aspect) / 2,
        span / 2,
        -span / 2,
        0.001,
        100,
      );
      camera.position.set(center.x, center.y, bounds.max.z + 1);
      camera.lookAt(center);
      const preview = { canvas, scene, camera, cords };
      if (reduceMotion.matches || cords.length > 64) {
        render(preview, 1);
        dispose(scene);
      } else {
        running.add(preview);
        if (frame === null) frame = requestAnimationFrame(step);
      }
    } catch (error) {
      if (signal.aborted) return;
      const image = document.createElement("img");
      image.alt = canvas.getAttribute("aria-label");
      image.src = canvas.dataset.preview.replace(/\.glb\?.*$/, ".svg?view=fallback");
      canvas.replaceWith(image);
    }
  }

  function mount(list) {
    const elements = list.querySelectorAll("canvas[data-preview]");
    if (!elements.length) return;
    controller = new AbortController();
    const { signal } = controller;
    observer = new IntersectionObserver(
      (entries, active) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          active.unobserve(entry.target);
          load(entry.target, signal);
        }
      },
      { threshold: 0.2 },
    );
    elements.forEach((element) => observer.observe(element));
  }

  return { clear, mount };
}
