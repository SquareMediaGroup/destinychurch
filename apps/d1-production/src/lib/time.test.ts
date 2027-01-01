import assert from "node:assert/strict";
import { test } from "node:test";
import { cueFor, lateWords, minutes, reckon, ridingWith } from "./time.ts";
import type { Booth, Item } from "./types.ts";

const MIN = 60_000;
const item = (id: number, mins: number | null, at: number, more: Partial<Item> = {}): Item => ({ id, name: `Item ${id}`, kind: "MC", seconds: mins === null ? null : mins * 60, planned_ms: at * MIN, comment: "", people: [], notes: [], song_key: null, cue: mins === null, talk: false, ...more });
const booth = (more: Partial<Booth> = {}): Booth => ({
  rev: 1, term: 1, go_locked_until: 0, undo: null, lengths: {}, talk_choice: {}, ready: {}, messages: [], call: null, photos_held: false, bsl: true, devices: [],
  cues: { standard: { mc: { sound: { text: "Host mic on", no_photos: false } } }, this_plan: {} },
  plan: { id: 1, name: "Sunday", date: "2027-01-03", people: {}, read_ms: 0, items: [item(1, 5, 0), item(2, null, 5), item(3, 30, 5, { talk: true }), item(4, 2, 35)] },
  at: { phase: "running", item_id: 1, started_ms: 0, paused_at: null, paused_ms: 0, done: [] },
  ...more,
});

test("on time until the item runs over", () => {
  const early = reckon(booth(), 2 * MIN);
  assert.deepEqual([early.left, early.late, early.finish], [180, 0, 37 * MIN]);
  const over = reckon(booth(), 9 * MIN);
  assert.deepEqual([over.left, over.late, over.finish], [-240, 240, 41 * MIN]);
  assert.equal(over.next?.id, 3);
});

test("a shortened talk wins the time back", () => {
  const r = reckon(booth({ talk_choice: { 3: "on_time" } }), 9 * MIN);
  assert.equal(r.finish, 37 * MIN);
});

test("a talk already shortened counts its new length", () => {
  const b = booth({ lengths: { 3: 26 * 60 }, at: { phase: "running", item_id: 3, started_ms: 9 * MIN, paused_at: null, paused_ms: 0, done: [] } });
  assert.equal(reckon(b, 10 * MIN).late, 0);
});

test("a paused clock stands still", () => {
  const b = booth({ at: { phase: "running", item_id: 1, started_ms: 0, paused_at: 2 * MIN, paused_ms: 0, done: [] } });
  assert.equal(reckon(b, 4 * MIN).left, 180);
});

test("before and after the service", () => {
  const before = reckon(booth({ at: { phase: "before", item_id: null, started_ms: 0, paused_at: null, paused_ms: 0, done: [] } }), 0);
  assert.deepEqual([before.now, before.next?.id], [null, 1]);
  const after = reckon(booth({ at: { phase: "ended", item_id: null, started_ms: 0, paused_at: null, paused_ms: 0, done: [] } }), 0);
  assert.equal(after.next, null);
});

test("words", () => {
  assert.deepEqual([minutes(220), minutes(4210), lateWords(10), lateWords(100), lateWords(-300)], ["3:40", "1:10:10", "On time", "2 min behind", "5 min ahead"]);
});

test("cues and riders", () => {
  const b = booth();
  const first = b.plan!.items[0]!;
  assert.equal(cueFor(b, first, "sound")?.text, "Host mic on");
  assert.equal(cueFor(b, first, "lights"), null);
  assert.deepEqual(ridingWith(b, first).map((i) => i.id), [2]);
});
