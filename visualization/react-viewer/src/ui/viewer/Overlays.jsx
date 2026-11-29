import { valueText } from "../../domain/cords.js";

// Hover label that follows the pointer over a cord.
export function HoverTip({ hover }) {
  if (!hover) return null;
  const cord = hover.node.userData;
  return (
    <div className="tip" style={{ left: hover.x + 14, top: hover.y + 14 }}>
      <b>Cord {cord.label}</b>
      <span>{valueText(cord, true)}</span>
    </div>
  );
}

const LEGENDS = {
  recorded: "recorded Ascher colors and ranges",
  vivid: "recorded Ascher colors (contrast/saturation boosted for visibility)",
  inferred: "imputed length, inferred knot position or interpolated attachment highlighted",
};

// One line under the transport: how to use the stage until something is selected, then what the colours mean.
export function Legend({ mode, selected, hasSets }) {
  if (!selected) {
    return (
      <p className="hud-legend">
        <b>Click</b> a cord or a group · <b>drag</b> to move · <b>scroll</b> to zoom · <b>right-drag</b> to rotate ·{" "}
        <b>Space</b> plays
      </p>
    );
  }
  const sets = hasSets
    ? "cords colored by the sets written in the Sets tab"
    : "write sets in the Sets tab, then press Color sets";
  return <p className="hud-legend">{mode === "sets" ? sets : LEGENDS[mode]}</p>;
}

// Centred over the stage while there is nothing to look at: loading, or why there is nothing.
export function StageStatus({ message }) {
  if (!message) return null;
  return (
    <div className="status" role="status">
      {message}
    </div>
  );
}
