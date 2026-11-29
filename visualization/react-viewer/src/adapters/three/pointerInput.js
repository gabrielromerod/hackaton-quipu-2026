import * as THREE from "three";

const CLICK_PX = 4; // a press and release that moved less than this is a click
const GRAB_PX = 6; // a cord must be dragged this far before it starts to swing
const IDLE_CURSOR = "move"; // dragging the background moves the camera

// Mouse and touch on the canvas. Pressing on a cord grabs it (it swings on a spring and settles), pressing on empty
// space moves the camera, a click selects what is under the pointer, hovering names the cord, the wheel zooms under it.
export class PointerInput {
  #raycaster = new THREE.Raycaster();
  #ndc = new THREE.Vector2();
  #down = null;
  #grab = null;
  #hovered = null;
  #hoverQueued = false;
  #disposed = false;
  #listeners = [];

  // `on`: { pick(node|null), pickGroup(number), hover(node|null), hoverMove(x, y) }
  constructor({ stage, world, rig, physics, boxes, on }) {
    Object.assign(this, { stage, world, rig, physics, boxes, on });
    this.canvas = stage.canvas;
    this.canvas.style.cursor = IDLE_CURSOR;
    this.#listen("wheel", (e) => this.#wheel(e), { passive: false, capture: true });
    this.#listen("pointerdown", (e) => this.#onDown(e), true);
    this.#listen("pointermove", (e) => this.#onMove(e));
    this.#listen("pointermove", (e) => this.#onHover(e));
    this.#listen("pointerup", (e) => this.#onUp(e));
    this.#listen("pointercancel", (e) => this.#release(e));
    this.#listen("pointerleave", () => this.on.hover?.(null));
  }

  #listen(type, handler, options) {
    this.canvas.addEventListener(type, handler, options);
    this.#listeners.push([type, handler, options]);
  }

  #aim(e) {
    const r = this.canvas.getBoundingClientRect();
    this.#ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.#raycaster.setFromCamera(this.#ndc, this.stage.camera);
    return this.#raycaster;
  }

  #hitAt(e) {
    const shown = (o) => {
      for (let p = o; p; p = p.parent) if (!p.visible) return false;
      return true;
    };
    return this.#aim(e)
      .intersectObjects(this.world.meshes, false)
      .find((h) => shown(h.object));
  }

  #wheel(e) {
    e.preventDefault();
    e.stopImmediatePropagation();
    this.rig.zoomAt(Math.exp(Math.max(-100, Math.min(100, e.deltaY)) * 0.0045), this.#aim(e).ray);
  }

  #onDown(e) {
    this.#down = { x: e.clientX, y: e.clientY };
    if (!this.world.loaded || e.button !== 0 || !e.isPrimary || e.shiftKey || e.ctrlKey || e.metaKey) return;
    const hit = this.#hitAt(e);
    const node = hit ? this.world.nodeOf(hit.object) : null;
    const phys = node && node !== this.world.primary ? this.physics.physicsOf(node) : null;
    if (!phys) return;
    const normal = this.stage.camera.getWorldDirection(new THREE.Vector3()).negate();
    this.#grab = {
      phys,
      plane: new THREE.Plane().setFromNormalAndCoplanarPoint(normal, hit.point),
      pointerId: e.pointerId,
      moved: false,
    };
    this.physics.grab(phys);
    this.rig.controls.enabled = false;
    this.canvas.setPointerCapture(e.pointerId);
    this.canvas.style.cursor = "grabbing";
  }

  #onMove(e) {
    const grab = this.#grab;
    if (
      !grab ||
      e.pointerId !== grab.pointerId ||
      Math.hypot(e.clientX - this.#down.x, e.clientY - this.#down.y) <= GRAB_PX
    )
      return;
    grab.moved = true;
    const point = new THREE.Vector3();
    if (this.#aim(e).ray.intersectPlane(grab.plane, point)) this.physics.dragTo(grab.phys, point);
  }

  #release(e) {
    if (!this.#grab || e.pointerId !== this.#grab.pointerId) return;
    this.#grab = null;
    this.physics.release();
    this.rig.controls.enabled = true;
    this.canvas.style.cursor = IDLE_CURSOR;
  }

  #onUp(e) {
    const dragged = this.#grab?.pointerId === e.pointerId && this.#grab.moved;
    this.#release(e);
    const start = this.#down;
    if (!start || dragged || Math.hypot(e.clientX - start.x, e.clientY - start.y) > CLICK_PX) return;
    const hit = this.#hitAt(e);
    const group = hit ? null : this.boxes.hit(this.#raycaster);
    if (group !== null) this.on.pickGroup?.(group);
    else this.on.pick?.(hit ? this.world.nodeOf(hit.object) : null);
  }

  // Hover is checked once per frame at most; the page gets the cord under the pointer, and where the pointer is.
  #onHover(e) {
    if (this.#grab || e.buttons || this.#hoverQueued || !this.world.loaded) return;
    this.#hoverQueued = true;
    const { clientX, clientY } = e;
    requestAnimationFrame(() => {
      this.#hoverQueued = false;
      if (this.#disposed) return;
      const hit = this.#hitAt({ clientX, clientY });
      const node = hit ? this.world.nodeOf(hit.object) : null;
      const cord = node && node !== this.world.primary ? node : null;
      if (node !== this.#hovered) {
        this.#hovered = node;
        this.canvas.style.cursor = cord ? "pointer" : IDLE_CURSOR;
        this.on.hover?.(cord);
      }
      this.on.hoverMove?.(clientX, clientY);
    });
  }

  dispose() {
    this.#disposed = true;
    this.#listeners.forEach(([type, handler, options]) => this.canvas.removeEventListener(type, handler, options));
  }
}
