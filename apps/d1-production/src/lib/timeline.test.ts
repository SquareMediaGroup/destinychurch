import assert from "node:assert/strict";
import { test } from "node:test";
import { reckon } from "./time.ts";
import { lookColour, timeline } from "./timeline.ts";
import type { Booth, Item } from "./types.ts";

const MIN = 60_000;
const item = (id: number, kind: string, mins: number, at: number): Item => ({ id, name: `Item ${id}`, kind, seconds: mins * 60, planned_ms: at * MIN, comment: "", people: [], notes: [], song_key: null, cue_kind: kind, cue: false, talk: false, after: false });
const cue = (text: string, fade: number | null = null) => ({ lights: { text, no_photos: false, fade } });
const booth = (started = 0): Booth => ({
  rev: 1, term: 1, go_locked_until: 0, undo: null, lengths: {}, talk_choice: {}, ready: {}, ready_for: null, rehearsal: false, checklists: {}, ticks: {}, reports: [], control: [], on_go: [], talk_timer: null, fired: [], follow: "off", tracks: "off", loudest: {}, sound_limit: null, patch: {}, scenes: {}, messages: [], call: null, photos_held: false, bsl: true, devices: [],
  cues: { standard: { song: cue("Worship"), mc: cue("Host", 3) }, this_plan: {}, look_colours: { host: 6 }, last_time: {} },
  plan: { id: 1, name: "S", date: "2027-01-03", people: {}, read_ms: 0, items: [item(1, "Song", 4, 0), item(2, "Song", 5, 4), item(3, "MC", 0.5, 9), item(4, "Other", 2, 9.5)] },
  at: { phase: "running", item_id: 2, started_ms: started, paused_at: null, paused_ms: 0, shift_ms: 0, done: [] },
});
const at = (b: Booth, t: number) => timeline(b, reckon(b, t), t, 20, 40);

test("segments touch, and short ones stay readable", () => {
  const { segments, width } = at(booth(), 0);
  assert.deepEqual(segments.map((s) => [s.x, s.w]), [[0, 80], [80, 100], [180, 40], [220, 40]]);
  assert.equal(width, 260);
});

test("a look carries on across items, and fades into the next", () => {
  const { looks } = at(booth(), 0);
  assert.deepEqual(looks.map((l) => [l.name, l.x, l.w, l.fade]), [["Worship", 0, 180, null], ["Host", 180, 40, 3], [null, 220, 40, null]]);
  assert.equal(looks[1]!.fadeW, 14);
});

test("now moves through its segment, and the segment stretches when it runs over", () => {
  assert.equal(at(booth(), 2.5 * MIN).head, 130);
  const over = at(booth(), 10 * MIN);
  assert.deepEqual([over.segments[1]!.w, over.head, over.segments[2]!.x], [200, 280, 280]);
});

test("a few seconds isn't worth a change of look", () => {
  const b = booth();
  b.plan!.items[2]!.seconds = 15;
  assert.deepEqual(at(b, 0).looks.map((l) => l.name), ["Worship", null]);
  b.cues.this_plan[3] = cue("Blackout");
  assert.deepEqual(at(b, 0).looks.map((l) => l.name), ["Worship", "Blackout", null]);
});

test("a picked colour wins", () => {
  assert.equal(lookColour(booth(), "HOST"), 6);
  assert.equal(lookColour(booth(), "Worship"), lookColour(booth(), " worship "));
});
