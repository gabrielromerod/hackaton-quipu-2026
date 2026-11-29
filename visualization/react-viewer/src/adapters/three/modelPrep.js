// Turning a loaded glTF into a quipu world: find the cords, give each cord its own materials, thicken and texture the
// ones that are small enough to deserve it. Each step is one function; the scene calls them in order.
const THICKEN = { cord: 0.0014, primary: 0.0016 }; // metres added to the radius

// Index the cord nodes, the primary cord and every mesh; clone materials so each cord can be recoloured.
export function collect(model, world) {
  model.updateMatrixWorld(true);
  model.traverse((o) => {
    if (o.userData?.cord_id) world.nodes.push(o);
    else if (o.name === "primary_cord" && o.userData?.length_cm !== undefined) world.primary = o;
    if (!o.isMesh) return;
    o.material = o.material.clone();
    o.material.userData.base = { opacity: o.material.opacity, transparent: o.material.transparent };
    o.material.envMapIntensity = 0.6;
    world.meshes.push(o);
  });
  world.model = model;
  world.byId = new Map(world.nodes.map((c) => [c.userData.cord_id, c]));
  world.box.setFromObject(model);
}

// Which mesh of a cord is the tube, the recorded knots, the inferred knots (the drawing grows them separately).
export function labelParts(world) {
  for (const node of [world.primary, ...world.nodes].filter(Boolean)) {
    const parts = {};
    node.traverse((o) => {
      if (!o.isMesh) return;
      const name = o.material.name || "";
      if (name === "knot_recorded_position") parts.known = o;
      else if (name === "knot_inferred_position") parts.inferred = o;
      else parts.cord = o;
    });
    node.userData.parts = parts;
  }
}

// Real cords are fat relative to the gap between them. The model draws constant thin tubes (the corpus records thickness
// for few cords), so every vertex is pushed out along its normal: the cord keeps its axis and gains volume.
function thicken(node, delta) {
  node.traverse((o) => {
    const geometry = o.geometry;
    if (!o.isMesh || geometry.userData.thick || !geometry.attributes.normal) return;
    const { position, normal } = geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      position.setXYZ(
        i,
        position.getX(i) + normal.getX(i) * delta,
        position.getY(i) + normal.getY(i) * delta,
        position.getZ(i) + normal.getZ(i) * delta,
      );
    }
    position.needsUpdate = true;
    geometry.computeBoundingSphere();
    geometry.computeBoundingBox();
    geometry.userData.thick = true;
  });
}

export function thickenCords(world) {
  world.nodes.forEach((n) => thicken(n, THICKEN.cord));
  if (world.primary) thicken(world.primary, THICKEN.primary);
}

// Rope relief and shadows; skipped on very large quipus (world.heavy).
export function finishSurfaces(world, rope) {
  for (const mesh of world.meshes) {
    mesh.castShadow = !world.heavy;
    if (world.heavy) continue;
    const knot = /^knot_/.test(mesh.material.name || "");
    mesh.material.bumpMap = rope;
    mesh.material.bumpScale = knot ? 0.8 : 3.4;
    mesh.material.roughness = 0.88;
  }
}
