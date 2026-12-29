// Pure domain logic for Juan Aquino Espinoza's Level 1 explainable Huánuco ranking
// (mirrors analysis/quipu/scoring.py so users can inspect all 15 variables and adjust weights live).

export const VARIABLE_ORDER = [
  "s_align",
  "s_blocks12",
  "s_profile",
  "s_pairs",
  "s_halves",
  "s_round",
  "s_blocks5",
  "s_blocks7",
  "s_align_rel",
  "s_total",
  "s_card",
  "s_scale",
  "s_color_bound",
  "s_seriation",
  "s_cycle",
];

export const VARIABLE_LABELS = {
  s_align: "Cord alignment (±25%)",
  s_align_rel: "Rescaled alignment (exploratory)",
  s_blocks12: "12 Huánuco blocks (B01–B12)",
  s_blocks5: "5 macro blocks (rolled up)",
  s_blocks7: "7 model groups (illustrative)",
  s_profile: "Value profile (10-bin log10)",
  s_pairs: "Matched equal pairs",
  s_halves: "Two-half balance & 500/500 close",
  s_round: "Round values (10 / 20 / 40 / 100)",
  s_total: "Total near k × 1,000",
  s_card: "Cord count near 26",
  s_scale: "Value scale & spread",
  s_color_bound: "Color shifts at block cuts",
  s_seriation: "Seriated color groups",
  s_cycle: "Repeating color cycle",
};

export const VARIABLE_SHORT_LABELS = {
  s_align: "Cord alignment",
  s_align_rel: "Rescaled align",
  s_blocks12: "12 blocks",
  s_blocks5: "5 macro blocks",
  s_blocks7: "7 groups",
  s_profile: "Value profile",
  s_pairs: "Equal pairs",
  s_halves: "Two-half balance",
  s_round: "Roundness",
  s_total: "Total ≈ k·1000",
  s_card: "Cord count",
  s_scale: "Scale & spread",
  s_color_bound: "Color at cuts",
  s_seriation: "Color seriation",
  s_cycle: "Color cycle",
};

export const VARIABLE_FAMILIES = [
  {
    id: "sequence",
    label: "Value sequence",
    subtitle: "Order, pairs & halves",
    keys: ["s_align", "s_align_rel", "s_profile", "s_pairs", "s_halves"],
  },
  {
    id: "blocks",
    label: "Service blocks",
    subtitle: "12, 7 & 5 block fits",
    keys: ["s_blocks12", "s_blocks7", "s_blocks5"],
  },
  {
    id: "roundness",
    label: "Roundness",
    subtitle: "Multiples of 10/20/40/100",
    keys: ["s_round"],
  },
  {
    id: "scale",
    label: "Size & scale",
    subtitle: "Total, cord count & range",
    keys: ["s_total", "s_card", "s_scale"],
  },
  {
    id: "color",
    label: "Relative color",
    subtitle: "Cuts, seriation & cycles",
    keys: ["s_color_bound", "s_seriation", "s_cycle"],
  },
];

export const BLOCK_NAMES = {
  B01: "Masons & Cuzco farmers",
  B02: "Retainers & royal guard",
  B03: "Chachapoyas & Quito garrisons",
  B04: "Cat. 1 Extractors",
  B05: "Cat. 2 Weavers",
  B06: "Cat. 3 Herders",
  B07: "Cat. 4 Producers",
  B08: "Cat. 5 Hunters",
  B09: "Cat. 6 Artisans",
  B10: "Local services (tambo, porters, women)",
  B11: "War & litter bearers",
  B12: "Local sowing",
};

// Sensitivity presets matching ALT_WEIGHTS in analysis/quipu/scoring.py.
export const WEIGHT_PRESETS = [
  { id: "default", label: "Default" },
  { id: "order_only", label: "Order only" },
  { id: "blocks_only", label: "Blocks only" },
  { id: "no_color", label: "No color" },
  { id: "equal", label: "Equal weights" },
  { id: "core_only", label: "Core only" },
];

