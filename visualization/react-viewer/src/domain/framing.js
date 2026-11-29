// The numbers behind the camera and the tags. Pure functions of sizes, so they can be tested and tuned without a GPU.
export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

// How much of the screen height the quipu may fill. The toolbar above must stay clear; the transport below is translucent,
// so only half of it is subtracted, unless the framing is `strict` (a selection must be fully readable: both count in full).
export function heightFill({ top, bottom, height }, strict = false) {
  const h = Math.max(height, 1);
  return strict ? clamp(0.98 * (1 - (top + bottom) / h), 0.35, 0.9) : clamp(1 - (top + bottom * 0.5) / h, 0.45, 0.96);
}

// Horizontally the quipu may use the full width, minus the data drawer when it is open.
export const widthFill = ({ right, width }) => clamp(1 - right / Math.max(width, 1), 0.35, 0.97);

// Vertical offset (px) that centres the model below the toolbar and above the transport.
export const centreDrop = ({ top, bottom }) => (top - bottom * 0.5) / 2;

// A selection that is one thin cord would fill the screen with nothing around it: keep at least this share of the quipu.
export const CONTEXT_SHARE = 0.33;
export const contextExtent = (selectionSize, fullSize) => Math.max(selectionSize, fullSize * CONTEXT_SHARE);

export const easeInOutCubic = (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);

// A tag keeps the same height on screen at any zoom. With sizeAttenuation off a sprite's scale is an angle.
export const tagScale = (px, canvasHeight, fovDegrees) =>
  (px / Math.max(canvasHeight, 1)) * 2 * Math.tan((fovDegrees * Math.PI) / 360);

// On a crowded view only every Nth cord is tagged, N = how many cords fit under one tag (zooming in labels more of them).
export const TAG_PX = 20;
export const TAG_ASPECT = 2.1; // a typical tag is about this much wider than tall
export const labelStep = (pitchPx) => Math.max(1, Math.ceil((TAG_PX * TAG_ASPECT) / Math.max(pitchPx, 1)));

// Seconds of a full drawing at 1x, whatever the size of the quipu.
export const DRAWING_SECONDS = 8;
