import assert from "node:assert/strict";
import { test } from "node:test";
import { cueFor, lateWords, minutes, reckon, ridingWith } from "./time.ts";
import type { Booth, Item } from "./types.ts";

const MIN = 60_000;
const item = (id: number, mins: number | null, at: number, more: Partial<Item> = {}): Item => ({ id, name: `Item ${id}`, kind: "MC", seconds: mins === null ? null : mins * 60, planned_ms: at * MIN, comment: "", people: [], notes: [], song_key: null, cue_kind: "MC", cue: mins === null, talk: false, after: false, ...more });
const booth = (more: Partial<Booth> = {}): Booth => ({
  rev: 1, term: 1, go_locked_until: 0, undo: null, lengths: {}, talk_choice: {}, ready: {}, ready_for: null, rehearsal: false, checklists: {}, ticks: {}, reports: [], control: [], on_go: [], talk_timer: null, fired: [], follow: "off", tracks: "off", loudest: {}, sound_limit: null, patch: {}, scenes: {}, messages: [], call: null, photos_held: false, bsl: true, devices: [],
  cues: { standard: { mc: { sound: { text: "Host mic on", no_photos: false, fade: null } } }, this_plan: {}, look_colours: {}, last_time: {} },
  plan: { id: 1, name: "Sunday", date: "2027-01-03", people: {}, read_ms: 0, items: [item(1, 5, 0), item(2, null, 5), item(3, 30, 5, { talk: true }), item(4, 2, 35)] },
  at: { phase: "running", item_id: 1, started_ms: 0, paused_at: null, paused_ms: 0, shift_ms: 0, done: [] },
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
  const b = booth({ lengths: { 3: 26 * 60 }, at: { phase: "running", item_id: 3, started_ms: 9 * MIN, paused_at: null, paused_ms: 0, shift_ms: 0, done: [] } });
  assert.equal(reckon(b, 10 * MIN).late, 0);
});

test("a paused clock stands still", () => {
  const b = booth({ at: { phase: "running", item_id: 1, started_ms: 0, paused_at: 2 * MIN, paused_ms: 0, shift_ms: 0, done: [] } });
  assert.equal(reckon(b, 4 * MIN).left, 180);
});

test("a gap soaks up lateness, and packing up isn't the finish", () => {
  const items = [item(1, 15, 0), item(2, 30, 30), item(3, 5, 60), item(4, 25, 65, { after: true })];
  const b = booth({ plan: { ...booth().plan!, items } });
  const over = reckon(b, 20 * MIN);
  assert.deepEqual([over.late, over.finish, over.plannedFinish], [300, 65 * MIN, 65 * MIN]);
  assert.equal(reckon(b, 40 * MIN).finish, 75 * MIN);
});

test("Go starts near the time of day, not with set-up, and holds at the first real item", () => {
  const items = [item(1, 60, 0), item(2, 5, 145), item(3, 5, 150), item(4, 30, 155)];
  const b = booth({ plan: { ...booth().plan!, items }, at: { phase: "before", item_id: null, started_ms: 0, paused_at: null, paused_ms: 0, shift_ms: 0, done: [] } });
  assert.deepEqual([-10, 20, 144, 149, 400].map((m) => reckon(b, m * MIN).next?.id), [1, 1, 2, 2, 1]);
});

test("before and after the service", () => {
  const before = reckon(booth({ at: { phase: "before", item_id: null, started_ms: 0, paused_at: null, paused_ms: 0, shift_ms: 0, done: [] } }), 0);
  assert.deepEqual([before.now, before.next?.id], [null, 1]);
  const after = reckon(booth({ at: { phase: "ended", item_id: null, started_ms: 0, paused_at: null, paused_ms: 0, shift_ms: 0, done: [] } }), 0);
  assert.equal(after.next, null);
});

test("an old plan counts from when it was started", () => {
  const day = 24 * 60 * MIN;
  const b = booth({ at: { phase: "running", item_id: 1, started_ms: 12 * day, paused_at: null, paused_ms: 0, shift_ms: 12 * day, done: [] } });
  const r = reckon(b, 12 * day + 2 * MIN);
  assert.deepEqual([r.late, r.finish], [0, 12 * day + 37 * MIN]);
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

test("a service that starts late still starts at its start", () => {
  const items = [item(1, 15, 0, { kind: "Pre-service" }), item(2, 5, 25, { name: "Countdown", kind: "Video" }), item(3, 5, 30), item(4, 5, 35), item(5, 30, 40, { talk: true })];
  const b = booth({ plan: { ...booth().plan!, items }, at: { phase: "before", item_id: null, started_ms: 0, paused_at: null, paused_ms: 0, shift_ms: 0, done: [] } });
  assert.deepEqual([2, 24, 29, 36, 50].map((m) => reckon(b, m * MIN).next?.id), [1, 2, 3, 3, 3]);
});

test("another day's plan isn't 27,000 minutes behind", () => {
  assert.equal(lateWords(27_764 * 60), "Not today's times");
  assert.equal(lateWords(90 * 60), "90 min behind");
});
