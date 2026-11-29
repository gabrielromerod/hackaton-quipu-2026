import { childrenOf, stepFrom } from "./selection.js";

export const KEYS = [
  ["Space", "play or pause the drawing"],
  ["← →", "previous or next cord"],
  ["↑ ↓", "parent, or first subsidiary"],
  ["[ ]", "previous or next knot"],
  ["Home / End", "first cord / show all"],
  ["L", "cord labels"],
  ["D", "data panel"],
  ["Esc", "clear the selection"],
];

const select = (node, knot = null) => (node ? { type: "select", node, knot } : null);

// A key press becomes a command (data), so the rule is testable without a browser. `state` is
// { steps, selected, knot, primary, byId }; the caller carries the command out.
export function commandFor(key, { steps, selected, knot, primary, byId }) {
  const knots = selected?.userData.knots?.length ?? 0;
  const parent = selected && selected !== primary ? (byId.get(selected.userData.parent_cord_id) ?? primary) : null;
  switch (key) {
    case " ":
      return { type: "toggle-play" };
    case "ArrowRight":
      return select(stepFrom(steps, selected, 1));
    case "ArrowLeft":
      return select(stepFrom(steps, selected, -1));
    case "ArrowUp":
      return select(parent);
    case "ArrowDown":
      return selected ? select(childrenOf(selected, steps)[0]) : null;
    case "]":
      return knots ? select(selected, Math.min(knots - 1, (knot ?? -1) + 1)) : null;
    case "[":
      return knots ? select(selected, Math.max(0, (knot ?? 1) - 1)) : null;
    case "Home":
      return select(steps[1]?.node);
    case "End":
      return { type: "show-all" };
    case "Escape":
      return { type: "clear" };
    case "d":
      return { type: "toggle-drawer" };
    case "l":
      return { type: "toggle-labels" };
    default:
      return null;
  }
}
