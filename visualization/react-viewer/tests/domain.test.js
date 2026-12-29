// The domain layer: pure functions, no DOM and no three.js. Run with `npm test`.
import assert from "node:assert/strict";
import { test } from "node:test";
import { kindOf, valueText } from "../src/domain/cords.js";
import {
  alignDrop,
  centreDrop,
  contextExtent,
  heightFill,
  labelStep,
  tagScale,
  widthFill,
} from "../src/domain/framing.js";
import { commandFor } from "../src/domain/keymap.js";
import { CAT, groupColor } from "../src/domain/palette.js";
import { pageKey, parseHref, parseRoute, recordHref } from "../src/domain/routes.js";
import { catalogGroupOf, groupsFromCords, relatedIds, stepFrom } from "../src/domain/selection.js";
import { parseSets } from "../src/domain/sets.js";
import { comparable, isClose, pickPack, scoreChips, scoreOf, shares } from "../src/domain/similarity.js";
import {
  computeCategoryLeaders,
  computeCorpusMedians,
  familyPresetWeights,
  filterRanking,
  presetWeights,
  recomputeRanking,
} from "../src/domain/huanucoRanking.js";
import { resolveCriterionHighlight } from "../src/domain/criterionHighlight.js";

const cord = (id, extra = {}) => ({ userData: { cord_id: id, label: id, ...extra } });
const primary = { userData: {} };
// primary, 1 (with children 1.1 and 1.2), 2
const c1 = cord("1", { level: 1 });
const c11 = cord("1.1", { level: 2, parent_cord_id: "1" });
const c12 = cord("1.2", { level: 2, parent_cord_id: "1" });
const c2 = cord("2", { level: 1, knots: [{}, {}, {}] });
const steps = [primary, c1, c11, c12, c2].map((node, i) => ({
  id: i === 0 ? "primary_cord" : node.userData.cord_id,
  node,
}));
const byId = new Map([c1, c11, c12, c2].map((n) => [n.userData.cord_id, n]));
const world = { steps, byId, primary };

test("a missing value is never shown as zero", () => {
  assert.equal(valueText({ value: 0 }), "0");
  assert.equal(valueText({ value: null, value_status: "no_knots" }), "–");
  assert.equal(valueText({ value: null, value_status: "missing" }), "?");
  assert.match(valueText({ value: null, value_status: "no_knots" }, true), /not zero/);
  assert.match(valueText({ value: null, value_status: "missing" }, true), /not zero/);
});

test("cord kinds follow the record's levels and direction", () => {
  const known = new Map([["p", {}]]);
  assert.equal(kindOf({}, known), "Primary cord");
  assert.equal(kindOf({ cord_id: "x", level: 1 }, known), "Pendant");
  assert.equal(kindOf({ cord_id: "x", level: 1, direction: "up" }, known), "Top cord");
  assert.equal(kindOf({ cord_id: "x", level: 2, parent_cord_id: "p" }, known), "Level-2 subsidiary");
  assert.match(kindOf({ cord_id: "x", level: 2, parent_cord_id: "gone" }, known), /parent not in this record/);
});

test("routes: addresses become pages and back", () => {
  assert.deepEqual(parseHref("QU0399_KH0001_3d.html#group-1015901"), { key: "QU0399_KH0001", group: "1015901" });
  assert.deepEqual(parseHref("QU0399_KH0001_3d.html"), { key: "QU0399_KH0001", group: null });
  assert.equal(parseHref("elsewhere.html"), null);
  assert.equal(pageKey("QU0001_KH0002_3d.html"), "QU0001_KH0002");
  assert.deepEqual(parseRoute("#/architecture"), { key: "QU0150_KH0154", group: null, page: "architecture" });
  assert.deepEqual(parseRoute("#/QU0001_KH0002/group-77"), { key: "QU0001_KH0002", group: "77", page: "viewer" });
  assert.equal(parseRoute("#/huanuco").page, "huanuco");
  assert.equal(parseRoute("#/huanuco/QU0442_KH0457").huanucoKey, "QU0442_KH0457");
  assert.equal(parseRoute("").key, "QU0150_KH0154"); // an empty address opens the #1 Level 1 candidate
  assert.equal(recordHref({ key: "QU1_KH1", group: "5" }), "#/QU1_KH1/group-5");
  assert.equal(recordHref({ key: "QU1_KH1", group: null }), "#/QU1_KH1");
});

