// The Lights timeline: every item is a segment, in order and touching. Widths
// follow time, but a 15 second item still gets room to be read and pressed.

import { cueFor, lengthOf, stays, type Now } from "./time.ts";
import type { Booth, Item } from "./types.ts";

export interface Segment {
  item: Item;
  x: number;
  w: number;
  seconds: number;
}
export interface Look {
  /** Null where no look has been chosen. */
  name: string | null;
  first: Item;
  x: number;
  w: number;
  /** Seconds to fade in from the look before. */
  fade: number | null;
  fadeW: number;
  colour: number;
}
export interface Timeline {
  segments: Segment[];
  looks: Look[];
  width: number;
  /** Where "now" is, or null when the service isn't running. */
  head: number | null;
}

/** None of them orange, green, amber or red: those only ever mean live, fine, soon and act. */
export const COLOURS = ["#c9ae8c", "#4a8fe0", "#c966b5", "#35b3b8", "#8d79dd", "#b8506a", "#7f93ab", "#8c6a52"];

/** A look keeps one colour all service: the one picked, or the next free one in the order looks appear. */
export function lookColour(b: Booth, look: string): number {
  const key = look.trim().toLowerCase();
  const picked = b.cues.look_colours[key];
  if (picked !== undefined) return picked;
  const names = [...new Set((b.plan?.items ?? []).map((i) => cueFor(b, i, "lights")?.text.trim().toLowerCase()).filter((x) => !!x))];
  const at = names.indexOf(key);
  return (at < 0 ? names.length : at) % COLOURS.length;
}

export function timeline(b: Booth, n: Now, t: number, perMinute: number, least: number): Timeline {
  const gone = n.now ? ((b.at.paused_at ?? t) - b.at.started_ms - b.at.paused_ms) / 1000 : 0;
  let x = 0;
  const segments = n.stops.map((item, i): Segment => {
    // The plan doesn't run to a clock: an item that runs over stretches until Go.
    const planned = lengthOf(b, item) ?? 60;
    const seconds = i === n.index ? Math.max(planned, gone) : planned;
    const s = { item, x, w: Math.max(least, (seconds / 60) * perMinute), seconds };
    x += s.w;
    return s;
  });
  const looks: Look[] = [];
  for (const s of segments) {
    const last = looks.at(-1);
    // Too short to change for: the look before carries on.
    if (last && stays(b, s.item, "lights")) {
      last.w += s.w;
      continue;
    }
    const cue = cueFor(b, s.item, "lights");
    const name = cue?.text || null;
    // The same look carried on is one block, not two.
    if (last && last.name?.toLowerCase() === name?.toLowerCase()) last.w += s.w;
    else looks.push({ name, first: s.item, x: s.x, w: s.w, fade: last && name ? (cue?.fade ?? null) : null, fadeW: 0, colour: name ? lookColour(b, name) : 0 });
  }
  for (const l of looks) if (l.fade) l.fadeW = Math.min(l.w, Math.max(14, (l.fade / 60) * perMinute));
  const on = segments[n.index];
  return { segments, looks, width: x, head: on ? on.x + on.w * Math.min(1, on.seconds ? gone / on.seconds : 0) : null };
}
