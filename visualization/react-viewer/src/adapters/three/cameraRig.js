import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { alignDrop, centreDrop, contextExtent, easeInOutCubic, heightFill, widthFill } from "../../domain/framing.js";

const { Vector3, Box3 } = THREE;
const FRONT = new Vector3(0, 0, 1);

// A quipu much wider than tall is seen almost head-on, so its whole length uses the width of the screen.
const homeDirectionFor = (size) =>
  size.x / Math.max(size.y, 1e-6) > 3 ? new Vector3(0.05, 0.05, 1) : new Vector3(0.42, 0.22, 1);

// Where the camera is and where it goes: framing a part of the quipu so it fits the free area of the screen, flying
// between framings, zooming and panning. The free area is what is left once the toolbar, the transport and the data
// drawer (the "margins", measured by the page) are subtracted.
export class CameraRig {
  margins = { right: 0, top: 190, bottom: 130 };
  homeDir = new Vector3(0.42, 0.22, 1);
  #flight = null;

  constructor(stage, world, loop) {
    this.camera = stage.camera;
    this.canvas = stage.canvas;
    this.world = world;
    this.loop = loop;
    this.controls = this.#makeControls();
  }

  #makeControls() {
    const controls = new OrbitControls(this.camera, this.canvas);
    controls.enableDamping = true;
    controls.panSpeed = 1.25;
    controls.screenSpacePanning = true;
    controls.mouseButtons.LEFT = THREE.MOUSE.PAN; // drag moves, right-drag rotates: one fixed, predictable mapping
    controls.mouseButtons.RIGHT = THREE.MOUSE.ROTATE;
    controls.touches.ONE = THREE.TOUCH.PAN;
    controls.touches.TWO = THREE.TOUCH.DOLLY_ROTATE;
    controls.addEventListener("change", this.loop.invalidate);
    controls.addEventListener("start", () => {
      controls.autoRotate = false;
      this.#flight = null;
    });
    return controls;
  }

  get target() {
    return this.controls.target;
  }

  get distance() {
    return this.camera.position.distanceTo(this.controls.target);
  }

  get direction() {
    return this.camera.position.clone().sub(this.controls.target);
  }

  update() {
    const flying = this.#stepFlight();
    const moving = this.controls.update() || flying;
    return { changed: moving, active: moving || this.controls.autoRotate };
  }

  // --- the free area -----------------------------------------------------------------------------------------------
  // The data drawer covers the right edge: shift the projection so the model stays centred in what is left visible.
  setMargins({ right, top, bottom }) {
    Object.assign(this.margins, { right, top, bottom });
    this.applyViewOffset();
  }

  applyViewOffset() {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (!w || !h) return;
    const drop = centreDrop(this.margins);
    if (this.margins.right || drop) this.camera.setViewOffset(w, h, this.margins.right / 2, -drop, w, h);
    else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
    this.loop.invalidate();
  }

  // --- framing -------------------------------------------------------------------------------------------------------
  // Camera position and target that fit `bounds` into the free area, seen from direction `dir`. `strict` keeps the framed
  // part clear of the toolbar and the transport (used for a selection, which must be fully readable).
  framing(dir, bounds = this.world.box, strict = false) {
    const center = bounds.getCenter(new Vector3());
    const normal = (dir?.lengthSq() ? dir : FRONT).clone().normalize();
    const right = new Vector3().crossVectors(this.camera.up, normal).normalize();
    const up = new Vector3().crossVectors(normal, right);
    const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const fy = heightFill({ ...this.margins, height: this.canvas.clientHeight }, strict);
    const fx = widthFill({ right: this.margins.right, width: this.canvas.clientWidth });
    let dist = 0.02;
    let halfHeight = 0; // the largest extent along the screen's up axis
    for (const x of [bounds.min.x, bounds.max.x])
      for (const y of [bounds.min.y, bounds.max.y])
        for (const z of [bounds.min.z, bounds.max.z]) {
          const offset = new Vector3(x, y, z).sub(center);
          halfHeight = Math.max(halfHeight, Math.abs(offset.dot(up)));
          const needY = Math.abs(offset.dot(up)) / tan / fy;
          const needX = Math.abs(offset.dot(right)) / (tan * this.camera.aspect) / fx;
          dist = Math.max(dist, offset.dot(normal) + Math.max(needY, needX));
        }
    // A quipu taller than the free area is drawn with its top at the toolbar's edge and the rest hanging off the bottom:
    // move the camera along the screen's up axis so the content appears lower (nothing is ever hidden under the toolbar).
    const height = Math.max(this.canvas.clientHeight, 1);
    const contentPx = (halfHeight / (dist * tan)) * height;
    const lowerPx = strict ? 0 : alignDrop({ ...this.margins, height }, contentPx);
    const lift = up.clone().multiplyScalar((lowerPx * 2 * dist * tan) / Math.max(this.canvas.clientHeight, 1));
    const target = center.clone().add(lift);
    return { pos: target.clone().addScaledVector(normal, dist), target, dist };
  }

  // A selection that is one thin cord would fill the screen with nothing around it: keep a third of the quipu in view.
  #withContext(bounds) {
    const full = this.world.box.getSize(new Vector3());
    const size = bounds.getSize(new Vector3());
    const center = bounds.getCenter(new Vector3());
    const out = bounds.clone();
    for (const axis of ["x", "y"]) {
      const extent = contextExtent(size[axis], full[axis]);
      out.min[axis] = Math.min(out.min[axis], center[axis] - extent / 2);
      out.max[axis] = Math.max(out.max[axis], center[axis] + extent / 2);
    }
    return out;
  }

  // --- moving the camera -----------------------------------------------------------------------------------------
  goTo(frame, ms = 0, from = null) {
    const { camera, controls } = this;
    controls.autoRotate = false;
    this.world.maxDist = Math.max(frame.dist, this.world.box.getSize(new Vector3()).length()) * 6;
    camera.near = Math.max(0.0002, frame.dist / 500);
    camera.far = Math.max(50, frame.dist * 30);
    if (ms) {
      this.#flight = {
        t0: performance.now(),
        ms,
        fromPos: (from?.pos ?? camera.position).clone(),
        fromTarget: (from?.target ?? controls.target).clone(),
        to: frame,
      };
    } else {
      camera.position.copy(frame.pos);
      controls.target.copy(frame.target);
      this.#flight = null;
    }
    camera.updateProjectionMatrix();
    if (!ms) controls.update();
    this.loop.invalidate();
  }

  // The camera flies between framings with an ease, so a selection glides into view instead of cutting.
  #stepFlight() {
    const f = this.#flight;
    if (!f) return false;
    const k = Math.min(1, (performance.now() - f.t0) / f.ms);
    const e = easeInOutCubic(k);
    this.camera.position.lerpVectors(f.fromPos, f.to.pos, e);
    this.controls.target.lerpVectors(f.fromTarget, f.to.target, e);
    this.camera.lookAt(this.controls.target);
    if (k >= 1) this.#flight = null;
    return true;
  }

  #frame(dir, bounds, ms, strict = false) {
    if (this.world.loaded && !bounds.isEmpty()) this.goTo(this.framing(dir, bounds, strict), ms);
  }

  // The framing a quipu opens on: seen from its home direction, whole, in the free area.
  // A preview (`still`) is seen almost head-on: its frame is small, so the rope must fill it, not be foreshortened.
  homeFrame(still = false) {
    this.homeDir = still ? new Vector3(0.15, 0.08, 1) : homeDirectionFor(this.world.box.getSize(new Vector3()));
    return this.framing(this.homeDir);
  }

  // The first view: at once when `still`, otherwise from the side and further back, sweeping into the home framing.
  begin(home, still) {
    if (still) return this.goTo(home, 0);
    const start = this.framing(new Vector3(-1.1, 0.5, 0.7));
    start.pos.sub(start.target).multiplyScalar(1.25).add(start.target);
    this.camera.position.copy(start.pos);
    this.controls.target.copy(start.target);
    this.goTo(home, 2600, start);
  }

  stopFlight() {
    this.#flight = null;
  }

  fit() {
    this.#frame(this.direction, this.world.box, 900);
  }

  front() {
    this.#frame(FRONT, this.world.box, 900);
  }

  oblique() {
    this.#frame(this.homeDir, this.world.box, 900);
  }

  fitCords(ids) {
    this.#frame(this.direction, this.#withContext(this.world.boundsOf(ids)), 1100, true);
  }

  // Fly to one cord (with its subsidiaries) so the selection is never off screen.
  focusNode(node) {
    if (!node || node === this.world.primary) return;
    const bounds = new Box3().setFromObject(node);
    const pad = Math.max(...bounds.getSize(new Vector3()).toArray()) * 0.6;
    bounds.expandByScalar(Math.max(pad, 0.03));
    this.#frame(this.direction, this.#withContext(bounds), 1000, true);
  }

  // `ray` (optional) anchors the zoom under the pointer instead of the screen centre.
  zoomAt(factor, ray = null) {
    const { camera, controls } = this;
    const anchor = controls.target.clone();
    if (ray) {
      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(
        camera.getWorldDirection(new Vector3()),
        controls.target,
      );
      ray.intersectPlane(plane, anchor);
    }
    const dist = this.distance * factor;
    if ((factor < 1 && dist < 0.004) || (factor > 1 && dist > this.world.maxDist)) return;
    camera.position.sub(anchor).multiplyScalar(factor).add(anchor);
    controls.target.sub(anchor).multiplyScalar(factor).add(anchor);
    camera.near = Math.max(dist / 300, 0.0002);
    camera.updateProjectionMatrix();
    this.loop.invalidate();
  }

  pan(dx, dy) {
    const step = Math.max(0.015, this.distance * 0.22);
    const right = new Vector3();
    const up = new Vector3();
    this.camera.matrixWorld.extractBasis(right, up, new Vector3());
    const delta = new Vector3().addScaledVector(right, dx * step).addScaledVector(up, dy * step);
    this.camera.position.add(delta);
    this.controls.target.add(delta);
    this.controls.update();
    this.loop.invalidate();
  }

  dispose() {
    this.controls.dispose();
  }
}
