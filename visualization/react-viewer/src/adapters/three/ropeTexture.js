import * as THREE from "three";

// Plied-fibre bump texture: two strands twisting along the cord, plus fine fibre noise (as in the original viewer).
// It is a rope, not data: every cord gets it whether or not the record gives the twist.
export function ropeTexture() {
  const n = 128;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = n;
  const g = canvas.getContext("2d");
  const image = g.createImageData(n, n);
  let seed = 7;
  const noise = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const strand = Math.pow(0.5 + 0.5 * Math.cos(2 * Math.PI * ((2 * x) / n + y / n)), 0.6);
      const fibre = 0.5 + 0.5 * Math.cos(2 * Math.PI * ((14 * x) / n + (7 * y) / n));
      const v = Math.max(0, Math.min(255, 255 * (0.72 * strand + 0.18 * fibre + 0.1 * noise())));
      const i = 4 * (y * n + x);
      image.data[i] = image.data[i + 1] = image.data[i + 2] = v;
      image.data[i + 3] = 255;
    }
  g.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1, 1 / 0.4); // one ply twist every 0.4 cm
  return texture;
}