export function presetWeights(presetId, variables = {}, defaultWeights = {}) {
  const keys = Object.keys(defaultWeights).length ? Object.keys(defaultWeights) : VARIABLE_ORDER;
  const out = {};
  for (const key of keys) {
    const meta = variables[key] || {};
    const defW = defaultWeights[key] ?? 0;
    switch (presetId) {
      case "order_only":
        out[key] = meta.orden && meta.fuerza !== "Cr" ? defW : 0;
        break;
      case "blocks_only":
        out[key] = key.startsWith("s_blocks") ? 1 : 0;
        break;
      case "no_color":
        out[key] = meta.fuerza === "Cr" ? 0 : defW;
        break;
      case "equal":
        out[key] = 1;
        break;
      case "core_only":
        out[key] = String(meta.fuerza || "").startsWith("A") ? 1 : 0;
        break;
      default:
        out[key] = defW;
        break;
    }
  }
  return out;
}

function medianOf(values) {
  const finite = values.filter((v) => typeof v === "number" && Number.isFinite(v)).sort((a, b) => a - b);
  if (!finite.length) return 0;
  const mid = Math.floor(finite.length / 2);
  return finite.length % 2 === 1 ? finite[mid] : (finite[mid - 1] + finite[mid]) / 2;
}

function weightsEqual(a, b, cols) {
  if (!b) return false;
  return cols.every((k) => Math.abs((Number(a[k]) || 0) - (Number(b[k]) || 0)) < 1e-12);
}

/**
 * Mirrors analysis/quipu/scoring.combine + scoring.rank in pure JS.
 * Missing variables (null/undefined) contribute 0 (never imputed as a positive score).
 * Only records with gates.C1_evaluable receive a rank; non-evaluable records stay unranked at the bottom.
 * When `defaultWeights` is passed and matches `weights`, preserves the exact unrounded Python ranking (0 tie-break drift).
 */
export function recomputeRanking(records = [], weights = {}, defaultWeights = null) {
  const cols = VARIABLE_ORDER.filter((k) => Object.prototype.hasOwnProperty.call(weights, k));
  if (weightsEqual(weights, defaultWeights, cols)) {
    return records.map((rec) => ({
      ...rec,
      defaultRank: rec.rank,
      defaultScore: rec.S_f,
    }));
  }
  const wSum = cols.reduce((acc, k) => acc + Math.max(0, Number(weights[k]) || 0), 0);
  const denom = wSum > 0 ? wSum : 1;

  // Corpus medians over evaluable records (matching scoring.combine).
  const evaluable = records.filter((r) => r.gates?.C1_evaluable);
  const medPool = evaluable.length ? evaluable : records;
  const medians = Object.fromEntries(cols.map((k) => [k, medianOf(medPool.map((r) => r.s?.[k]))]));

  const scored = records.map((rec) => {
    const contrib = {};
    let sf = 0;
    const deltas = [];
    for (const k of cols) {
      const w = Math.max(0, Number(weights[k]) || 0);
      const raw = rec.s?.[k];
      const val = typeof raw === "number" && Number.isFinite(raw) ? raw : 0;
      const c = wSum > 0 ? (w * val) / denom : 0;
      contrib[k] = c;
      sf += c;
      if (w > 0) deltas.push([k, (val - medians[k]) * w]);
    }
    deltas.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
    const suman = deltas
      .filter(([, d]) => d > 1e-9)
      .slice(0, 5)
      .map(([k]) => k);
    const restan = deltas
      .filter(([, d]) => d < -1e-9)
      .slice(0, 5)
      .map(([k]) => k);

    return {
      ...rec,
      defaultRank: rec.rank,
      defaultScore: rec.S_f,
      S_f: sf,
      contrib,
      suman,
      restan,
    };
  });

  const ranked = scored
    .filter((r) => r.gates?.C1_evaluable)
    .sort(
      (a, b) =>
        b.S_f - a.S_f || (a.defaultRank ?? 9999) - (b.defaultRank ?? 9999) || a.record_key.localeCompare(b.record_key),
    );
  ranked.forEach((r, idx) => {
    r.rank = idx + 1;
  });

  const unranked = scored
    .filter((r) => !r.gates?.C1_evaluable)
    .sort((a, b) => b.S_f - a.S_f || a.record_key.localeCompare(b.record_key));
  unranked.forEach((r) => {
    r.rank = null;
  });

  return [...ranked, ...unranked];
}

