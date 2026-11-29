import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

const WALL = { light: "#dcdcd9", dark: "#050505" };

// The renderer, the camera and the light: everything that exists whatever quipu is loaded.
export class Stage {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.outputEncoding = THREE.sRGBEncoding;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.0005, 50);
    this.#addLights();
    this.wall = this.#addWall();
  }

  #addLights() {
    // Image-based light gives the fibres a soft sheen; the key light casts the shadows onto the wall behind the quipu.
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = this.pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8a8a, 0.18));
    this.key = new THREE.SpotLight(0xffffff, 2.6, 0, 0.62, 0.9, 0); // a pool of light: bright centre, dark edges
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(1024, 1024);
    this.key.shadow.bias = -0.0004;
    this.key.shadow.normalBias = 0.002;
    this.key.shadow.radius = 4;
    const rim = new THREE.DirectionalLight(0xffffff, 0.8); // back light: a bright edge on one side of every cord
    rim.position.set(2.5, 1.2, -2);
    this.scene.add(this.key, this.key.target, rim);
  }

  #addWall() {
    const material = new THREE.MeshStandardMaterial({
      color: WALL.light,
      roughness: 1,
      metalness: 0,
      envMapIntensity: 0.25,
    });
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
    wall.receiveShadow = true;
    wall.visible = false;
    this.scene.add(wall);
    return wall;
  }

  // Aim the light at the model and put the wall a little behind the cords, so the shadows fall on it.
  lightFor(box) {
    const center = box.getCenter(new THREE.Vector3());
    const diag = Math.max(box.getSize(new THREE.Vector3()).length(), 0.1);
    this.key.position.set(center.x - diag * 0.35, center.y + diag * 0.45, center.z + diag * 1.4);
    this.key.target.position.copy(center);
    this.key.shadow.camera.near = diag * 0.3;
    this.key.shadow.camera.far = diag * 6;
    this.key.angle = Math.min(1.1, Math.atan2(diag * 0.95, diag * 1.5));
    this.wall.scale.set(diag * 40, diag * 40, 1);
    this.wall.position.set(center.x, center.y, box.min.z - diag * 0.035);
    this.wall.visible = true;
  }

  // Fog is a depth cue only, placed relative to the camera so it never hides the model.
  setDepthCue(distance) {
    this.scene.fog = new THREE.Fog(this.wall.material.color, distance * 2.6, distance * 9);
  }

  // Small previews draw no wall: the page background shows, so no edge of the wall can ever be seen.
  goBare() {
    this.wall.visible = false;
    this.scene.fog = null;
  }

  hideWall() {
    this.wall.visible = false;
  }

  setTheme(dark) {
    this.wall.material.color.set(dark ? WALL.dark : WALL.light);
    this.scene.fog?.color.copy(this.wall.material.color);
    this.renderer.toneMappingExposure = dark ? 1 : 1.1;
  }

  // Match the drawing buffer to the canvas; returns false while the canvas has no size yet.
  fitToCanvas(pixelRatioCap) {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (!w || !h) return false;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, pixelRatioCap));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    return true;
  }

  render = () => this.renderer.render(this.scene, this.camera);

  dispose() {
    this.pmrem.dispose();
    this.renderer.dispose();
  }
}
