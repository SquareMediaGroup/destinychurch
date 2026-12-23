// Destiny One — ChurchSuite Planning → the app's service plan (pure; no network).
//
// churchsuite.server.ts fetches the raw records, servicePlans.server.ts decides
// who may see them and caches them, and this file turns them into what the app
// shows. Kept free of fetch so the unit tests can feed it plain objects
// (tests/unit/destiny-one-service-plan.spec.ts).
//
// Left out on purpose: chord charts and lyrics (`chart`), which our CCLI
// licence may not cover showing in the app, surnames, and the plan's custom questions.

import type { D1PlanItem, D1PlanSong, D1RecentSongs, D1ServicePlanSummary } from "@destiny/shared";

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === "object" ? (v as Obj) : {});
const num = (v: unknown): number | null => {
  const n = Number(v);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
};
const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

/** "10:30:00" → "10:30". Empty for anything that isn't a time. */
function hhmm(v: unknown): string {
  const m = /^(\d{2}):(\d{2})/.exec(str(v));
  return m ? `${m[1]}:${m[2]}` : "";
}

/** Comments and notes can come with tags from ChurchSuite's editor; the app shows plain text. */
export function plainText(v: unknown): string {
  return str(v)
    .replace(/<br\s*\/?>|<\/(p|div|li)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Published plans between two days (both included), soonest first. */
export function planSummaries(raw: unknown[], from: string, to: string): D1ServicePlanSummary[] {
  const out: D1ServicePlanSummary[] = [];
  for (const p of raw.map(obj)) {
    const id = num(p.id);
    const date = str(p.date).slice(0, 10);
    if (!id || str(p.status) !== "published" || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date < from || date > to) continue;
    out.push({ id, name: str(p.name) || "Service plan", date, time: hhmm(p.time) });
  }
  return out.sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`) || a.id - b.id);
}

export interface Arrangement {
  artist: string | null;
  key: string | null;
  tempo: number | null;
  meter: string | null;
  spotifyUrl: string | null;
}

const keyName = (key: unknown, scale: unknown) => (str(key) ? `${str(key)}${str(scale) === "minor" ? "m" : ""}` : null);

/** Only a real Spotify link is passed on: the app opens whatever it's given. */
function spotifyLink(v: unknown): string | null {
  try {
    const url = new URL(str(v));
    return url.protocol === "https:" && url.hostname === "open.spotify.com" ? url.toString() : null;
  } catch {
    return null;
  }
}

export function toArrangement(raw: unknown): Arrangement {
  const a = obj(raw);
  const spotify = obj(a.spotify);
  const names = Array.isArray(spotify.artist_names) ? spotify.artist_names.map(str).filter(Boolean) : [];
  return {
    artist: str(a.artist) || names.join(", ") || null,
    key: keyName(a.key, a.scale),
    tempo: num(a.tempo),
    meter: str(a.meter) || null,
    spotifyUrl: spotifyLink(spotify.url),
  };
}

const inOrder = (raw: unknown[]): Obj[] => raw.map(obj).sort((a, b) => (num(a.order) ?? 0) - (num(b.order) ?? 0));

/** The arrangements a plan's songs point at, to look up. */
export function arrangementIds(items: unknown[]): number[] {
  return [...new Set(items.map((i) => (str(obj(i).type) === "song" ? num(obj(i).arrangement_id) : null)).filter((n): n is number => n !== null))];
}

/** Items in running order. `myTeams` are lower-cased role, rota and ministry names (rota.ts servingDays). */
export function planItems(raw: unknown[], arrangements: Map<number, Arrangement>, myTeams: Set<string>): D1PlanItem[] {
  const out: D1PlanItem[] = [];
  for (const i of inOrder(raw)) {
    const id = num(i.id);
    if (!id) continue;
    let song: D1PlanSong | null = null;
    if (str(i.type) === "song") {
      const a = arrangements.get(num(i.arrangement_id) ?? 0);
      const s = obj(i.settings);
      // The plan's own key and tempo win: they're what's being played this week.
      song = {
        artist: a?.artist ?? null,
        key: keyName(s.key, s.scale) ?? a?.key ?? null,
        tempo: num(s.tempo) ?? a?.tempo ?? null,
        meter: str(s.meter) || (a?.meter ?? null),
        spotifyUrl: a?.spotifyUrl ?? null,
      };
    }
    const seconds = num(i.duration);
    out.push({
      id,
      name: str(i.name) || (song ? "Song" : "Item"),
      time: hhmm(i.time_start),
      minutes: seconds ? Math.max(1, Math.round(seconds / 60)) : null,
      comment: plainText(i.comment) || null,
      people: [...new Set((Array.isArray(i.people) ? i.people : []).map((p) => str(obj(p).first_name)).filter(Boolean))],
      notes: (Array.isArray(i.notes) ? i.notes : [])
        .map(obj)
        .map((n) => ({ team: str(n.name), note: plainText(n.note), mine: myTeams.has(norm(str(n.name))) }))
        .filter((n) => n.note),
      song,
    });
  }
  return out;
}

/** Whether a plan's service is over: an earlier day, or today at least two hours after it started. `now` is HH:MM, UK time. */
export function isOver(plan: Pick<D1ServicePlanSummary, "date" | "time">, today: string, now: string): boolean {
  if (plan.date !== today) return plan.date < today;
  if (!plan.time) return false;
  const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  return mins(now) >= mins(plan.time) + 120;
}

/** The songs on a plan, for everyone: name, artist and Spotify link only. */
export function planSongs(raw: unknown[], arrangements: Map<number, Arrangement>): D1RecentSongs["songs"] {
  const seen = new Set<string>();
  const out: D1RecentSongs["songs"] = [];
  for (const i of inOrder(raw)) {
    const name = str(i.name);
    if (str(i.type) !== "song" || !name || seen.has(norm(name))) continue;
    seen.add(norm(name));
    const a = arrangements.get(num(i.arrangement_id) ?? 0);
    out.push({ name, artist: a?.artist ?? null, spotifyUrl: a?.spotifyUrl ?? null });
  }
  return out;
}
