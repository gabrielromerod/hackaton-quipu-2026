import * as THREE from "three";

// A ball around the selected knot, drawn through cords so it is never hidden; it follows the cord when it swings.
export class KnotMarker {
  #target = null; // { node, at }

  constructor(stage, loop) {
    this.loop = loop;
    this.mesh = new THREE.Mesh(
      new THREE.SphereGeometry(1, 24, 16),
      new THREE.MeshBasicMaterial({
        color: "#ffffff",
        transparent: true,
        opacity: 0.4,
        depthTest: false,
        toneMapped: false,
      }),
    );
    this.mesh.renderOrder = 5;
    this.mesh.visible = false;
    stage.scene.add(this.mesh);
  }

  mark(node, knotIndex, expanded) {
    const display = node && knotIndex !== null ? node.userData.knots?.[knotIndex]?.display : null;
    this.#target = display ? { node, at: display.at } : null;
    this.mesh.visible = Boolean(display);
    if (display) {
      this.mesh.scale.setScalar(expanded ? 0.0055 : 0.0028);
      this.#place();
    }
    this.loop.invalidate();
  }

  #place() {
    const { node, at } = this.#target;
    node.updateMatrixWorld(true);
    this.mesh.position.fromArray(at);
    node.localToWorld(this.mesh.position);
  }

  // Called while cords swing.
  follow() {
    if (this.mesh.visible && this.#target) this.#place();
  }
}