export function filterRanking(
  rows = [],
  { query = "", onlyEvaluable = true, onlyStrong = false, onlyAccounting = false, onlyWithEvidence = false } = {},
) {
  const q = query.trim().toLowerCase();
  return rows.filter((r) => {
    if (onlyEvaluable && !r.gates?.C1_evaluable) return false;
    if (onlyStrong && !r.gates?.C1_fuerte) return false;
    if (onlyAccounting && !r.gates?.C3_contable) return false;
    if (onlyWithEvidence && !r.evidence) return false;
    if (!q) return true;
    const hay = [r.quipu_id, r.record_key, r.okr_id, r.alias, r.provenance, r.rank != null ? `#${r.rank}` : ""]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return hay.includes(q);
  });
}

export function variableList(variables = {}) {
  return VARIABLE_ORDER.filter((k) => !Object.keys(variables).length || variables[k]).map((key) => ({
    key,
    label: VARIABLE_LABELS[key] || key,
    ...(variables[key] || {}),
  }));
}

// Compute the weighted mean score of a single record inside one analytical family (0–1, or null if all missing).
export function familyScore(record, familyKeys, weights = {}) {
  let num = 0;
  let den = 0;
  for (const k of familyKeys) {
    const w = Math.max(0, Number(weights[k] ?? 1));
    const v = record?.s?.[k];
    if (w > 0 && typeof v === "number" && Number.isFinite(v)) {
      num += w * v;
      den += w;
    }
  }
  return den > 0 ? num / den : null;
}

// Compute corpus medians (across C1-evaluable records) for S_f and every variable, so every bar shows its baseline.
export function computeCorpusMedians(records = []) {
  const pool = records.filter((r) => r.gates?.C1_evaluable);
  const src = pool.length ? pool : records;
  const byVar = Object.fromEntries(VARIABLE_ORDER.map((k) => [k, medianOf(src.map((r) => r.s?.[k]))]));
  return {
    S_f: medianOf(src.map((r) => r.S_f)),
    byVar,
  };
}

// For each of the 5 families, find the top evaluable quipus and where the currently selected quipu ranks.
export function computeCategoryLeaders(records = [], weights = {}, selectedKey = null, topN = 3) {
  const evaluable = records.filter((r) => r.gates?.C1_evaluable);
  return VARIABLE_FAMILIES.map((family) => {
    const scored = evaluable
      .map((rec) => ({ rec, score: familyScore(rec, family.keys, weights) }))
      .filter((x) => x.score != null)
      .sort((a, b) => b.score - a.score || (a.rec.rank ?? 9999) - (b.rec.rank ?? 9999));

    const selectedIdx = selectedKey ? scored.findIndex((x) => x.rec.record_key === selectedKey) : -1;
    return {
      ...family,
      leaders: scored.slice(0, topN),
      total: scored.length,
      selectedRank: selectedIdx >= 0 ? selectedIdx + 1 : null,
      selectedScore: selectedIdx >= 0 ? scored[selectedIdx].score : null,
    };
  });
}

// Build a weight vector that isolates a single family (for "Sort catalog by this category").
export function familyPresetWeights(familyId, defaultWeights = {}) {
  const fam = VARIABLE_FAMILIES.find((f) => f.id === familyId);
  const keys = Object.keys(defaultWeights).length ? Object.keys(defaultWeights) : VARIABLE_ORDER;
  const famSet = new Set(fam?.keys || []);
  return Object.fromEntries(keys.map((k) => [k, famSet.has(k) ? Math.max(0.25, defaultWeights[k] ?? 1) : 0]));
}
