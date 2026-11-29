import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { CameraRig } from "./cameraRig.js";
import { Colorist } from "./colorist.js";
import { CordPhysics } from "./cordPhysics.js";
import { DrawingSequence } from "./drawingSequence.js";
import { FrameLoop } from "./frameLoop.js";
import { GroupBoxes } from "./groupBoxes.js";
import { KnotMarker } from "./knotMarker.js";
import { collect, finishSurfaces, labelParts, thickenCords } from "./modelPrep.js";
import { PointerInput } from "./pointerInput.js";
import { ropeTexture } from "./ropeTexture.js";
import { Stage } from "./stage.js";
import { TagLayer } from "./tagLayer.js";
import { QuipuWorld } from "./world.js";

// The three.js implementation of the SceneRenderer port (application/ports.js). It only composes the parts, loads a model
// into them and forwards the page's commands; each part owns one concern and talks to the others through `world`.
export class QuipuScene {
  #loader = new GLTFLoader();
  #rope = ropeTexture();
  #expanded = true;
  #observer;
  #disposed = false;

  // `on`: { pick, pickGroup, hover, hoverMove, transport } callbacks into the page.
  constructor(canvas, on = {}) {
    this.stage = new Stage(canvas);
    this.world = new QuipuWorld();
    this.loop = new FrameLoop(this.stage.render);
    this.rig = new CameraRig(this.stage, this.world, this.loop);
    this.tags = new TagLayer(this.world, this.stage, this.rig, () => this.sequence.apply(true));
    this.sequence = new DrawingSequence(this.world, this.loop, on.transport, this.tags);
    this.physics = new CordPhysics(this.world, this.loop);
    this.colors = new Colorist(this.world, this.loop);
    this.boxes = new GroupBoxes(this.world, this.stage, this.loop, this.tags);
    this.marker = new KnotMarker(this.stage, this.loop);
    this.pointer = new PointerInput({
      stage: this.stage,
      world: this.world,
      rig: this.rig,
      physics: this.physics,
      boxes: this.boxes,
      on,
    });
    this.#registerFrameTasks();
    this.#observer = new ResizeObserver(() => this.#resize());
    this.#observer.observe(canvas);
  }

  // The order matters: drawing first, then motion, then the tags that depend on the camera, then the camera itself.
  #registerFrameTasks() {
    const { loop } = this;
    loop.add(this.sequence);
    loop.add({
      update: (dt, now) => {
        const result = this.physics.update(dt, now);
        if (result.changed) this.marker.follow();
        return result;
      },
    });
    loop.add({ update: () => this.tags.update() });
    loop.add(this.rig);
  }

  #resize() {
    if (!this.stage.fitToCanvas(this.world.nodes.length > 150 ? 1 : 2)) return;
    this.rig.applyViewOffset();
    this.tags.sizeAll();
    this.loop.invalidate();
  }

  // --- loading ---------------------------------------------------------------------------------------------------------
  // opts: { still } no opening shot, { bare } no wall (small previews), { expanded } the layout the model was built with.
  load(url, groups, opts = {}) {
    return new Promise((resolve, reject) => {
      const done = (gltf) => {
        try {
          if (this.#disposed) throw new Error("disposed");
          resolve(this.#show(gltf, groups, opts));
        } catch (error) {
          reject(error);
        }
      };
      this.#loader.load(url, done, undefined, reject);
    });
  }

  #show(gltf, groups, opts) {
    const { world, stage } = this;
    this.clear();
    collect(gltf.scene, world);
    if (!world.heavy) thickenCords(world);
    labelParts(world);
    finishSurfaces(world, this.#rope);
    this.sequence.build();
    stage.scene.add(world.model);
    this.physics.attach();
    this.#expanded = opts.expanded !== false;
    if (!world.heavy) this.tags.build(this.#expanded);
    this.boxes.build(groups);
    stage.lightFor(world.box);
    this.#resize();
    this.#openCamera(opts);
    this.colors.apply();
    this.sequence.start();
    return { nodes: world.nodes, primary: world.primary, byId: world.byId, steps: world.steps, aspect: world.aspect };
  }

  #openCamera({ still, bare }) {
    const home = this.rig.homeFrame(still);
    this.stage.setDepthCue(home.dist);
    if (bare) this.stage.goBare();
    this.rig.begin(home, still);
  }

  // Drop the current record at once, so a slow load never leaves the previous quipu on screen.
  clear() {
    const { world, stage } = this;
    if (world.model) stage.scene.remove(world.model);
    this.boxes.clear();
    this.tags.clear();
    this.physics.reset();
    this.sequence.clear();
    this.colors.reset();
    world.clear();
    stage.hideWall();
    this.rig.stopFlight();
    this.loop.invalidate();
  }

  // --- look --------------------------------------------------------------------------------------------------------------
  setMode = (mode) => this.colors.configure({ mode });
  setDim = (dim) => this.colors.configure({ dim });
  setSets = (sets, withAncestors = true) => this.colors.configure({ sets, setsWithAncestors: withAncestors });
  highlight = (node, focus) => this.colors.highlight(node, focus);
  setLabels = (on) => this.tags.setVisible(on);
  setSelectedGroup = (number) => this.boxes.select(number);
  // For models loaded without a group list: draw the boxes for these groups ([{ number, member_ids }]).
  defineGroups = (groups) => this.world.loaded && this.boxes.build(groups);
  markKnot = (node, index) => this.marker.mark(node, index, this.#expanded);
  setTheme = (dark) => {
    this.stage.setTheme(dark);
    this.loop.invalidate();
  };
  wave = () => this.physics.startWave();

  // --- drawing ---------------------------------------------------------------------------------------------------------
  play = () => this.sequence.play();
  pause = () => this.sequence.pause();
  seek = (count) => this.sequence.seek(count);
  reset = () => this.sequence.reset();
  showAll = () => this.sequence.showAll();
  stepForward = () => this.sequence.stepForward();
  stepBack = () => this.sequence.stepBack();
  setSpeed = (speed) => this.sequence.setSpeed(speed);

  // --- camera ----------------------------------------------------------------------------------------------------------
  fit = () => this.rig.fit();
  front = () => this.rig.front();
  oblique = () => this.rig.oblique();
  fitCords = (ids) => this.rig.fitCords(ids);
  focusNode = (node) => this.rig.focusNode(node);
  zoom = (factor) => this.rig.zoomAt(factor);
  pan = (dx, dy) => this.rig.pan(dx, dy);
  setInset = (right, top, bottom) => this.rig.setMargins({ right, top, bottom });

  dispose() {
    this.#disposed = true;
    this.#observer.disconnect();
    this.pointer.dispose();
    this.loop.dispose();
    this.rig.dispose();
    this.clear();
    this.stage.dispose();
  }
}
