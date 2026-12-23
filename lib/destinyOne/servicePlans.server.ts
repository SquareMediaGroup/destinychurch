// Destiny One — service plans from ChurchSuite Planning (read-only).
//
//   GET /one/checklists           `plans`: the plans for the days I'm on the rota this week
//   GET /one/service-plans/<id>   one plan's running order, only if I'm on the rota that day
//   GET /one/songs                the songs from the last service, for everyone
//
// Planning has its own token (churchsuite.server.ts moduleToken), so if the
// account or OAuth App doesn't have it, plans and songs are simply not shown
// and the rest of the Church tab carries on.

import "server-only";
import type { D1RecentSongs, D1ServicePlan, D1ServicePlanSummary } from "@destiny/shared";
import type { Caller } from "@/lib/destinyOne/auth.server";
import { addDays, me, rotaWeek } from "@/lib/destinyOne/checklists.server";
import { ChurchSuiteUnavailable, churchSuiteConfigured, getPlanItems, getPlans, getSongArrangement } from "@/lib/destinyOne/churchsuite.server";
import { OneError } from "@/lib/destinyOne/http";
import { londonDate, servingDays } from "@/lib/destinyOne/rota";
import { arrangementIds, isOver, planItems, planSongs, planSummaries, toArrangement, type Arrangement } from "@/lib/destinyOne/servicePlan";

const PLAN_TTL_MS = 5 * 60 * 1000; // short: plans change right up to the service
const FAIL_TTL_MS = 60 * 1000;
const SONG_TTL_MS = 6 * 60 * 60 * 1000;
const MAX_CACHED = 300;

// ── Shared reads: ChurchSuite is asked once, not once per person ────────────

interface Held {
  until: number;
  value: Promise<unknown>;
}
const cache = new Map<string, Held>();

/** Remembers the promise, so people opening the tab together share one request. Failures are kept for a minute. */
function shared<T>(key: string, ttl: number, load: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const hit = cache.get(key);
  if (hit && hit.until > now) return hit.value as Promise<T>;
  if (cache.size >= MAX_CACHED) {
    for (const [k, h] of cache) if (h.until <= now) cache.delete(k);
    if (cache.size >= MAX_CACHED) cache.clear();
  }
  const value = load();
  const held: Held = { until: now + ttl, value };
  cache.set(key, held);
  value.catch(() => {
    held.until = Math.min(held.until, Date.now() + FAIL_TTL_MS);
  });
  return value;
}

const plansBetween = (from: string, to: string) =>
  shared(`plans:${from}:${to}`, PLAN_TTL_MS, async () => planSummaries(await getPlans(from, to), from, to));

const itemsOf = (planId: number) => shared(`items:${planId}`, PLAN_TTL_MS, () => getPlanItems(planId));

/** Artist, key and Spotify link for a plan's songs. A song that can't be looked up just shows its name. */
async function arrangementsFor(items: unknown[]): Promise<Map<number, Arrangement>> {
  const out = new Map<number, Arrangement>();
  await Promise.all(
    arrangementIds(items).map(async (id) => {
      try {
        const raw = await shared(`song:${id}`, SONG_TTL_MS, () => getSongArrangement(id));
        if (raw) out.set(id, toArrangement(raw));
      } catch (err) {
        if (!(err instanceof ChurchSuiteUnavailable)) throw err;
      }
    }),
  );
  return out;
}

// ── App reads ───────────────────────────────────────────────────────────────

/** This week's plans for the days I'm serving. Empty (never an error) when Planning or the rota can't be read. */
export async function plansFor(caller: Caller): Promise<D1ServicePlanSummary[]> {
  if (!churchSuiteConfigured()) return [];
  const today = londonDate(Date.now());
  const raw = await rotaWeek(today);
  const days = raw ? servingDays(raw, me(caller)) : new Map<string, Set<string>>();
  if (!days.size) return [];
  try {
    return (await plansBetween(today, addDays(today, 6))).filter((p) => days.has(p.date));
  } catch (err) {
    if (!(err instanceof ChurchSuiteUnavailable)) throw err;
    console.warn("⚠️ Destiny One service plans: ChurchSuite Planning unavailable, hiding plans:", err.message);
    return [];
  }
}

export async function servicePlan(caller: Caller, id: number): Promise<D1ServicePlan> {
  // The same answer whether it doesn't exist, is a draft, or isn't theirs to see.
  const missing = () => new OneError("not_found", "This plan is for people serving that day. If that's you, check you're on the rota in ChurchSuite.");
  if (!churchSuiteConfigured()) throw missing();
  const today = londonDate(Date.now());
  const raw = await rotaWeek(today);
  if (!raw) throw new OneError("unavailable", "We can't reach ChurchSuite right now. Please try again in a minute.");
  const days = servingDays(raw, me(caller));
  try {
    const plan = (await plansBetween(today, addDays(today, 6))).find((p) => p.id === id);
    const myTeams = plan && days.get(plan.date);
    if (!plan || !myTeams) throw missing();
    const items = await itemsOf(id);
    return { ...plan, items: planItems(items, await arrangementsFor(items), myTeams) };
  } catch (err) {
    if (!(err instanceof ChurchSuiteUnavailable)) throw err;
    console.warn("⚠️ Destiny One service plans: couldn't load a plan:", err.message);
    throw new OneError("unavailable", "We can't load the service plan right now. Please try again in a minute.");
  }
}

/** The songs from the most recent past service with any, within a week. Never before a service is over, so it isn't given away. */
export async function recentSongs(): Promise<D1RecentSongs> {
  const none: D1RecentSongs = { date: null, songs: [] };
  if (!churchSuiteConfigured()) return none;
  const today = londonDate(Date.now());
  const now = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date());
  try {
    const past = (await plansBetween(addDays(today, -7), today)).filter((p) => isOver(p, today, now)).reverse();
    for (const plan of past) {
      const items = await itemsOf(plan.id);
      const songs = planSongs(items, await arrangementsFor(items));
      if (songs.length) return { date: plan.date, songs };
    }
    return none;
  } catch (err) {
    if (!(err instanceof ChurchSuiteUnavailable)) throw err;
    console.warn("⚠️ Destiny One songs: ChurchSuite Planning unavailable:", err.message);
    return none;
  }
}