test("parseSets reads names, ranges, labels and cord ids", () => {
  const cords = [
    { cord_id: "a:1", label: "1" },
    { cord_id: "a:2", label: "2" },
    { cord_id: "a:2.1", label: "2.1" },
    { cord_id: "a:3", label: "3" },
    { cord_id: "b:3", label: "3" }, // a label can repeat when a parent is not in the record
  ];
  const { sets, unknown } = parseSets("Block A: 1-2, 3\nPair: 2.1, a:1\n\n1 2", cords);
  assert.deepEqual(unknown, []);
  assert.equal(sets.length, 3);
  assert.deepEqual([...sets[0].ids].sort(), ["a:1", "a:2", "a:3", "b:3"]);
  assert.deepEqual([...sets[1].ids].sort(), ["a:1", "a:2.1"]);
  assert.equal(sets[2].name, "Set 3");
  assert.equal(sets[1].color, CAT[1]);
  const typo = parseSets("X: 1, 99, nope\nY: 1-99999", cords);
  assert.deepEqual(typo.unknown, ["99", "nope", "1-99999"]);
  assert.equal(typo.sets[1].ids.size, 0);
  assert.deepEqual(
    [...parseSets("abc:cord:12", [{ cord_id: "abc:cord:12", label: "7" }]).sets[0].ids],
    ["abc:cord:12"],
  );
});

test("similarity: shares sum to one, scores and metric fallback", () => {
  assert.deepEqual(shares([400, 400]), [0.5, 0.5]);
  assert.deepEqual(shares([0, 0]), [0, 0]);
  assert.deepEqual(scoreOf("combined", { distance: 0.1 }), ["★ Strong 90%", "strong"]);
  assert.deepEqual(scoreOf("combined", { distance: 0.5 }), ["Weak · 50%", ""]);
  assert.deepEqual(scoreOf("branch", { distance: 0 }), ["★ Exact tree", "strong"]);
  assert.deepEqual(scoreOf("color", { distance: 0.1, exact_color_matches: 3, size: 3 }), ["★ Exact 100%", "strong"]);
  const group = { metrics: { combined: { neighbors: [] }, knots: { neighbors: [{}] } } };
  const shown = pickPack(group, "combined");
  assert.equal(shown.metric, "knots");
  assert.match(shown.note, /no complete data for combined/);
  assert.equal(pickPack(group, "knots").note, "");
  assert.equal(pickPack(undefined, "combined").pack, undefined);
});

test("selection: related cords, reading order and catalog group", () => {
  assert.deepEqual([...relatedIds(c11, world)].sort(), ["1", "1.1"]); // itself and its ancestors
  assert.deepEqual([...relatedIds(c1, world)].sort(), ["1", "1.1", "1.2"]); // itself and its descendants
  assert.equal(relatedIds(primary, world).size, 0);
  assert.equal(stepFrom(steps, null, 1), c1); // nothing selected: the first cord
  assert.equal(stepFrom(steps, c11, 1), c12);
  assert.equal(stepFrom(steps, c1, -1), c1); // never the primary cord
  assert.equal(stepFrom(steps, c2, 1), c2); // never past the end
  const groupOf = new Map([["1", { number: 3 }]]);
  assert.equal(catalogGroupOf(c1, groupOf, primary), 3);
  assert.equal(catalogGroupOf(primary, groupOf, primary), null);
});

