import * as THREE from "three";

// What is on stage: the loaded model and the indexes every other part reads. Parts never keep their own copies.
export class QuipuWorld {
  model = null;
  nodes = []; // every cord node except the primary cord
  primary = null;
  byId = new Map();
  meshes = []; // every mesh, for picking
  steps = []; // [{ id, node }] in reading order, primary cord first
  box = new THREE.Box3();

  get loaded() {
    return this.model !== null;
  }

  // Width over height of the whole model: a quipu 20 times wider than tall needs a wide frame to be seen at all.
  get aspect() {
    const size = this.box.getSize(new THREE.Vector3());
    return size.x / Math.max(size.y, 1e-6);
  }

  // Above this many cords, shadows, thickening and the rope texture cost more than they add.
  get heavy() {
    return this.nodes.length > 400;
  }

  // The cord (or the primary cord) a mesh belongs to.
  nodeOf(object) {
    let o = object;
    while (o && !(o.userData && (o.userData.cord_id || o === this.primary))) o = o.parent;
    return o;
  }

  idOf(node) {
    return node === this.primary ? "primary_cord" : node.userData.cord_id;
  }

  // Bounds of the given cords, as they stand now.
  boundsOf(ids) {
    const bounds = new THREE.Box3();
    for (const id of ids) {
      const node = this.byId.get(id);
      if (node) bounds.expandByObject(node);
    }
    return bounds;
  }

  clear() {
    this.model?.traverse((o) => {
      if (!o.isMesh) return;
      o.geometry.dispose();
      o.material.dispose();
    });
    this.model = null;
    this.nodes = [];
    this.primary = null;
    this.byId = new Map();
    this.meshes = [];
    this.steps = [];
  }
}
