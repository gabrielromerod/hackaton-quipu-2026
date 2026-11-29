import "../../../../quipu_renderer/web/timeline.js"; // sets window.QuipuTimeline; shared with the original viewer, not copied
import { DRAWING_SECONDS } from "../../domain/framing.js";

const TL = window.QuipuTimeline;

// The drawing sequence: the primary cord, then each cord in reading order; a cord grows from its tie and then its knots
// appear one by one. Playback state lives in the shared timeline; this class applies it to the meshes.
export class DrawingSequence {
  #tl = null;
  #progress = [];
  #lastSignature = "";

  constructor(world, loop, onTransport, tags) {
    this.world = world;
    this.loop = loop;
    this.onTransport = onTransport;
    this.tags = tags;
  }

  // Reading order from the cord records; also tags each cord with the knots that can be drawn.
  build() {
    const { world } = this;
    const order = TL.buildSequence(world.nodes.map((n) => n.userData));
    const nodes = [world.primary, ...order.map((id) => world.byId.get(id))].filter(Boolean);
    world.steps = nodes.map((node) => ({ id: world.idOf(node), node }));
    for (const n of nodes)
      n.userData.knotSteps = (n.userData.knots || []).map((k, i) => (k.display ? i : -1)).filter((i) => i >= 0);
    const count = world.steps.length;
    // A drawing takes about DRAWING_SECONDS at 1x whatever the size: 800 cords draw as briskly as 60.
    this.#tl = TL.createTimeline(count, {
      start: count,
      stepSeconds: Math.min(TL.stepSeconds(count), DRAWING_SECONDS / count),
    });
    this.#progress = [];
  }

  clear() {
    this.#tl = null;
    this.#progress = [];
  }

  get ready() {
    return this.#tl !== null;
  }

  update(dt) {
    const tl = this.#tl;
    if (!tl?.playing) return { changed: false, active: false };
    const advanced = tl.tick(dt);
    if (advanced) {
      this.apply();
      this.#report();
    }
    return { changed: advanced, active: true };
  }

  // Show every step as the timeline says (or only those whose progress changed).
  apply(force = false) {
    this.world.steps.forEach((_, i) => this.#showStep(i, force));
    this.loop.invalidate();
  }

  #showStep(i, force) {
    const p = this.#tl.progressOf(i);
    if (!force && this.#progress[i] === p) return;
    this.#progress[i] = p;
    const { node } = this.world.steps[i];
    node.visible = p > 0;
    this.tags.syncStep(node, p);
    if (p > 0) this.#growParts(node.userData, p);
  }

  #growParts(u, p) {
    const phase = TL.stepPhase(p, u.knotSteps.length);
    if (u.parts.cord) {
      const g = u.parts.cord.geometry;
      const d = u.draw || { loops: 0, tube: g.index ? g.index.count : 0 };
      g.setDrawRange(0, p >= 1 ? Infinity : d.loops + 3 * Math.floor((phase.grow * d.tube) / 3));
    }
    const ends = { recorded: 0, inferred: 0 };
    for (const ki of u.knotSteps.slice(0, phase.knots)) {
      const disp = u.knots[ki].display;
      ends[disp.part] = Math.max(ends[disp.part], disp.first + disp.count);
    }
    for (const [part, mesh] of [
      ["recorded", u.parts.known],
      ["inferred", u.parts.inferred],
    ]) {
      if (!mesh) continue;
      mesh.visible = p >= 1 || ends[part] > 0;
      mesh.geometry.setDrawRange(0, p >= 1 ? Infinity : ends[part]);
    }
  }

  // Tell the page where the drawing stands (only when it changed enough to matter).
  #report(force = false) {
    const tl = this.#tl;
    if (!tl) return;
    const drawn = Math.floor(tl.pos);
    const signature = `${drawn}/${tl.playing}`;
    if (!force && signature === this.#lastSignature) return;
    this.#lastSignature = signature;
    this.onTransport?.({ drawn, playing: tl.playing, count: tl.count, current: tl.current() });
  }

  // Playback commands: each runs a timeline action, redraws and reports.
  #command(action, { redraw = true } = {}) {
    if (!this.#tl) return;
    action(this.#tl);
    if (redraw) this.apply();
    this.#report(true);
  }

  play = () => this.#command((tl) => tl.play());
  pause = () => this.#command((tl) => tl.pause(), { redraw: false });
  seek = (count) => this.#command((tl) => tl.seek(count - 1));
  reset = () => this.#command((tl) => tl.reset());
  showAll = () => this.#command((tl) => tl.showAll());
  stepForward = () => this.#command((tl) => tl.stepForward());
  stepBack = () => this.#command((tl) => tl.stepBack());

  setSpeed(speed) {
    this.#tl?.setSpeed(speed);
  }

  // After a (re)build everything is drawn; tell the page.
  start() {
    this.apply(true);
    this.#report(true);
  }
}