test("keymap: keys are commands, decided from the state alone", () => {
  const state = { steps, selected: c2, knot: null, primary, byId };
  assert.equal(commandFor(" ", state).type, "toggle-play");
  assert.equal(commandFor("Escape", state).type, "clear");
  assert.equal(commandFor("x", state), null);
  assert.equal(commandFor("ArrowLeft", state).node, c12);
  assert.equal(commandFor("ArrowUp", { ...state, selected: c11 }).node, c1); // its parent
  assert.equal(commandFor("ArrowUp", { ...state, selected: c1 }).node, primary); // a root's parent is the primary cord
  assert.equal(commandFor("ArrowDown", { ...state, selected: c1 }).node, c11);
  assert.equal(commandFor("ArrowDown", { ...state, selected: null }), null);
  assert.equal(commandFor("]", state).knot, 0);
  assert.equal(commandFor("]", { ...state, knot: 2 }).knot, 2); // never past the last knot
  assert.equal(commandFor("[", { ...state, knot: 0 }).knot, 0); // never before the first
  assert.equal(commandFor("]", { ...state, selected: c1 }), null); // a cord with no knots
  assert.equal(commandFor("Home", state).node, c1);
});

test("framing: the free area, the context and the tags", () => {
  const screen = { top: 100, bottom: 100, height: 800 };
  assert.ok(heightFill(screen) > heightFill(screen, true)); // a selection keeps clear of both bars
  assert.ok(heightFill({ ...screen, height: 200 }) >= 0.45); // never smaller than the floor
  assert.equal(widthFill({ right: 0, width: 1000 }), 0.97);
  assert.equal(widthFill({ right: 400, width: 1000 }), 0.6);
  assert.equal(centreDrop({ top: 100, bottom: 100 }), 25);
  assert.equal(contextExtent(0.01, 1), 0.33); // one thin cord keeps a third of the quipu in view
  assert.equal(contextExtent(0.9, 1), 0.9);
  assert.ok(Math.abs(tagScale(20, 800, 30) - 0.0134) < 1e-4);
  assert.equal(labelStep(100), 1); // plenty of room: every cord
  assert.equal(labelStep(10), 5); // crowded: every fifth
  assert.equal(groupColor(1), CAT[0]);
  assert.equal(groupColor(9), CAT[0]); // colours repeat every eight groups
});

test("groups can be read from the cords when a model comes without a group list", () => {
  const cords = [
    cord("a", { group_id: 2 }),
    cord("b", { group_id: 1 }),
    cord("c", { group_id: 2 }),
    cord("d", {}),
    cord("e", { group_id: null }),
  ];
  assert.deepEqual(groupsFromCords(cords), [
    { number: 1, member_ids: ["b"] },
    { number: 2, member_ids: ["a", "c"] },
  ]); // sorted by group number; cords with no group are left out
});

test("a missing value is never called equal, nor different", () => {
  assert.equal(isClose(40, 41, 0.4), true);
  assert.equal(isClose(40, 60, 9), false);
  assert.equal(isClose(null, null, 0), false); // both missing: not comparable, not equal
  assert.equal(isClose(5, undefined, 0), false);
  assert.equal(comparable(0, 0), true); // zero is a value
  assert.equal(comparable(0, null), false);
  assert.deepEqual(scoreChips({ shape_distance: 0.08, knot_distance: 0.43, total_ratio: 1.07 }), [
    "Shape L2 0.08",
    "Knots 57%",
    "Total ratio 1.07×",
  ]);
  assert.deepEqual(
    scoreChips({
      order_distance: 0.2,
      pairs_distance: 0.5,
      round_distance: 0.25,
      scale_distance: 0.1,
      color_distance: 0.4,
      huanuco_rank: 1,
    }),
    ["Order ±25% 80%", "Pairs 50%", "Round 75%", "Scale 90%", "Rel. color 60%", "Huánuco #1"],
  );
});

