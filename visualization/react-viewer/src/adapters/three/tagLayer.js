import * as THREE from "three";
import { TAG_PX, labelStep, tagScale } from "../../domain/framing.js";
import { valueText } from "../../domain/cords.js";
import { makeTag } from "./tagTextures.js";

// Cord tags: the order at the tie and the value at the tip. They keep a readable size on screen, so on a crowded view
// only every Nth cord is tagged; zooming in tags more of them.
export class TagLayer {
  #sprites = [];
  #group = null;
  #visible = false;
  #step = 1;

  // `onThin` runs when the thinning changed, so the drawing can refresh which tags are shown.
  constructor(world, stage, rig, onThin) {
    this.world = world;
    this.stage = stage;
    this.rig = rig;
    this.onThin = onThin;
  }

  // Add a sprite that stays `px` tall on screen (also used for group names).
  track(sprite) {
    this.#sprites.push(sprite);
    this.size(sprite);
    return sprite;
  }

  size(sprite) {
    const h = tagScale(sprite.userData.px, this.stage.canvas.clientHeight, this.stage.camera.fov);
    sprite.scale.set(h * sprite.userData.aspect, h, 1);
  }

  sizeAll() {
    this.#sprites.forEach((s) => this.size(s));
  }

  // `expanded` layouts have room for a tag on every subsidiary; the measured layout does not.
  build(expanded) {
    const { world } = this;
    const unit = expanded ? 0.0055 : 0.0024; // about 0.55 cm tall when expanded (column pitch 1.4 cm)
    const rankOf = new Map(world.steps.map((s, i) => [s.id, i]));
    this.#group = new THREE.Group();
    this.#group.visible = this.#visible;
    for (const cord of world.nodes) {
      const u = cord.userData;
      const dy = u.direction === "up" ? 1 : -1;
      const [x, y, z] = u.display_start;
      let order = null;
      if (u.level === 1 || !world.byId.has(u.parent_cord_id)) {
        order = this.track(makeTag(u.label, true, TAG_PX)); // on the other side of the primary cord
        order.position.set(x, -dy * (expanded ? 0.011 : 0.006), z);
      } else if (expanded) {
        order = this.track(makeTag(u.label, true, 17)); // subsidiary tag just past its tie
        order.position.set(x + 0.006, y - dy * 0.75 * unit, z);
      }
      const value = this.track(makeTag(valueText(u), false, TAG_PX));
      value.position.set(u.display_end[0], u.display_end[1] + dy * 1.3 * unit, u.display_end[2]);
      value.visible = false;
      u.tags = [order, value];
      u.rank = rankOf.get(u.cord_id) ?? 0;
      if (order) this.#group.add(order);
      cord.add(value); // the value tag swings with its cord
    }
    world.model.add(this.#group);
  }

  clear() {
    this.#group = null;
    this.#sprites = [];
    this.#step = 1;
  }

  setVisible(on) {
    this.#visible = on;
    if (this.#group) this.#group.visible = on;
    if (on) this.#thin(true);
    else this.onThin();
  }

  // The drawing calls this for each cord as it appears.
  syncStep(node, progress) {
    const tags = node.userData.tags;
    if (!tags) return;
    if (tags[0]) tags[0].visible = progress > 0 && !tags[0].userData.thin;
    tags[1].visible = this.#visible && progress >= 1 && !tags[1].userData.thin;
  }

  update() {
    if (this.#visible && this.#group) this.#thin();
  }

  #thin(force = false) {
    const { world, stage, rig } = this;
    const roots = world.nodes.filter((n) => !world.byId.has(n.userData.parent_cord_id)).length || 1;
    const pxPerMetre =
      stage.canvas.clientHeight /
      (2 * Math.max(rig.distance, 1e-4) * Math.tan(THREE.MathUtils.degToRad(stage.camera.fov / 2)));
    const pitch = (world.box.getSize(new THREE.Vector3()).x / roots) * pxPerMetre;
    const step = labelStep(pitch);
    if (step === this.#step && !force) return;
    this.#step = step;
    for (const cord of world.nodes) {
      const u = cord.userData;
      u.tags?.forEach((tag) => tag && (tag.userData.thin = u.rank % step !== 0));
    }
    this.onThin();
  }
}
