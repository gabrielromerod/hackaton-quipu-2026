import * as THREE from "three";
import { DIM, PLACED } from "../../domain/palette.js";

const FADED = 0.18; // cords outside the focus
const scratch = new THREE.Color();
const hsl = { h: 0, s: 0, l: 0 };

// Vivid mode boosts saturation on a copy of the vertex colours; the recorded attribute is never altered.
function vividColors(source) {
  const array = new Float32Array(source.array.length);
  for (let i = 0; i < source.count; i++) {
    scratch.setRGB(source.getX(i), source.getY(i), source.getZ(i)).convertLinearToSRGB();
    scratch.getHSL(hsl);
    const s = hsl.s < 0.04 ? hsl.s : Math.min(1, hsl.s * 1.78 + 0.06);
    const l = Math.min(0.95, hsl.l < 0.48 ? hsl.l * 1.24 + 0.05 : hsl.l * 1.04);
    scratch.setHSL(hsl.h, s, l).convertSRGBToLinear();
    array.set([scratch.r, scratch.g, scratch.b], i * 3);
  }
  return new THREE.BufferAttribute(array, 3);
}

function useVertexColors(mesh, vivid) {
  const geometry = mesh.geometry;
  if (!geometry?.attributes?.color) return;
  geometry.userData.colorOrig ??= geometry.attributes.color;
  if (vivid) geometry.userData.colorVivid ??= vividColors(geometry.userData.colorOrig);
  const wanted = vivid ? geometry.userData.colorVivid : geometry.userData.colorOrig;
  if (geometry.attributes.color === wanted) return;
  geometry.setAttribute("color", wanted);
  geometry.attributes.color.needsUpdate = true;
}

// Decides what each mesh looks like: the recorded colours, or a flat colour for a mode, faded outside the selection.
export class Colorist {
  mode = "recorded";
  dim = false;
  accent = "#ffffff"; // a selected cord brightens; the rest fade, so no hue is needed
  sets = [];
  setsWithAncestors = true;
  #selected = null;
  #focus = new Set();

  constructor(world, loop) {
    this.world = world;
    this.loop = loop;
  }

  configure(patch) {
    Object.assign(this, patch);
    this.apply();
  }

  // `node` is the highlighted cord (or null); `focus` the ids that keep full opacity while dimming is on.
  highlight(node, focus) {
    this.#selected = node;
    this.#focus = focus;
    this.apply();
  }

  reset() {
    this.#selected = null;
    this.#focus = new Set();
  }

  // A cord takes the colour of the first set naming it or, with subsidiaries, naming one of its ancestors.
  #setColorOf(node) {
    const { byId } = this.world;
    for (let n = node; n; n = this.setsWithAncestors ? byId.get(n.userData.parent_cord_id) : null) {
      const set = this.sets.find((s) => s.ids.has(n.userData.cord_id));
      if (set) return set.color;
    }
    return null;
  }

  // { color, opacity, transparent } for a cord under the current mode; `color` null means the recorded vertex colours.
  #paintFor(cord, material) {
    const base = material.userData.base;
    const plain = { color: null, opacity: base.opacity, transparent: base.transparent };
    const faded = (opacity) => ({ color: DIM, opacity, transparent: true });
    if (this.mode === "inferred") {
      const name = material.name || "";
      const inferred = name === "cord_imputed_length" || name === "knot_inferred_position";
      const attachment = cord.userData.attachment;
      const placed = Boolean(attachment) && attachment.position_source !== "recorded";
      if (inferred || placed) return { color: inferred ? this.accent : PLACED, opacity: 1, transparent: false };
      return faded(0.35);
    }
    if (this.mode === "sets") {
      const color = this.#setColorOf(cord);
      return color ? { ...plain, color } : faded(0.3);
    }
    return plain;
  }

  #applyToMesh(mesh) {
    const material = mesh.material;
    const node = this.world.nodeOf(mesh);
    const cord = node && node !== this.world.primary ? node : null;
    const paint = cord
      ? this.#paintFor(cord, material)
      : { color: null, opacity: material.userData.base.opacity, transparent: material.userData.base.transparent };
    if (cord && this.#selected && this.dim && !this.#focus.has(cord.userData.cord_id)) {
      paint.opacity = Math.min(paint.opacity, FADED);
      paint.transparent = true;
    }
    if (material.vertexColors !== !paint.color || material.transparent !== paint.transparent)
      material.needsUpdate = true; // new shader
    if (paint.color) {
      material.vertexColors = false;
      material.color.set(paint.color).convertSRGBToLinear();
      if (/^knot_/.test(material.name || "")) material.color.multiplyScalar(0.62); // knots a shade darker so they stand out
    } else {
      useVertexColors(mesh, this.mode === "vivid");
      material.vertexColors = true;
      material.color.setRGB(1, 1, 1);
    }
    material.opacity = paint.opacity;
    material.transparent = paint.transparent;
    material.depthWrite = !paint.transparent || paint.opacity > 0.5;
    const lit = node && node === this.#selected;
    material.emissive.set(lit ? this.accent : "#000000");
    material.emissiveIntensity = lit ? 0.22 : 0;
  }

  apply() {
    if (!this.world.loaded) return;
    this.world.model.traverse((o) => o.isMesh && this.#applyToMesh(o));
    this.loop.invalidate();
  }
}
