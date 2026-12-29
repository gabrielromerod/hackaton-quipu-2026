// Pure logic mapping each of the 15 Level 1 Huánuco variables to the exact level-1 pendant cords in a 3D quipu model
// so selecting any criterion lights up the corresponding evidence on BOTH Huánuco and the candidate quipu.

// Huánuco QU1001 1-based pendant ranges for B01–B12 (26 level-1 pendants).
export const HUANUCO_BLOCK_CORDS = {
  B01: [1, 2],
  B02: [3, 4],
  B03: [5, 6],
  B04: [7, 10],
  B05: [11, 12],
  B06: [13, 14],
  B07: [15, 16],
  B08: [17, 18],
  B09: [19, 21],
  B10: [22, 24],
  B11: [25, 25],
  B12: [26, 26],
};

export const VISUAL_CRITERIA = [
  {
    id: "s_align",
    label: "Cord alignment (±25%)",
    short: "Order match",
    description: "Highlights cords whose values align in sequence within ±25% of Huánuco's 26 pendants.",
  },
  {
    id: "s_blocks12",
    label: "12 service blocks",
    short: "B01–B12 blocks",
    description: "Highlights the candidate's segmentation into Huánuco's 12 service blocks (pick any block below).",
  },
  {
    id: "s_profile",
    label: "Value profile (10-bin)",
    short: "Log10 U-shape",
    description: "Highlights all recorded numeric pendants that form the 10-bin log10 value profile.",
  },
  {
    id: "s_pairs",
    label: "Equal pairs",
    short: "Adjacent equals",
    description:
      "Highlights adjacent cords that share the exact same recorded value (like Huánuco's 200/200 or 500/500).",
  },
  {
    id: "s_halves",
    label: "Two-half & closing pair",
    short: "500/500 close",
    description: "Highlights the closing cords that anchor Huánuco's two-half balance and 500/500 close.",
  },
  {
    id: "s_round",
    label: "Round values",
    short: "×10 / ×20 / ×100",
    description:
      "Highlights pendants with round multiples of 10, 20, 40, or 100 — a signature of Huánuco's quota account.",
  },
  {
    id: "s_blocks5",
    label: "5 macro blocks",
    short: "Rolled-up blocks",
    description: "Colors both quipus by structural groups to inspect the 5 macro-level Huánuco blocks.",
  },
  {
    id: "s_blocks7",
    label: "7 model groups",
    short: "G1–G7 groups",
    description: "Colors both quipus by structural groups to compare against Huánuco's 7 illustrative groups.",
  },
  {
    id: "s_align_rel",
    label: "Rescaled alignment",
    short: "Scale-free order",
    description: "Highlights the aligned sequence stretch evaluated after rescaling values to compare relative shape.",
  },
  {
    id: "s_total",
    label: "Total near k × 1,000",
    short: "Decimal total",
    description: "Shows all recorded pendants contributing to the quipu's decimal total (Huánuco sums 4,028).",
  },
  {
    id: "s_card",
    label: "Cord count near 26",
    short: "Cardinality",
    description: "Shows the full pendant span of both quipus to compare cord count against Huánuco's 26 pendants.",
  },
  {
    id: "s_scale",
    label: "Value scale & spread",
    short: "Median & range",
    description: "Shows all recorded numeric pendants to compare magnitude and dynamic range against Huánuco.",
  },
  {
    id: "s_color_bound",
    label: "Color at block cuts",
    short: "Color borders",
    description:
      "Switches both 3D models to vivid colors and highlights cords where color changes between adjacent pendants.",
  },
  {
    id: "s_seriation",
    label: "Seriated color groups",
    short: "Color runs",
    description: "Switches both 3D models to vivid colors to inspect grouped color runs along the primary cord.",
  },
  {
    id: "s_cycle",
    label: "Repeating color cycle",
    short: "Color rhythm",
    description: "Switches both 3D models to vivid colors to inspect repeating color cycles across pendants.",
  },
];

// Return level-1 downward pendants in recorded order (matching the 1-based indexing used by analysis/quipu).
export function levelOnePendants(nodes = []) {
  return nodes
    .filter((n) => {
      const c = n.userData || n;
      return c.level === 1 && c.direction !== "up";
    })
    .sort((a, b) => {
      const ca = a.userData || a;
      const cb = b.userData || b;
      return (ca.order ?? 1e9) - (cb.order ?? 1e9);
    });
}

function idsForPositions(pendants, positions) {
  const out = [];
  for (const pos of positions) {
    const node = pendants[pos - 1];
    const id = node?.userData?.cord_id ?? node?.cord_id;
    if (id) out.push(id);
  }
  return out;
}

function idsForRange(pendants, start, end) {
  if (!start || !end) return [];
  const lo = Math.max(1, Math.min(start, end));
  const hi = Math.min(pendants.length, Math.max(start, end));
  const pos = [];
  for (let i = lo; i <= hi; i++) pos.push(i);
  return idsForPositions(pendants, pos);
}

function primaryColorOf(node) {
  const c = node.userData || node;
  if (Array.isArray(c.color_bands) && c.color_bands.length) {
    return c.color_bands.map((b) => b.hex || b.code || "").join("|");
  }
  return c.color_code || c.color || "";
}

/**
 * Given a model's 3D nodes, an active criterion id, and candidate evidence, returns:
 *   { highlightIds, boxIds, boxLabel, colorMode, fitFocus }
 * All arrays contain exact `cord_id` strings. Empty highlightIds means show all cords undimmed.
 */
