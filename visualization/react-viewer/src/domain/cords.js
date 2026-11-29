// What the record says about a cord or a knot, in the words the interface uses. Pure text: no DOM, no 3D.
export const SRC = {
  recorded: ["measured", "m"],
  interpolated_in_group: ["interpolated in group", "i"],
  group_start: ["group start", "i"],
  ordinal_fallback: ["by order, unmeasured", "i"],
  imputed_group_median: ["imputed: group median", "i"],
  imputed_record_median: ["imputed: record median", "i"],
  imputed_global_median: ["imputed: global median", "i"],
  spread_in_cluster: ["spread within cluster", "i"],
  missing: ["missing", "i"],
  even_split: ["range not recorded, drawn evenly", "i"],
  from_value: ["from the knot value", "i"],
  unknown: ["not recorded", "w"],
};
export const PLACES = ["units", "tens", "hundreds", "thousands", "ten thousands"];
export const SIDES = { R: "recto", V: "verso", H: "overhand-knot attachment", U: "not recorded" };
const KNOT_NAMES = { S: "Single knot", L: "Long knot", E: "Figure-eight knot", EE: "Double figure-eight knot" };

// A missing value is never shown as zero: "–" means no knots, "?" any other reason (the record says which).
export function valueText(cord, long = false) {
  if (cord.value !== null && cord.value !== undefined) return String(cord.value);
  if (cord.value_status === "no_knots") return long ? "no knots (not zero)" : "–";
  return long ? `unknown, not zero (${cord.value_status})` : "?";
}

export function kindOf(cord, byId) {
  if (cord.cord_id === undefined) return "Primary cord";
  if (cord.parent_cord_id && !byId.has(cord.parent_cord_id))
    return `Level-${cord.level} cord (parent not in this record)`;
  if (cord.direction === "up" && (cord.level === 1 || cord.level === -1)) return "Top cord";
  if (cord.level === 1) return "Pendant";
  return cord.direction === "up" ? "Top-cord subsidiary" : `Level-${cord.level} subsidiary`;
}

export function knotTitle(knot) {
  const label = knot.type_label ? `${knot.type_label[0].toUpperCase()}${knot.type_label.slice(1)} knot` : "Knot";
  return `${KNOT_NAMES[knot.type] || label}${knot.type ? ` (${knot.type})` : ""}`;
}

export function knotShort(knot) {
  const turns = knot.drawn_turns ? `×${knot.drawn_turns}` : "";
  const place = knot.position_cm === null ? "no position" : `${knot.position_cm} cm`;
  return `${knot.type || "?"}${turns}${knot.direction ? ` ${knot.direction}` : ""} · ${place}`;
}
