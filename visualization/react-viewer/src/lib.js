// Vocabulary and text helpers copied from quipu_renderer/web/viewer.js so the labels read identically.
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
export const KNOT_NAMES = { S: "Single knot", L: "Long knot", E: "Figure-eight knot", EE: "Double figure-eight knot" };
export const SIDES = { R: "recto", V: "verso", H: "overhand-knot attachment", U: "not recorded" };

// A missing value is never shown as zero: "–" means no knots, "?" any other reason (the record says which).
export const valueText = (u, long) =>
  u.value !== null && u.value !== undefined
    ? String(u.value)
    : u.value_status === "no_knots"
      ? long
        ? "no knots (not zero)"
        : "–"
      : long
        ? `unknown, not zero (${u.value_status})`
        : "?";

export const kindOf = (u, byId) => {
  if (u.cord_id === undefined) return "Primary cord";
  if (u.parent_cord_id && !byId.has(u.parent_cord_id)) return `Level-${u.level} cord (parent not in this record)`;
  if (u.direction === "up" && (u.level === 1 || u.level === -1)) return "Top cord";
  if (u.level === 1) return "Pendant";
  return u.direction === "up" ? "Top-cord subsidiary" : `Level-${u.level} subsidiary`;
};

export const knotTitle = (k) =>
  `${KNOT_NAMES[k.type] || (k.type_label ? k.type_label[0].toUpperCase() + k.type_label.slice(1) + " knot" : "Knot")}${k.type ? ` (${k.type})` : ""}`;
export const knotShort = (k) =>
  `${k.type || "?"}${k.drawn_turns ? "×" + k.drawn_turns : ""}${k.direction ? " " + k.direction : ""} · ${
    k.position_cm === null ? "no position" : k.position_cm + " cm"
  }`;

// "QU0399_KH0001_3d.html#group-1015901" -> { key: "QU0399_KH0001", group: "1015901" }
export function parseHref(href) {
  const match = /^(QU\d+_[A-Z]+\d+)(?:_3d\.html)?(?:#group-(\d+))?/.exec(href || "");
  return match ? { key: match[1], group: match[2] ?? null } : null;
}

export const pageKey = (page) => page.replace(/_3d\.html$/, "");

// Categorical colours for groups and sets: distinct hues of similar weight. They are data colours, not interface colours.
export const CAT = ["#2a6fdb", "#e8590c", "#2f9e44", "#c2255c", "#7048e8", "#0c8599", "#d9a400", "#8f5b2e"];

// Similarity sets, one per line: "Name: 1-6, 9" or "Pair: 2.1, 9.1". Tokens are cord labels (2.1 is subsidiary 1 of cord 2),
// level-one ranges, or a full cord id. `cords` is [{ cord_id, label }]. Returns the sets and every token that matched no cord.
export function parseSets(text, cords) {
  const sets = [];
  const unknown = [];
  const ids = new Set(cords.map((c) => c.cord_id));
  const byLabel = new Map(); // a label can repeat: cords whose parent is not in the record restart at 1
  for (const c of cords) byLabel.set(c.label, [...(byLabel.get(c.label) || []), c.cord_id]);
  for (let line of text.split("\n")) {
    line = line.trim();
    if (!line) continue;
    let name = `Set ${sets.length + 1}`;
    let spec = line;
    const colon = line.indexOf(":");
    if (colon > 0 && !/^\w+:cord:/.test(line)) {
      name = line.slice(0, colon).trim();
      spec = line.slice(colon + 1);
    }
    const found = new Set();
    const take = (token) => {
      if (byLabel.has(token)) byLabel.get(token).forEach((id) => found.add(id));
      else if (ids.has(token)) found.add(token);
      else unknown.push(token);
    };
    for (const token of spec.split(/[,;\s]+/).filter(Boolean)) {
      const range = token.match(/^(\d+)-(\d+)$/);
      if (!range || Math.abs(range[2] - range[1]) > 5000) {
        take(token); // a range longer than any quipu is a typo
        continue;
      }
      for (let n = Math.min(+range[1], +range[2]); n <= Math.max(+range[1], +range[2]); n++) take(String(n));
    }
    sets.push({ name, ids: found, color: CAT[sets.length % CAT.length] });
  }
  return { sets, unknown };
}

// Each value as a share of its group's total (the quantity the analysis ranks groups by).
export function shares(values) {
  const total = values.reduce((a, b) => a + b, 0);
  return values.map((v) => (total ? v / total : 0));
}
