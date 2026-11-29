// Tests for the viewer's playback model. Run from the repository root: npm run test:viewer
const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { runInNewContext } = require("node:vm");
const {
  buildSequence,
  stepPhase,
  stepSeconds,
  createTimeline,
  GROW_SHARE,
} = require("../quipu_renderer/web/timeline.js");

test("playback is available on window even when a browser bundle supplies CommonJS exports", () => {
  const context = { window: {}, module: { exports: {} } };
  runInNewContext(readFileSync(require.resolve("../quipu_renderer/web/timeline.js"), "utf8"), context);
  assert.equal(typeof context.window.QuipuTimeline.buildSequence, "function");
  assert.equal(context.window.QuipuTimeline, context.module.exports);
});

const cord = (cord_id, parent_cord_id, order, x, pos = 0) => ({
  cord_id,
  parent_cord_id,
  order,
  display_start: [x, 0, 0],
  attachment: { position_cm: pos },
});

test("reading order: pendants left to right, each followed by its subsidiaries in hanging order", () => {
  const cords = [
    cord("b", null, 2, 0.02),
    cord("a", null, 1, 0.01),
    cord("a2", "a", 2, 0.03, 9),
    cord("a1", "a", 1, 0.02, 4),
    cord("a1x", "a1", 1, 0.025, 1),
    cord("orphan", "missing-parent", 1, 0.05),
  ];
  assert.deepEqual(buildSequence(cords), ["a", "a1", "a1x", "a2", "b", "orphan"]);
});

test("reading order survives a cycle in parent links", () => {
  const cords = [cord("x", "y", 1, 0), cord("y", "x", 2, 0), cord("r", null, 1, 0)];
  const seq = buildSequence(cords);
  assert.deepEqual(seq, ["r"]); // the cycle has no root, so it is not reachable, and nothing hangs
});

test("a step grows its cord first, then shows knots one by one", () => {
  assert.deepEqual(stepPhase(0, 3), { grow: 0, knots: 0 });
  assert.deepEqual(stepPhase(GROW_SHARE / 2, 3), { grow: 0.5, knots: 0 });
  assert.equal(stepPhase(GROW_SHARE, 3).grow, 1);
  assert.equal(stepPhase(GROW_SHARE + (1 - GROW_SHARE) / 2, 4).knots, 2);
  assert.deepEqual(stepPhase(1, 3), { grow: 1, knots: 3 });
  assert.deepEqual(stepPhase(0.5, 0), { grow: 0.5, knots: 0 }); // no knots: the whole step grows the cord
  assert.deepEqual(stepPhase(7, 2), { grow: 1, knots: 2 }); // clamped
});

test("step duration keeps a whole quipu near 12 s within limits", () => {
  assert.equal(stepSeconds(1), 0.7);
  assert.equal(stepSeconds(30), 0.4);
  assert.equal(stepSeconds(5000), 0.08);
});

test("timeline: play, tick, pause and finish", () => {
  const t = createTimeline(4, { start: 0, stepSeconds: 1 });
  assert.equal(t.current(), -1);
  t.play();
  assert.equal(t.playing, true);
  assert.equal(t.tick(1.5), true);
  assert.equal(t.pos, 1.5);
  assert.equal(t.current(), 1);
  assert.equal(t.progressOf(0), 1);
  assert.equal(t.progressOf(1), 0.5);
  assert.equal(t.progressOf(2), 0);
  t.pause();
  assert.equal(t.tick(1), false);
  t.setSpeed(2);
  t.play();
  t.tick(10);
  assert.equal(t.pos, 4);
  assert.equal(t.playing, false);
  assert.equal(t.done(), true);
  t.play(); // playing from the end starts over
  assert.equal(t.pos, 0);
});

test("timeline: steps, seek and reset", () => {
  const t = createTimeline(5, { start: 2.4 });
  t.stepForward();
  assert.equal(t.pos, 3);
  t.stepBack();
  assert.equal(t.pos, 2);
  t.pos = 2.5;
  t.stepBack(); // a partial step is undone first
  assert.equal(t.pos, 2);
  t.seek(3);
  assert.equal(t.pos, 4);
  assert.equal(t.current(), 3);
  t.seek(99);
  assert.equal(t.pos, 5);
  t.stepForward();
  assert.equal(t.pos, 5);
  t.reset();
  assert.equal(t.pos, 0);
  t.stepBack();
  assert.equal(t.pos, 0);
  t.showAll();
  assert.equal(t.done(), true);
  t.setSpeed(-1); // ignored
  assert.equal(t.speed, 1);
});

test("an empty timeline never plays", () => {
  const t = createTimeline(0);
  t.play();
  assert.equal(t.playing, false);
  assert.equal(t.current(), -1);
});