test("huanucoRanking mirrors scoring.combine: missing=0, C1 gates, presets, and filters", () => {
  const vars = {
    s_align: { fuerza: "A", orden: true },
    s_blocks12: { fuerza: "A", orden: true },
    s_round: { fuerza: "A", orden: false },
    s_cycle: { fuerza: "Cr", orden: true },
  };
  const defW = { s_align: 1, s_blocks12: 1, s_round: 1, s_cycle: 0.25 };
  assert.deepEqual(presetWeights("no_color", vars, defW), { s_align: 1, s_blocks12: 1, s_round: 1, s_cycle: 0 });
  assert.deepEqual(presetWeights("order_only", vars, defW), { s_align: 1, s_blocks12: 1, s_round: 0, s_cycle: 0 });
  assert.deepEqual(presetWeights("blocks_only", vars, defW), { s_align: 0, s_blocks12: 1, s_round: 0, s_cycle: 0 });

  const recs = [
    {
      record_key: "QU0150:1",
      quipu_id: "QU0150",
      okr_id: "KH0154",
      alias: "UR1138",
      provenance: "Ica",
      rank: 1,
      S_f: 0.65,
      gates: { C1_evaluable: true, C1_fuerte: true, C3_contable: true },
      s: { s_align: 0.8, s_blocks12: 0.5, s_round: 0.7, s_cycle: null },
      evidence: { s_align: {} },
    },
    {
      record_key: "QU0120:1",
      quipu_id: "QU0120",
      okr_id: "KH0123",
      alias: "UR1109",
      provenance: "Ica",
      rank: 2,
      S_f: 0.61,
      gates: { C1_evaluable: true, C1_fuerte: false, C3_contable: true },
      s: { s_align: 0.2, s_blocks12: 1.0, s_round: 0.4, s_cycle: 0.4 },
    },
    {
      record_key: "QU0580:1",
      quipu_id: "QU0580",
      okr_id: "KH0595",
      provenance: null,
      rank: null,
      S_f: 0.0,
      gates: { C1_evaluable: false, C1_fuerte: false, C3_contable: false },
      s: { s_align: 1.0, s_blocks12: 1.0, s_round: 1.0, s_cycle: 1.0 },
    },
  ];

  // Under default weights, QU0150 has (0.8 + 0.5 + 0.7 + 0)/3.25 = 2.0/3.25 = 0.6154 > QU0120 (1.7/3.25 = 0.5231).
  const byDef = recomputeRanking(recs, defW);
  assert.equal(byDef[0].record_key, "QU0150:1");
  assert.equal(byDef[0].rank, 1);
  assert.ok(Math.abs(byDef[0].S_f - 2.0 / 3.25) < 1e-9);
  assert.equal(byDef[2].record_key, "QU0580:1");
  assert.equal(byDef[2].rank, null); // C1_evaluable=false stays unranked even with s=1

  // Under blocks_only, QU0120 (s_blocks12=1.0) jumps ahead of QU0150 (s_blocks12=0.5).
  const byBlocks = recomputeRanking(recs, presetWeights("blocks_only", vars, defW));
  assert.equal(byBlocks[0].record_key, "QU0120:1");
  assert.equal(byBlocks[0].rank, 1);
  assert.equal(byBlocks[0].defaultRank, 2);

  assert.equal(filterRanking(byDef, { onlyEvaluable: true }).length, 2);
  assert.equal(filterRanking(byDef, { onlyEvaluable: true, onlyStrong: true }).length, 1);
  assert.equal(filterRanking(byDef, { onlyEvaluable: true, onlyWithEvidence: true }).length, 1);
  assert.equal(filterRanking(byDef, { onlyEvaluable: false, query: "KH0595" }).length, 1);
});

test("framing: a large quipu hangs off the bottom but never goes under the toolbar", () => {
  const screen = { top: 120, bottom: 100, height: 800 };
  assert.ok(heightFill(screen) > 1); // allowed to be taller than the screen: the cords run past the bottom edge
  const content = 900; // px actually taken on screen (less than the allowance when the width limits first)
  // content centre = free-area centre + drop; its top edge must land exactly on the toolbar's edge
  const centre = 800 / 2 + centreDrop(screen) + alignDrop({ ...screen }, content);
  assert.ok(Math.abs(centre - content / 2 - screen.top) < 1e-9);
  assert.equal(alignDrop(screen, 400), 0); // a quipu that fits stays centred
});