export function resolveCriterionHighlight(
  nodes,
  criterion,
  { side = "candidate", evidence = null, activeBlock = null, activePair = null } = {},
) {
  const pendants = levelOnePendants(nodes);
  const empty = { highlightIds: [], boxIds: [], boxLabel: null, colorMode: "recorded", fitFocus: false };
  if (!pendants.length) return empty;

  if (criterion === "s_align" || criterion === "s_align_rel") {
    if (activePair) {
      const pos = side === "model" ? activePair.model_cord : activePair.cand_pos;
      const ids = idsForPositions(pendants, [pos]);
      return { highlightIds: ids, boxIds: ids, boxLabel: `#${pos}`, colorMode: "recorded", fitFocus: ids.length > 0 };
    }
    const align = evidence?.s_align;
    if (!align?.pairs?.length) return empty;
    const matched = align.pairs.filter((p) => (p.match ?? 0) > 0);
    const usePairs = matched.length ? matched : align.pairs;
    const positions = usePairs.map((p) => (side === "model" ? p.model_cord : p.cand_pos));
    const span = side === "model" ? align.model_span : align.cand_span;
    const highlightIds = idsForPositions(pendants, positions);
    const boxIds = span ? idsForRange(pendants, span[0], span[1]) : highlightIds;
    const boxLabel = span ? `${span[0]}–${span[1]}` : "Match";
    return { highlightIds, boxIds, boxLabel, colorMode: "recorded", fitFocus: boxIds.length > 0 };
  }

  if (criterion === "s_blocks12" || criterion === "s_blocks7" || criterion === "s_blocks5") {
    const blocks = evidence?.s_blocks12?.blocks;
    if (criterion === "s_blocks12" && activeBlock) {
      if (side === "model") {
        const range = HUANUCO_BLOCK_CORDS[activeBlock];
        const ids = range ? idsForRange(pendants, range[0], range[1]) : [];
        return {
          highlightIds: ids,
          boxIds: ids,
          boxLabel: activeBlock,
          colorMode: "recorded",
          fitFocus: ids.length > 0,
        };
      }
      const blk = blocks?.find((b) => b.block === activeBlock);
      const ids = blk?.cand_cords ? idsForRange(pendants, blk.cand_cords[0], blk.cand_cords[1]) : [];
      return { highlightIds: ids, boxIds: ids, boxLabel: activeBlock, colorMode: "recorded", fitFocus: ids.length > 0 };
    }
    const allIds = idsForRange(pendants, 1, pendants.length);
    const lbl = criterion === "s_blocks5" ? "5 blocks" : criterion === "s_blocks7" ? "G1–G7" : "B01–B12";
    return { highlightIds: [], boxIds: allIds, boxLabel: lbl, colorMode: "group", fitFocus: false };
  }

  if (criterion === "s_profile" || criterion === "s_total" || criterion === "s_scale" || criterion === "s_card") {
    const numericPos = [];
    for (let i = 0; i < pendants.length; i++) {
      const v = (pendants[i].userData || pendants[i]).value;
      if (typeof v === "number" && Number.isFinite(v)) numericPos.push(i + 1);
    }
    const ids = criterion === "s_card" ? [] : idsForPositions(pendants, numericPos);
    const allIds = idsForRange(pendants, 1, pendants.length);
    return {
      highlightIds: ids,
      boxIds: allIds,
      boxLabel: `${pendants.length}p`,
      colorMode: "recorded",
      fitFocus: false,
    };
  }

  if (criterion === "s_pairs") {
    const pairIdx = new Set();
    for (let i = 0; i < pendants.length - 1; i++) {
      const va = (pendants[i].userData || pendants[i]).value;
      const vb = (pendants[i + 1].userData || pendants[i + 1]).value;
      if (typeof va === "number" && typeof vb === "number" && va > 0 && va === vb) {
        pairIdx.add(i + 1);
        pairIdx.add(i + 2);
      }
    }
    const ids = idsForPositions(
      pendants,
      [...pairIdx].sort((a, b) => a - b),
    );
    return { highlightIds: ids, boxIds: ids, boxLabel: "Pairs", colorMode: "recorded", fitFocus: false };
  }

  if (criterion === "s_halves") {
    const n = pendants.length;
    const closing = n >= 2 ? [n - 1, n] : [n];
    const ids = idsForPositions(pendants, closing);
    return { highlightIds: ids, boxIds: ids, boxLabel: "End", colorMode: "recorded", fitFocus: false };
  }

  if (criterion === "s_round") {
    const roundPos = [];
    for (let i = 0; i < pendants.length; i++) {
      const v = (pendants[i].userData || pendants[i]).value;
      if (typeof v === "number" && v > 0 && v % 10 === 0) roundPos.push(i + 1);
    }
    const ids = idsForPositions(pendants, roundPos);
    return { highlightIds: ids, boxIds: ids, boxLabel: "×10", colorMode: "recorded", fitFocus: false };
  }

  if (
    criterion === "color" ||
    criterion === "s_color_bound" ||
    criterion === "s_seriation" ||
    criterion === "s_cycle"
  ) {
    const shiftPos = [];
    let prev = null;
    for (let i = 0; i < pendants.length; i++) {
      const col = primaryColorOf(pendants[i]);
      if (col && prev && col !== prev) shiftPos.push(i + 1);
      if (col) prev = col;
    }
    const ids = criterion === "s_color_bound" || criterion === "color" ? idsForPositions(pendants, shiftPos) : [];
    const boxIds = ids.length ? ids : idsForRange(pendants, 1, pendants.length);
    return { highlightIds: ids, boxIds, boxLabel: "Color", colorMode: "vivid", fitFocus: false };
  }

  return empty;
}
