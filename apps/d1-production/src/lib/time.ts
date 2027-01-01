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

/** When an item should end by the plan. With no length, when the next one starts. */
const plannedEnd = (i: Item, next: Item | null) => (i.seconds === null && next ? next.planned_ms : i.planned_ms + (i.seconds ?? 0) * 1000);

/** Before the service really begins. As in model.rs: change both. */
const setUp = (i: Item) => {
  const starts = (s: string, ...w: string[]) => w.some((x) => s.toLowerCase().replaceAll("-", " ").startsWith(x));
  return starts(i.kind, "pre service", "countdown") || starts(i.name, "pre service", "countdown") || starts(i.cue_kind ?? "", "before the service", "countdown");
};

/** The first real item: after anything set-up, and after the last long gap before the talk. */
function opens(stops: Item[]): number {
  const talk = stops.findIndex((i) => i.talk);
  let from = 0;
  stops.slice(0, talk < 0 ? undefined : talk + 1).forEach((i, n) => {
    const before = stops[n - 1];
    if (before && !i.after && i.planned_ms - plannedEnd(before, null) >= 10 * 60_000) from = n;
  });
  return stops.findIndex((i, n) => n >= from && !setUp(i) && !i.after);
}

/** Where Go starts: the set-up item planned nearest to now, and never past the first real one. As in model.rs. */
function starting(stops: Item[], end: number, t: number): number {
  const first = stops[0];
  if (!first || t < first.planned_ms || t > end) return 0;
  const away = stops.map((i) => Math.abs(i.planned_ms - t));
  const near = away.indexOf(Math.min(...away));
  const opening = opens(stops);
  return opening >= 0 && opening < near ? opening : near;
}

export function reckon(b: Booth, t: number): Now {
  const shift = b.at.shift_ms;
  const stops = (b.plan?.items ?? []).filter((i) => !i.cue).map((i) => (shift ? { ...i, planned_ms: i.planned_ms + shift } : i));
  const before = stops.filter((i) => !i.after);
  const plannedFinish = before.length ? Math.max(...before.map((i) => plannedEnd(i, null))) : null;
  const running = b.at.phase === "running";
  const index = running ? stops.findIndex((i) => i.id === b.at.item_id) : -1;
  const from = b.at.phase === "before" ? starting(stops, plannedFinish ?? 0, t) : index + 1;
  const now = stops[index] ?? null;
  const next = b.at.phase === "ended" ? null : (stops[from] ?? null);
  const then = b.at.phase === "ended" ? null : (stops[from + 1] ?? null);
  if (!now) return { stops, index, now, next, then, left: null, late: 0, finish: plannedFinish, plannedFinish };

  const gone = (b.at.paused_at ?? t) - b.at.started_ms - b.at.paused_ms;
  const length = lengthOf(b, now);
  const left = length === null ? null : length - gone / 1000;
  // When this item should end, as things stand, against when the plan wanted it to.
  const ends = t + Math.max(0, (left ?? 0) * 1000);
  const late = Math.round((ends - plannedEnd(now, next)) / 1000);
  // A gap before the next item soaks up lateness, and is waited out when early.
  const gap = next ? Math.max(0, (next.planned_ms - plannedEnd(now, next)) / 1000) : 0;
  const carried = late > 0 ? Math.max(0, late - gap) : gap > 0 ? 0 : late;
  // A talk the Tech Lead has chosen to shorten wins back what it can.
  const saved = next?.talk && b.talk_choice[next.id] === "on_time" ? Math.max(0, (next.seconds ?? 0) - shortened(next, carried)) : 0;
  return { stops, index, now, next, then, left, late, finish: plannedFinish === null ? null : plannedFinish + (carried - saved) * 1000, plannedFinish };
}

/** A talk's length if it starts `late` seconds behind and must still end on time. Never under a minute, as in booth.rs. */
export function shortened(talk: Item, late: number): number {
  return Math.max(60, (talk.seconds ?? 0) - Math.max(0, late));
}

export function lateWords(late: number): string {
  // A plan for another day, started as if it were today.
  if (Math.abs(late) > 6 * 3600) return "Not today's times";
  if (Math.abs(late) < 30) return "On time";
  return `${roughly(Math.abs(late))} ${late > 0 ? "behind" : "ahead"}`;
}

/** A station's cue for an item: this plan's own, or the type's standard one. As in booth.rs. */
export function cueFor(b: Booth, item: Item | null, station: Station): Cue | null {
  if (!item) return null;
  const c = b.cues.this_plan[item.id]?.[station] ?? b.cues.standard[item.cue_kind.toLowerCase()]?.[station];
  return c && (c.text || c.no_photos) ? c : null;
}
export const ownCue = (b: Booth, item: Item, station: Station) => !!b.cues.this_plan[item.id]?.[station];

/** "Invite everyone to stand", 15 seconds: too short to change a look or a
 *  slide for. Unless somebody gave it a cue of its own, people stay as they are. */
export const stays = (b: Booth, item: Item, station: Station) => !!item.seconds && item.seconds < 30 && !ownCue(b, item, station);

/** Ready is asked for where being late shows: the start, videos, the sermon
 *  and the response. Not forty times a service. */
export function asksReady(b: Booth, n: Now): boolean {
  const i = n.next;
  return !!i && !i.after && (b.at.phase === "before" || i.talk || /video|film/i.test(i.kind) || /response|communion|baptis/i.test(i.name));
}
export const readyOf = (b: Booth, n: Now, s: Station) => (b.ready_for !== null && b.ready_for === n.next?.id ? b.ready[s] : undefined);

/** Today, in the church's time zone, as YYYY-MM-DD. */
export const today = (t: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" }).format(t);
export const ukDate = (d: string) => d.split("-").reverse().join("/");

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
