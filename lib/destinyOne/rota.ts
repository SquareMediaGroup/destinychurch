// Destiny One — ChurchSuite rotas → "You're serving today" (pure; no network).
//
// churchsuite.server.ts getRotaWeek() fetches the raw records; this file turns
// them into the signed-in person's slots that have a checklist, and who else
// is serving alongside them. Kept free of fetch and Supabase so the unit tests
// can feed it plain objects (tests/unit/d1-rota.spec.ts).
//
// Matching: a checklist's rota_match names (set in admin, case-insensitive)
// are compared with the serving's role names first, then the rota's name, then
// the ministry's. So a "Tech Team" ministry with roles "Sound" and "Lights"
// maps each person to their own checklist, while a ministry called "Tots"
// with no roles maps everyone on it to the Tots checklist.

import type { D1Away, D1ServingDate, D1ServingSlot, D1ServingWith } from "@destiny/shared";

export interface RotaWeekRaw {
  dates: unknown[];
  servings: unknown[];
  rotas: unknown[];
  ministries: unknown[];
  roles: unknown[];
}

export interface ChecklistMatcher {
  slug: string;
  name: string;
  teamName: string;
  rotaMatch: string[];
}

export interface RotaPerson {
  contactId: number | null;
  childId: number | null;
}

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === "object" ? (v as Obj) : {});
const num = (v: unknown): number | null => {
  const n = Number(v);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
};
const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

const LONDON = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" });

/** YYYY-MM-DD in Europe/London. */
export function londonDate(at: Date | string | number): string {
  return LONDON.format(new Date(at));
}

interface Serving {
  dateId: number;
  rotaId: number;
  personType: string;
  personId: number;
  firstName: string;
  roleIds: number[];
}

function servingsOf(raw: RotaWeekRaw): Serving[] {
  const out: Serving[] = [];
  for (const r of raw.servings.map(obj)) {
    if (str(r.status) === "declined") continue;
    const person = obj(r.person);
    const dateId = num(r.date_id);
    const rotaId = num(r.rota_id);
    const personId = num(person.id);
    if (!dateId || !rotaId || !personId) continue;
    out.push({
      dateId,
      rotaId,
      personType: str(person.type),
      personId,
      firstName: str(person.first_name),
      roleIds: Array.isArray(r.role_ids) ? r.role_ids.map(num).filter((n): n is number => n !== null) : [],
    });
  }
  return out;
}

function lookups(raw: RotaWeekRaw) {
  const dates = new Map<number, string>();
  for (const d of raw.dates.map(obj)) {
    const id = num(d.id);
    const at = str(d.serving_at);
    if (id && at && !Number.isNaN(Date.parse(at))) dates.set(id, new Date(at).toISOString());
  }
  const rotas = new Map<number, { name: string; ministryId: number | null }>();
  for (const r of raw.rotas.map(obj)) {
    const id = num(r.id);
    if (id) rotas.set(id, { name: str(r.name), ministryId: num(r.ministry_id) });
  }
  const ministries = new Map<number, string>();
  for (const m of raw.ministries.map(obj)) {
    const id = num(m.id);
    if (id) ministries.set(id, str(m.name));
  }
  const roles = new Map<number, string>();
  for (const r of raw.roles.map(obj)) {
    const id = num(r.id);
    if (id) roles.set(id, str(r.name));
  }
  return { dates, rotas, ministries, roles };
}

type Lookups = ReturnType<typeof lookups>;

function roleNames(s: Serving, l: Lookups): string[] {
  return s.roleIds.map((id) => l.roles.get(id) ?? "").filter(Boolean);
}

/**
 * The days I'm serving (whether or not there's a checklist for it), each with
 * the names of what I'm on: roles, rota and ministry, lower-cased. Decides who
 * can open a day's service plan, and which team notes on it are theirs.
 */
export function servingDays(raw: RotaWeekRaw, me: RotaPerson): Map<string, Set<string>> {
  const days = new Map<string, Set<string>>();
  if (!me.contactId && !me.childId) return days;
  const l = lookups(raw);
  for (const s of servingsOf(raw)) {
    const at = l.dates.get(s.dateId);
    if (!at || !isMe(s, me)) continue;
    const day = londonDate(at);
    const names = days.get(day) ?? new Set<string>();
    const rota = l.rotas.get(s.rotaId);
    for (const n of [...roleNames(s, l), rota?.name ?? "", rota?.ministryId ? (l.ministries.get(rota.ministryId) ?? "") : ""]) if (n) names.add(norm(n));
    days.set(day, names);
  }
  return days;
}

/** The checklist a serving belongs to, if any: role names, then rota name, then ministry name. */
export function matchChecklist<T extends Pick<ChecklistMatcher, "rotaMatch">>(names: { roles: string[]; rota: string; ministry: string }, checklists: T[]): T | null {
  const tiers = [names.roles, [names.rota], [names.ministry]];
  for (const tier of tiers) {
    const wanted = new Set(tier.filter(Boolean).map(norm));
    if (!wanted.size) continue;
    const hit = checklists.find((c) => c.rotaMatch.some((m) => wanted.has(norm(m))));
    if (hit) return hit;
  }
  return null;
}

function checklistFor(s: Serving, l: Lookups, checklists: ChecklistMatcher[]): ChecklistMatcher | null {
  const rota = l.rotas.get(s.rotaId);
  return matchChecklist(
    { roles: roleNames(s, l), rota: rota?.name ?? "", ministry: rota?.ministryId ? (l.ministries.get(rota.ministryId) ?? "") : "" },
    checklists,
  );
}

