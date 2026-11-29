// Turning the analysis' distances into the labels the panels show. The analysis ranks; nothing is recomputed here.
export const METRICS = [
  ["combined", "Overall"],
  ["knots", "Knots"],
  ["branch", "Branches"],
  ["shape", "Shape"],
  ["color", "Color"],
];
const FALLBACKS = ["combined", "knots", "color", "shape"];

export const pct = (distance) => (distance == null ? null : Math.max(0, Math.round((1 - distance) * 100)));

// Each value as a share of its group's total (the quantity the analysis ranks groups by).
export function shares(values) {
  const total = values.reduce((a, b) => a + b, 0);
  return values.map((v) => (total ? v / total : 0));
}

// [label, class] for one neighbour under one metric; "strong" and "moderate" drive the card styling.
export function scoreOf(metric, h) {
  const p = pct(h.distance ?? 0);
  switch (metric) {
    case "combined":
      return p >= 85 ? [`★ Strong ${p}%`, "strong"] : p >= 72 ? [`Moderate ${p}%`, "moderate"] : [`Weak · ${p}%`, ""];
    case "shape":
      return [`L2 ${h.distance}`, h.distance <= 0.05 ? "strong" : h.distance <= 0.12 ? "moderate" : ""];
    case "knots":
      return [`Knots ${p}%`, p >= 80 ? "strong" : p >= 65 ? "moderate" : ""];
    case "branch":
      return [h.distance === 0 ? "★ Exact tree" : `Branch ${p}%`, p >= 80 ? "strong" : "moderate"];
    default:
      return [h.exact_color_matches === h.size ? "★ Exact 100%" : `Color ${p}%`, p >= 85 ? "strong" : ""];
  }
}

// The metric to show for a group: the one asked for, or the first with data (and a note saying so).
export function pickPack(group, metric) {
  const has = (m) => group?.metrics?.[m]?.neighbors?.length;
  if (has(metric) || metric === "branch") return { metric, pack: group?.metrics?.[metric], note: "" };
  const alt = FALLBACKS.find(has);
  if (!alt) return { metric, pack: group?.metrics?.[metric], note: "" };
  return { metric: alt, pack: group.metrics[alt], note: `Showing ${alt} matches (no complete data for ${metric}).` };
}
