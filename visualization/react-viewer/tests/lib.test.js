// Pure helpers only (no DOM, no three.js): run with `npm test`.
import assert from "node:assert/strict";
import { test } from "node:test";
import { CAT, kindOf, pageKey, parseHref, parseSets, shares, valueText } from "../src/lib.js";

const cords = [
  { cord_id: "a:1", label: "1" },
  { cord_id: "a:2", label: "2" },
  { cord_id: "a:2.1", label: "2.1" },
  { cord_id: "a:3", label: "3" },
  { cord_id: "b:3", label: "3" }, // a label can repeat when a parent is not in the record
];

test("a missing value is never shown as zero", () => {
  assert.equal(valueText({ value: 0 }), "0");
  assert.equal(valueText({ value: null, value_status: "no_knots" }), "–");
  assert.equal(valueText({ value: null, value_status: "missing" }), "?");
  assert.match(valueText({ value: null, value_status: "no_knots" }, true), /not zero/);
  assert.match(valueText({ value: null, value_status: "missing" }, true), /not zero/);
});

test("parseSets reads names, ranges, labels and cord ids", () => {
  const { sets, unknown } = parseSets("Block A: 1-2, 3\nPair: 2.1, a:1\n\n1 2", cords);
  assert.deepEqual(unknown, []);
  assert.equal(sets.length, 3);
  assert.equal(sets[0].name, "Block A");
  assert.deepEqual([...sets[0].ids].sort(), ["a:1", "a:2", "a:3", "b:3"]); // "3" names both cords labelled 3
  assert.deepEqual([...sets[1].ids].sort(), ["a:1", "a:2.1"]);
  assert.equal(sets[2].name, "Set 3"); // a line without a name gets one
  assert.equal(sets[0].color, CAT[0]);
  assert.equal(sets[1].color, CAT[1]);
});

test("parseSets reports what it could not find and ignores absurd ranges", () => {
  const { sets, unknown } = parseSets("X: 1, 99, nope\nY: 1-99999", cords);
  assert.deepEqual(unknown, ["99", "nope", "1-99999"]);
  assert.deepEqual([...sets[0].ids], ["a:1"]);
  assert.equal(sets[1].ids.size, 0);
});

test("a cord id with a colon is not read as a set name", () => {
  const { sets } = parseSets("abc:cord:12", [{ cord_id: "abc:cord:12", label: "7" }]);
  assert.equal(sets[0].name, "Set 1");
  assert.deepEqual([...sets[0].ids], ["abc:cord:12"]);
});

test("shares are proportions of the group total and sum to one", () => {
  const s = shares([400, 400]);
  assert.deepEqual(s, [0.5, 0.5]);
  assert.ok(Math.abs(shares([1, 2, 3, 4]).reduce((a, b) => a + b, 0) - 1) < 1e-12);
  assert.deepEqual(shares([0, 0]), [0, 0]); // an empty total is not a division by zero
});

test("catalog links become routes", () => {
  assert.deepEqual(parseHref("QU0399_KH0001_3d.html#group-1015901"), { key: "QU0399_KH0001", group: "1015901" });
  assert.deepEqual(parseHref("QU0399_KH0001_3d.html"), { key: "QU0399_KH0001", group: null });
  assert.equal(parseHref("elsewhere.html"), null);
  assert.equal(pageKey("QU0001_KH0002_3d.html"), "QU0001_KH0002");
});

test("cord kinds follow the record's levels and direction", () => {
  const byId = new Map([["p", {}]]);
  assert.equal(kindOf({}, byId), "Primary cord");
  assert.equal(kindOf({ cord_id: "x", level: 1 }, byId), "Pendant");
  assert.equal(kindOf({ cord_id: "x", level: 1, direction: "up" }, byId), "Top cord");
  assert.equal(kindOf({ cord_id: "x", level: 2, parent_cord_id: "p" }, byId), "Level-2 subsidiary");
  assert.match(kindOf({ cord_id: "x", level: 2, parent_cord_id: "gone" }, byId), /parent not in this record/);
});
