// Playback model for the quipu viewer, kept free of the DOM and Three.js so it can be tested with `node --test`.
// A timeline is an ordered list of steps (the primary cord, then every cord in reading order). Its position
// `pos` runs from 0 (nothing drawn) to steps.length (everything drawn); the integer part counts finished steps
// and the fraction is the progress of the step being drawn.
(function (root) {
  "use strict";

  // Reading order: pendants (and top cords) left to right as drawn, each followed by its subsidiaries
  // in the order they hang along it (recorded attachment position, then recorded order). Cords whose
  // parent is not in the record are treated as roots, as the model draws them.
  function buildSequence(cords) {
    const byId = new Map(cords.map((c) => [c.cord_id, c]));
    const kids = new Map();
    const roots = [];
    cords.forEach((c) => {
      if (c.parent_cord_id && byId.has(c.parent_cord_id)) {
        if (!kids.has(c.parent_cord_id)) kids.set(c.parent_cord_id, []);
        kids.get(c.parent_cord_id).push(c);
      } else roots.push(c);
    });
    const x = (c) => (c.display_start ? c.display_start[0] : 0);
    const ord = (c) => (c.order === null || c.order === undefined ? Infinity : c.order);
    const pos = (c) => (c.attachment && typeof c.attachment.position_cm === "number" ? c.attachment.position_cm : 0);
    const byText = (a, b) => (a.cord_id < b.cord_id ? -1 : a.cord_id > b.cord_id ? 1 : 0);
    roots.sort((a, b) => x(a) - x(b) || ord(a) - ord(b) || byText(a, b));
    kids.forEach((list) => list.sort((a, b) => pos(a) - pos(b) || ord(a) - ord(b) || byText(a, b)));
    const out = [];
    const seen = new Set();
    const visit = (c) => {
      if (seen.has(c.cord_id)) return; // defensive: a cycle in parent links must not hang the page
      seen.add(c.cord_id);
      out.push(c.cord_id);
      (kids.get(c.cord_id) || []).forEach(visit);
    };
    roots.forEach(visit);
    return out;
  }

  // Seconds per step at 1x: about 12 s for a whole quipu, never slower than 0.7 s or faster than 0.08 s a cord.
  function stepSeconds(n) {
    return Math.min(0.7, Math.max(0.08, 12 / Math.max(n, 1)));
  }

  // Inside one step the cord grows from its tie first, then its knots appear one by one.
  const GROW_SHARE = 0.6;
  function stepPhase(progress, knotCount) {
    const p = Math.max(0, Math.min(1, progress));
    if (!knotCount) return { grow: p, knots: 0 };
    const grow = Math.min(1, p / GROW_SHARE);
    const knots = p >= 1 ? knotCount : Math.floor(Math.max(0, (p - GROW_SHARE) / (1 - GROW_SHARE)) * knotCount);
    return { grow, knots };
  }

  function createTimeline(count, options) {
    const opts = options || {};
    const seconds = opts.stepSeconds || stepSeconds(count);
    const t = {
      count,
      pos: opts.start === undefined ? count : opts.start,
      playing: false,
      speed: 1,
      // Advance by `dt` seconds of wall time; returns true when the position changed.
      tick(dt) {
        if (!t.playing || dt <= 0) return false;
        t.pos = Math.min(count, t.pos + (dt * t.speed) / seconds);
        if (t.pos >= count) t.playing = false;
        return true;
      },
      play() {
        if (t.pos >= count) t.pos = 0;
        t.playing = count > 0;
      },
      pause() {
        t.playing = false;
      },
      toggle() {
        if (t.playing) t.pause();
        else t.play();
      },
      reset() {
        t.playing = false;
        t.pos = 0;
      },
      showAll() {
        t.playing = false;
        t.pos = count;
      },
      // Finish the step being drawn, or draw the next one when none is in progress.
      stepForward() {
        t.playing = false;
        t.pos = Math.min(count, Math.floor(t.pos) + 1);
      },
      // Undo the last finished step (or the partial one).
      stepBack() {
        t.playing = false;
        t.pos = Math.max(0, Math.ceil(t.pos) - 1);
      },
      // Show steps 0..i completely (i = -1 shows nothing).
      seek(i) {
        t.playing = false;
        t.pos = Math.max(0, Math.min(count, i + 1));
      },
      setSpeed(s) {
        if (s > 0) t.speed = s;
      },
      progressOf(i) {
        return Math.max(0, Math.min(1, t.pos - i));
      },
      // The step being drawn or, when none is in progress, the last one drawn (-1 when nothing is drawn).
      current() {
        if (t.pos <= 0) return -1;
        return Math.min(count - 1, Math.ceil(t.pos) - 1);
      },
      done() {
        return t.pos >= count;
      },
    };
    return t;
  }

  const api = { buildSequence, stepSeconds, stepPhase, createTimeline, GROW_SHARE };
  if (typeof window !== "undefined") root.QuipuTimeline = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
