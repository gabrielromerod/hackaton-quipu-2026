import * as THREE from "three";

const cache = new Map();

// A text tag as a sprite material: ink-on-paper (`dark`) for the cord order, paper-on-ink for the value.
// sizeAttenuation is off so the sprite keeps one size on screen at any zoom.
function tagMaterial(text, dark) {
  const key = `${text}|${dark}`;
  if (cache.has(key)) return cache.get(key);
  const fontSize = 64;
  const canvas = document.createElement("canvas");
  const g = canvas.getContext("2d");
  const font = `${dark ? 600 : 500} ${fontSize}px "IBM Plex Sans", system-ui, sans-serif`;
  g.font = font;
  const width = Math.ceil(g.measureText(text).width) + 36;
  canvas.width = width;
  canvas.height = fontSize + 28;
  g.font = font;
  g.fillStyle = dark ? "rgba(10,10,10,.9)" : "rgba(255,255,255,.92)";
  g.beginPath();
  if (g.roundRect) g.roundRect(0, 0, width, canvas.height, 8);
  else g.rect(0, 0, width, canvas.height);
  g.fill();
  if (!dark) {
    g.strokeStyle = "rgba(10,10,10,.45)";
    g.lineWidth = 3;
    g.stroke();
  }
  g.fillStyle = dark ? "#fff" : "#0a0a0a";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, width / 2, canvas.height / 2 + 2);
  const map = new THREE.CanvasTexture(canvas);
  map.encoding = THREE.sRGBEncoding;
  const material = new THREE.SpriteMaterial({
    map,
    depthTest: false,
    transparent: true,
    toneMapped: false,
    sizeAttenuation: false,
  });
  material.userData.aspect = width / canvas.height;
  cache.set(key, material);
  return material;
}

// A sprite of `px` pixels on screen; the layer that owns it resizes it with the canvas.
export function makeTag(text, dark, px) {
  const material = tagMaterial(text, dark);
  const sprite = new THREE.Sprite(material);
  sprite.renderOrder = 10;
  sprite.userData.px = px;
  sprite.userData.aspect = material.userData.aspect;
  return sprite;
}
