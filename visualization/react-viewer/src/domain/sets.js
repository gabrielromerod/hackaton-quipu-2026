import { CAT } from "./palette.js";

// Similarity sets, one per line: "Name: 1-6, 9" or "Pair: 2.1, 9.1". Tokens are cord labels (2.1 is subsidiary 1 of cord 2),
// level-one ranges, or a full cord id. `cords` is [{ cord_id, label }]. Returns the sets and every token that matched no cord.
const MAX_RANGE = 5000; // a range longer than any quipu is a typo

function splitName(line, fallback) {
  const colon = line.indexOf(":");
  if (colon > 0 && !/^\w+:cord:/.test(line)) return { name: line.slice(0, colon).trim(), spec: line.slice(colon + 1) };
  return { name: fallback, spec: line };
}

function tokensOf(spec) {
  return spec
    .split(/[,;\s]+/)
    .filter(Boolean)
    .flatMap((token) => {
      const range = token.match(/^(\d+)-(\d+)$/);
      if (!range || Math.abs(range[2] - range[1]) > MAX_RANGE) return [token];
      const from = Math.min(+range[1], +range[2]);
      const to = Math.max(+range[1], +range[2]);
      return Array.from({ length: to - from + 1 }, (_, i) => String(from + i));
    });
}

export function parseSets(text, cords) {
  const ids = new Set(cords.map((c) => c.cord_id));
  const byLabel = new Map(); // a label can repeat: cords whose parent is not in the record restart at 1
  for (const c of cords) byLabel.set(c.label, [...(byLabel.get(c.label) || []), c.cord_id]);
  const sets = [];
  const unknown = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const { name, spec } = splitName(line, `Set ${sets.length + 1}`);
    const found = new Set();
    for (const token of tokensOf(spec)) {
      if (byLabel.has(token)) byLabel.get(token).forEach((id) => found.add(id));
      else if (ids.has(token)) found.add(token);
      else unknown.push(token);
    }
    sets.push({ name, ids: found, color: CAT[sets.length % CAT.length] });
  }
  return { sets, unknown };
}
