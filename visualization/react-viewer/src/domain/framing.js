// The numbers behind the camera and the tags. Pure functions of sizes, so they can be tested and tuned without a GPU.
export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

// The whole quipu may run this much past the bottom edge of the free area (long cords hang off the screen), but never under
// the toolbar above. That is what lets a quipu be shown large.
export const OVERFLOW = 1.35;

// How much of the screen height the quipu may fill. `strict` (a selection, which must be fully readable) keeps it clear of
// both the toolbar and the transport and inside the screen.
export function heightFill({ top, bottom, height }, strict = false) {
  const h = Math.max(height, 1);
  return strict ? clamp(0.98 * (1 - (top + bottom) / h), 0.35, 0.9) : clamp(OVERFLOW * (1 - top / h), 0.45, 1.6);
}

// When the quipu is taller than the free area, its top edge sits at the toolbar's bottom edge and the overflow goes below.
// Returns how many px lower than the centre of the free area the content must be drawn (0 when it fits and stays centred).
// `contentPx` is the height the content really takes on screen (it can be less than `fill` allows when the width limits first).
export function alignDrop({ top, bottom, height }, contentPx) {
  if (contentPx <= height - top - bottom * 0.5) return 0;
  return top + contentPx / 2 - (height / 2 + centreDrop({ top, bottom }));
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