test("resolveCriterionHighlight maps each criterion to exact level-1 pendant cord_ids and color modes", () => {
  const nodes = [
    { userData: { cord_id: "c1", level: 1, order: 1, value: 160, color_bands: [{ hex: "#aa0000" }] } },
    { userData: { cord_id: "c2", level: 1, order: 2, value: 160, color_bands: [{ hex: "#aa0000" }] } },
    { userData: { cord_id: "c2s", level: 2, order: 1, value: 10, color_bands: [{ hex: "#00aa00" }] } }, // subsidiary ignored
    { userData: { cord_id: "c3", level: 1, order: 3, value: 45, color_bands: [{ hex: "#0000aa" }] } },
    { userData: { cord_id: "c4", level: 1, order: 4, value: 500, color_bands: [{ hex: "#0000aa" }] } },
  ];
  const evidence = {
    s_align: {
      cand_span: [1, 3],
      model_span: [5, 7],
      pairs: [
        { cand_pos: 1, model_cord: 5, match: 1.0 },
        { cand_pos: 2, model_cord: 6, match: 1.0 },
      ],
    },
    s_blocks12: {
      blocks: [{ block: "B03", cand_cords: [1, 2] }],
    },
  };

  const align = resolveCriterionHighlight(nodes, "s_align", { side: "candidate", evidence });
  assert.deepEqual(align.highlightIds, ["c1", "c2"]);
  assert.deepEqual(align.boxIds, ["c1", "c2", "c3"]);
  assert.equal(align.fitFocus, true);

  const singlePair = resolveCriterionHighlight(nodes, "s_align", {
    side: "candidate",
    evidence,
    activePair: { cand_pos: 2, model_cord: 6 },
  });
  assert.deepEqual(singlePair.highlightIds, ["c2"]);
  assert.equal(singlePair.boxLabel, "#2");

  const blk = resolveCriterionHighlight(nodes, "s_blocks12", { side: "candidate", evidence, activeBlock: "B03" });
  assert.deepEqual(blk.highlightIds, ["c1", "c2"]);
  assert.equal(blk.boxLabel, "B03");

  const pairs = resolveCriterionHighlight(nodes, "s_pairs", { side: "candidate" });
  assert.deepEqual(pairs.highlightIds, ["c1", "c2"]);

  const round = resolveCriterionHighlight(nodes, "s_round", { side: "candidate" });
  assert.deepEqual(round.highlightIds, ["c1", "c2", "c4"]);

  const color = resolveCriterionHighlight(nodes, "color", { side: "candidate" });
  assert.equal(color.colorMode, "vivid");
  assert.deepEqual(color.highlightIds, ["c3"]);
});

test("computeCategoryLeaders, computeCorpusMedians, and familyPresetWeights identify per-dimension winners", () => {
  const recs = [
    {
      record_key: "QU0150:1",
      okr_id: "KH0154",
      rank: 1,
      S_f: 0.65,
      gates: { C1_evaluable: true },
      s: { s_align: 0.8, s_blocks12: 0.5, s_round: 0.9, s_color_bound: 0.2 },
    },
    {
      record_key: "QU0120:1",
      okr_id: "KH0123",
      rank: 2,
      S_f: 0.55,
      gates: { C1_evaluable: true },
      s: { s_align: 0.2, s_blocks12: 0.95, s_round: 0.4, s_color_bound: 0.85 },
    },
    {
      record_key: "QU0580:1",
      okr_id: "KH0595",
      rank: null,
      S_f: 0.0,
      gates: { C1_evaluable: false },
      s: { s_align: 1.0, s_blocks12: 1.0, s_round: 1.0, s_color_bound: 1.0 },
    },
  ];
  const weights = { s_align: 1, s_blocks12: 1, s_round: 1, s_color_bound: 0.25 };
  const leaders = computeCategoryLeaders(recs, weights, "QU0150:1", 2);
  const seq = leaders.find((c) => c.id === "sequence");
  const blk = leaders.find((c) => c.id === "blocks");
  const col = leaders.find((c) => c.id === "color");

  assert.equal(seq.leaders[0].rec.okr_id, "KH0154");
  assert.equal(blk.leaders[0].rec.okr_id, "KH0123"); // KH0123 wins Service blocks
  assert.equal(blk.selectedRank, 2); // KH0154 is #2 in Service blocks
  assert.equal(col.leaders[0].rec.okr_id, "KH0123"); // KH0123 wins Relative color

  const med = computeCorpusMedians(recs);
  assert.ok(Math.abs(med.S_f - 0.6) < 1e-9); // median of evaluable [0.55, 0.65]

  const blkOnly = familyPresetWeights("blocks", weights);
  assert.equal(blkOnly.s_blocks12, 1);
  assert.equal(blkOnly.s_align, 0);
});