const isMe = (s: Serving, me: RotaPerson) =>
  (s.personType === "addressbook_contact" && me.contactId === s.personId) || (s.personType === "children_child" && me.childId === s.personId);

const MAX_WITH = 12;

function withOn(dateId: number, servings: Serving[], l: Lookups, me: RotaPerson): D1ServingWith[] {
  const seen = new Set<string>();
  const out: D1ServingWith[] = [];
  for (const s of servings) {
    if (s.dateId !== dateId || isMe(s, me) || !s.firstName) continue;
    const key = `${s.personType}:${s.personId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ firstName: s.firstName, role: roleNames(s, l)[0] ?? null });
  }
  return out.sort((a, b) => a.firstName.localeCompare(b.firstName)).slice(0, MAX_WITH);
}

/** My slots with a checklist, soonest first, one per checklist per day. Past days are left out. */
export function slotsFor(raw: RotaWeekRaw, me: RotaPerson, checklists: ChecklistMatcher[], today: string): D1ServingSlot[] {
  if (!me.contactId && !me.childId) return [];
  const l = lookups(raw);
  const servings = servingsOf(raw);
  const slots = new Map<string, D1ServingSlot>();
  for (const s of servings) {
    if (!isMe(s, me)) continue;
    const startsAt = l.dates.get(s.dateId);
    if (!startsAt) continue;
    const serviceDate = londonDate(startsAt);
    if (serviceDate < today) continue;
    const c = checklistFor(s, l, checklists);
    if (!c) continue;
    const key = `${c.slug}:${serviceDate}`;
    if (slots.has(key)) continue;
    slots.set(key, {
      checklistSlug: c.slug,
      checklistName: c.name,
      teamName: c.teamName,
      startsAt,
      serviceDate,
      role: roleNames(s, l)[0] ?? null,
      with: withOn(s.dateId, servings, l, me),
    });
  }
  return [...slots.values()].sort((a, b) => a.startsAt.localeCompare(b.startsAt) || a.checklistName.localeCompare(b.checklistName));
}

/**
 * First names to fill "Serving with you" for a checklist on a day: my own
 * slot's team when I'm on the rota for it, else everyone whose serving that
 * day maps to this checklist.
 */
export function servingWithFor(raw: RotaWeekRaw, me: RotaPerson, checklist: ChecklistMatcher, serviceDate: string, all: ChecklistMatcher[]): string[] {
  const mine = slotsFor(raw, me, all, serviceDate).find((s) => s.checklistSlug === checklist.slug && s.serviceDate === serviceDate);
  if (mine) return mine.with.map((w) => w.firstName);
  const l = lookups(raw);
  const names = new Set<string>();
  for (const s of servingsOf(raw)) {
    const at = l.dates.get(s.dateId);
    if (!at || londonDate(at) !== serviceDate || isMe(s, me) || !s.firstName) continue;
    if (checklistFor(s, l, all)?.slug === checklist.slug) names.add(s.firstName);
  }
  return [...names].sort((a, b) => a.localeCompare(b)).slice(0, MAX_WITH);
}

// ── My serving: every date I'm on, and dates away ───────────────────────────

/** Every date I'm on the rota from `today`, soonest first, one per team per day. With or without a checklist. */
export function datesFor(raw: RotaWeekRaw, me: RotaPerson, today: string): D1ServingDate[] {
  if (!me.contactId && !me.childId) return [];
  const l = lookups(raw);
  const out = new Map<string, D1ServingDate>();
  for (const s of servingsOf(raw)) {
    const startsAt = l.dates.get(s.dateId);
    if (!startsAt || !isMe(s, me)) continue;
    const date = londonDate(startsAt);
    if (date < today) continue;
    const rota = l.rotas.get(s.rotaId);
    const team = (rota?.ministryId ? l.ministries.get(rota.ministryId) : "") || rota?.name || "Serving";
    const role = roleNames(s, l)[0] ?? null;
    const key = `${date}:${team}:${role ?? ""}`;
    if (!out.has(key)) out.set(key, { date, startsAt, team, role });
  }
  return [...out.values()].sort((a, b) => a.startsAt.localeCompare(b.startsAt) || a.team.localeCompare(b.team));
}

const LONDON_TIME = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });

/** The UTC instant when UK clocks read this day and time (HH:MM:SS), summer time included. */
export function londonInstant(day: string, time: string): string {
  const naive = Date.parse(`${day}T${time}Z`);
  for (const ahead of [3_600_000, 0]) {
    const at = naive - ahead;
    if (londonDate(at) === day && LONDON_TIME.format(at) === time) return new Date(at).toISOString().replace(".000Z", "Z");
  }
  return new Date(naive).toISOString().replace(".000Z", "Z");
}

/** Dates away that aren't over, soonest first. Part days count as the whole day. */
export function awayFrom(raw: unknown[], today: string): D1Away[] {
  const out: D1Away[] = [];
  for (const r of raw.map(obj)) {
    const id = num(r.id);
    const starts = str(r.starts_at);
    const ends = str(r.ends_at) || starts;
    if (!id || Number.isNaN(Date.parse(starts)) || Number.isNaN(Date.parse(ends))) continue;
    const to = londonDate(ends);
    if (to < today) continue;
    out.push({ id, from: londonDate(starts), to, note: str(r.description) || null });
  }
  return out.sort((a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to));
}

/** The dates I'm already on the rota inside a stretch away. */
export function clashesWith<T extends { date: string }>(dates: T[], away: { from: string; to: string }): T[] {
  return dates.filter((d) => d.date >= away.from && d.date <= away.to);
}
