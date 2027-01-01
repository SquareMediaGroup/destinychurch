// Where the service is against the plan. Everything here is worked out from
// the shared copy and the clock's time, so every computer shows the same.

import type { Booth, Cue, Item, Station } from "./types.ts";

const LONDON = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const LONDON_SECONDS = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });

export const clock = (ms: number) => LONDON.format(ms);
export const clockSeconds = (ms: number) => LONDON_SECONDS.format(ms);

/** 220 → "3:40", 4210 → "1:10:10" */
export function minutes(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const two = (n: number) => String(n).padStart(2, "0");
  return s >= 3600 ? `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`;
}

/** 95 → "2 min", 40 → "40 s" */
export function roughly(seconds: number): string {
  return seconds < 60 ? `${Math.round(seconds)} s` : `${Math.round(seconds / 60)} min`;
}

export interface Now {
  stops: Item[];
  /** Position of the current item among the stops, or -1. */
  index: number;
  now: Item | null;
  next: Item | null;
  then: Item | null;
  /** Seconds left on the current item, below zero when over. Null with no length. */
  left: number | null;
  /** Seconds behind the plan, below zero when ahead. */
  late: number;
  finish: number | null;
  plannedFinish: number | null;
}

export const lengthOf = (b: Booth, i: Item): number | null => b.lengths[i.id] ?? i.seconds;

export function reckon(b: Booth, t: number): Now {
  const stops = (b.plan?.items ?? []).filter((i) => !i.cue);
  const index = b.at.phase === "running" ? stops.findIndex((i) => i.id === b.at.item_id) : -1;
  const now = stops[index] ?? null;
  const next = b.at.phase === "ended" ? null : (stops[index + 1] ?? null);
  const then = b.at.phase === "ended" ? null : (stops[index + 2] ?? null);
  const last = stops.at(-1);
  const plannedFinish = last ? last.planned_ms + (last.seconds ?? 0) * 1000 : null;
  if (!now) return { stops, index, now, next, then, left: null, late: 0, finish: plannedFinish, plannedFinish };

  const gone = (b.at.paused_at ?? t) - b.at.started_ms - b.at.paused_ms;
  const length = lengthOf(b, now);
  const left = length === null ? null : length - gone / 1000;
  // When this item should end, as things stand, against when the plan wanted it to.
  const ends = t + Math.max(0, (left ?? 0) * 1000);
  const planned = next ? next.planned_ms : (plannedFinish ?? ends);
  const late = Math.round((ends - planned) / 1000);
  // A talk the Tech Lead has chosen to shorten wins back what it can.
  const saved = next?.talk && b.talk_choice[next.id] === "on_time" ? Math.max(0, (next.seconds ?? 0) - shortened(next, late)) : 0;
  return { stops, index, now, next, then, left, late, finish: plannedFinish === null ? null : plannedFinish + (late - saved) * 1000, plannedFinish };
}

/** A talk's length if it starts `late` seconds behind and must still end on time. Never under a minute, as in booth.rs. */
export function shortened(talk: Item, late: number): number {
  return Math.max(60, (talk.seconds ?? 0) - Math.max(0, late));
}

export function lateWords(late: number): string {
  if (Math.abs(late) < 30) return "On time";
  return `${roughly(Math.abs(late))} ${late > 0 ? "behind" : "ahead"}`;
}

/** A station's cue for an item: this plan's own, or the type's standard one. As in booth.rs. */
export function cueFor(b: Booth, item: Item | null, station: Station): Cue | null {
  if (!item) return null;
  const c = b.cues.this_plan[item.id]?.[station] ?? b.cues.standard[item.kind.toLowerCase()]?.[station];
  return c && (c.text || c.no_photos) ? c : null;
}
export const ownCue = (b: Booth, item: Item, station: Station) => !!b.cues.this_plan[item.id]?.[station];

/** The cues that ride along with an item, until the next one Go stops on. */
export function ridingWith(b: Booth, item: Item): Item[] {
  const all = b.plan?.items ?? [];
  const from = all.findIndex((i) => i.id === item.id) + 1;
  const to = all.findIndex((i, n) => n >= from && !i.cue);
  return all.slice(from, to < 0 ? undefined : to);
}

const NOTE_NAMES: Record<Station, string[]> = {
  lead: ["tech lead", "production"],
  sound: ["sound", "audio"],
  screen: ["screen", "screens", "propresenter", "slides"],
  cameras: ["camera", "cameras", "live stream", "livestream"],
  lights: ["lights", "lighting"],
  photography: ["photography", "photos"],
};
/** What ChurchSuite says to this team about an item, if the plan has notes by team. */
export function noteFor(item: Item, station: Station): string | null {
  return item.notes.find(([team]) => NOTE_NAMES[station].includes(team.trim().toLowerCase()))?.[1] ?? null;
}
