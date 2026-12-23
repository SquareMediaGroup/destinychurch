// Destiny One — ChurchSuite small groups ("Connect Groups"), pure mapping.
//
// The list is ChurchSuite's public embed feed: the same groups anyone can see
// on the church's ChurchSuite page. What the feed really holds (checked
// 2026-12-23) shapes this file:
//   - `location.type` is "online" on most groups only because that's the
//     default with no address, so it isn't trusted on its own;
//   - no group has a capacity set, so "4 spaces" only shows once one does;
//   - the day, time and place are often missing.

import type { D1ConnectGroup } from "@destiny/shared";

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === "object" ? (v as Obj) : {});
const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const int = (v: unknown): number | null => (v === null || v === undefined || v === "" || !Number.isSafeInteger(Number(v)) ? null : Number(v));
const on = (v: unknown) => v === true || v === 1 || v === "1";

const DAYS = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"];
const EVERY: Record<string, string> = { fortnightly: "every two weeks", monthly: "once a month" };

/** "19:30" → "7:30pm" */
export function clock12(time: string): string | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(time);
  if (!m) return null;
  const h = Number(m[1]);
  return `${h % 12 || 12}:${m[2]}${h < 12 ? "am" : "pm"}`;
}

function plain(html: string): string {
  return html
    .replace(/<br\s*\/?>|<\/p>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#0?39;|&rsquo;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function image(v: unknown): string | null {
  const images = obj(v);
  for (const size of ["md", "lg", "sm", "thumb"]) {
    const url = str(obj(images[size]).url) || str(images[size]);
    if (url.startsWith("https://")) return url;
  }
  return null;
}

export type Membership = { status: "active" | "pending"; id: number };

/** My live memberships, by group. Anything else (left, declined) isn't one. */
export function membershipsOf(raw: unknown[]): Map<number, Membership> {
  const out = new Map<number, Membership>();
  for (const r of raw.map(obj)) {
    const group = int(r.group_id);
    const id = int(r.id);
    const status = str(r.status);
    if (!group || !id || (status !== "active" && status !== "pending")) continue;
    if (out.get(group)?.status !== "active") out.set(group, { status, id });
  }
  return out;
}

export function toGroup(raw: unknown, mine: Membership["status"] | null): D1ConnectGroup | null {
  const r = obj(raw);
  const id = int(r.id);
  const name = str(r.name);
  if (!id || !name) return null;
  const location = obj(r.location);
  const place = str(location.name);
  const online = /\b(online|zoom|teams)\b/i.test(place) || (str(location.type) === "online" && str(location.url) !== "");
  const dayNo = int(r.day);
  const day = dayNo !== null ? (DAYS[dayNo % 7] ?? null) : null;
  const time = clock12(str(r.time));
  const every = EVERY[str(r.frequency).toLowerCase()];
  const hour = Number(str(r.time).split(":")[0]);
  const people = int(r.no_members);
  const capacity = int(r.signup_capacity);
  const spaces = capacity && people !== null ? Math.max(0, capacity - people) : null;
  const full = on(r.signup_full) || spaces === 0;
  const when = [day, time].filter(Boolean).join(", ");
  return {
    id,
    name,
    description: plain(str(r.description)) || null,
    when: when ? [when, every].filter(Boolean).join(", ") : null,
    timeOfDay: time ? (hour < 17 ? "daytime" : "evening") : null,
    area: online ? null : place || null,
    online,
    people,
    spaces,
    full,
    open: !full && (on(r.signup_enabled) || on(r.embed_signup)),
    imageUrl: image(r.images),
    mine,
  };
}

/** Mine first, then the ones taking people, then the rest, by name. */
export function sortGroups(groups: D1ConnectGroup[]): D1ConnectGroup[] {
  const rank = (g: D1ConnectGroup) => (g.mine ? 0 : g.open ? 1 : 2);
  return [...groups].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}

export function addressOf(raw: unknown): string | null {
  return str(obj(obj(raw).location).address) || null;
}
