import * as THREE from "three";
import { groupColor } from "../../domain/palette.js";
import { TAG_PX } from "../../domain/framing.js";
import { makeTag } from "./tagTextures.js";

const PAD = 0.006;

// One shaded rectangle behind each catalog group. Only the selected group shows its box (rectangle, edge and name);
// with nothing selected the quipu is left clean. Clicking inside the shown box selects that group.
export class GroupBoxes {
  #root = null;
  #planes = [];
  #selected = null;

  constructor(world, stage, loop, tags) {
    this.world = world;
    this.stage = stage;
    this.loop = loop;
    this.tags = tags;
  }

  build(groups) {
    this.clear();
    this.#root = new THREE.Group();
    this.world.model.updateMatrixWorld(true);
    for (const group of groups || []) {
      const bounds = this.world.boundsOf(group.member_ids);
      if (!bounds.isEmpty()) this.#add(group, bounds);
    }
    this.stage.scene.add(this.#root);
    this.#paint();
  }

  #add(group, bounds) {
    const size = bounds.getSize(new THREE.Vector3());
    const center = bounds.getCenter(new THREE.Vector3());
    const z = bounds.min.z - 0.004;
    const color = groupColor(group.number);
    const [x0, x1] = [center.x - size.x / 2 - PAD, center.x + size.x / 2 + PAD];
    const [y0, y1] = [center.y - size.y / 2 - PAD, center.y + size.y / 2 + PAD];
    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(x1 - x0, y1 - y0),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.13,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
    );
    plane.position.set(center.x, center.y, z);
    const corners = [
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1],
    ].map(([x, y]) => new THREE.Vector3(x, y, z));
    const edge = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(corners),
      new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9, toneMapped: false }),
    );
    const name = this.tags.track(makeTag(group.label ?? `G${group.number}`, true, TAG_PX));
    name.position.set(x0 + 0.008, y1 + 0.006, z);
    Object.assign(plane.userData, { group: group.number, parts: [plane, edge, name] });
    this.#root.add(plane, edge, name);
    this.#planes.push(plane);
  }

  select(number) {
    this.#selected = number;
    this.#paint();
  }

  #paint() {
    for (const plane of this.#planes) {
      const on = plane.userData.group === this.#selected;
      plane.userData.parts.forEach((part) => (part.visible = on));
    }
    this.loop.invalidate();
  }

  // The group whose shown box the ray passes through, or null.
  hit(ray) {
    const shown = this.#planes.filter((p) => p.visible);
    const hit = ray.intersectObjects(shown, false)[0];
    return hit ? hit.object.userData.group : null;
  }

  clear() {
    if (this.#root) this.stage.scene.remove(this.#root);
    this.#root = null;
    this.#planes = [];
  }
}
