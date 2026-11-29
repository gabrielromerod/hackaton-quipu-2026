import * as THREE from "three";

const STIFFNESS = 28;
const DAMPING = 4.6;
const REST = 1e-4;

// Every cord hangs from a pivot at its tie and swings as a damped spring; a subsidiary follows its parent's motion.
export class CordPhysics {
  #list = [];
  #byId = new Map();
  #active = false;
  #wave = null;
  #grabbed = null;

  constructor(world, loop) {
    this.world = world;
    this.loop = loop;
  }

  // Wrap each cord in a pivot at its tie. Parents come first, so their pivots move before their children's.
  attach() {
    const { nodes, byId, model } = this.world;
    const isChild = (c) => byId.has(c.userData.parent_cord_id);
    const roots = nodes.filter((c) => !isChild(c));
    const subs = nodes.filter(isChild).sort((a, b) => (a.userData.level || 2) - (b.userData.level || 2));
    this.#list = [...roots, ...subs].map((cord) => this.#pivotFor(cord, model, isChild(cord)));
    this.#byId = new Map(this.#list.map((p) => [p.cord.userData.cord_id, p]));
    this.#wave = null;
  }

  #pivotFor(cord, model, hasParent) {
    const start = cord.userData.display_start || [0, 0, 0];
    const pivot = new THREE.Group();
    pivot.position.set(...start);
    (cord.parent || model).add(pivot);
    pivot.add(cord);
    cord.position.set(-start[0], -start[1], -start[2]);
    return {
      cord,
      pivot,
      start: new THREE.Vector3(...start),
      dy: cord.userData.direction === "up" ? 1 : -1,
      rx: 0,
      rz: 0,
      vx: 0,
      vz: 0,
      parentId: hasParent ? cord.userData.parent_cord_id : null,
    };
  }

  reset() {
    this.#list = [];
    this.#byId = new Map();
    this.#wave = null;
  }

  physicsOf(node) {
    return this.#byId.get(node.userData.cord_id) ?? null;
  }

  // --- grabbing a cord with the pointer -------------------------------------------------------------------------
  grab(phys) {
    this.#grabbed = phys;
  }

  release() {
    this.#grabbed = null;
  }

  // Swing the grabbed cord towards a point in the world (on the plane the grab started on).
  dragTo(phys, point) {
    const rel = point.clone().sub(phys.pivot.position);
    const denom = Math.max(0.03, rel.length());
    const angle = (v) => THREE.MathUtils.clamp(Math.asin(THREE.MathUtils.clamp(v / denom, -0.92, 0.92)), -0.85, 0.85);
    const rz = -phys.dy * angle(rel.x);
    const rx = phys.dy * angle(rel.z);
    phys.vz = (rz - phys.rz) * 14;
    phys.vx = (rx - phys.rx) * 14;
    phys.rz = rz;
    phys.rx = rx;
    this.#active = true;
    this.loop.invalidate();
  }

  // --- the ripple ------------------------------------------------------------------------------------------------
  startWave() {
    const roots = this.#list.filter((p) => !p.parentId && p.cord.visible).sort((a, b) => a.start.x - b.start.x);
    if (!roots.length) return;
    this.#wave = { roots, index: 0, elapsed: 0, interval: Math.min(0.028, 1.4 / roots.length) };
    this.loop.invalidate();
  }

  #stepWave(dt) {
    const wave = this.#wave;
    if (!wave) return;
    wave.elapsed += dt;
    while (wave.index < wave.roots.length && wave.index * wave.interval <= wave.elapsed) {
      const p = wave.roots[wave.index++];
      p.vz += 2.3;
      p.vx += 1.4;
      this.#active = true;
    }
    if (wave.index === wave.roots.length) this.#wave = null;
  }

  // --- integration -------------------------------------------------------------------------------------------------
  update(dt) {
    this.#stepWave(dt);
    if (!this.#active) return { changed: false, active: Boolean(this.#wave) };
    const h = Math.min(0.033, Math.max(0.002, dt));
    let moved = false;
    let live = false;
    for (const p of this.#list) {
      moved = this.#followParent(p) || moved;
      if (this.#grabbed !== p) live = this.#integrate(p, h) || live;
      if (p.pivot.rotation.x !== p.rx || p.pivot.rotation.z !== p.rz) {
        p.pivot.rotation.set(p.rx, 0, p.rz);
        moved = true;
      }
    }
    this.#active = live || moved;
    return { changed: moved, active: this.#active || Boolean(this.#wave) };
  }

  // A subsidiary's pivot rides on its parent cord, so it moves when the parent swings.
  #followParent(p) {
    if (!p.parentId) return false;
    const parent = this.world.byId.get(p.parentId);
    parent.updateMatrixWorld(true);
    const at = parent.localToWorld(p.start.clone());
    if (p.pivot.position.distanceToSquared(at) <= 1e-10) return false;
    p.pivot.position.copy(at);
    return true;
  }

  // One spring step; returns whether the cord is still in motion.
  #integrate(p, h) {
    p.vz += (-STIFFNESS * p.rz - DAMPING * p.vz) * h;
    p.vx += (-STIFFNESS * p.rx - DAMPING * p.vx) * h;
    p.rx += p.vx * h;
    p.rz += p.vz * h;
    if (Math.abs(p.rx) < REST && Math.abs(p.vx) < REST) p.rx = p.vx = 0;
    if (Math.abs(p.rz) < REST && Math.abs(p.vz) < REST) p.rz = p.vz = 0;
    return Boolean(p.rx || p.rz || p.vx || p.vz);
  }
}
