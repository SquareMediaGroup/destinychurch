// Destiny One — My serving: my rota for the next six months, and dates away.
//
//   GET    /one/serving            my dates, my dates away, and whether they can be saved
//   POST   /one/serving/away       save a day or a range away
//   DELETE /one/serving/away/<id>  remove one of mine
//
// Dates away live in ChurchSuite (Rotas > Unavailability), so rota leaders see
// them where they plan. Saving needs `rotas.write` on the OAuth App, asked for
// with a token of its own; without it the app shows the dates but can't save.
// Saving never takes someone off a rota: the app says so, and shows the dates
// that clash.

import "server-only";
import type { D1AwayInput, D1AwayResult, D1MyServing, D1ServingDate } from "@destiny/shared";
import type { Caller } from "@/lib/destinyOne/auth.server";
import { addDays, me } from "@/lib/destinyOne/checklists.server";
import {
  ChurchSuiteRejected,
  ChurchSuiteUnavailable,
  addUnavailability,
  canWriteRotas,
  churchSuiteConfigured,
  deleteUnavailability,
  getMyServings,
  getRotaDates,
  getUnavailability,
} from "@/lib/destinyOne/churchsuite.server";
import { OneError } from "@/lib/destinyOne/http";
import { awayFrom, clashesWith, datesFor, londonDate, londonInstant } from "@/lib/destinyOne/rota";
import { shared } from "@/lib/destinyOne/sharedCache";

const DAYS_AHEAD = 183;
/** How far ahead dates away can go. */
const MAX_AHEAD = 550;
const ROTA_TTL_MS = 10 * 60 * 1000;
const WRITE_TTL_MS = 10 * 60 * 1000;
const DOWN = "We can't reach ChurchSuite right now. Please try again in a minute.";

const orNull = <T>(work: Promise<T>): Promise<T | null> =>
  work.catch((err) => {
    if (!(err instanceof ChurchSuiteUnavailable)) throw err;
    console.warn("⚠️ Destiny One My serving: ChurchSuite unavailable:", err.message);
    return null;
  });

async function myDates(caller: Caller, today: string): Promise<D1ServingDate[]> {
  const to = addDays(today, DAYS_AHEAD);
  const [rota, servings] = await Promise.all([shared(`rota-dates:${today}`, ROTA_TTL_MS, () => getRotaDates(today, to)), getMyServings(me(caller))]);
  return datesFor({ ...rota, servings }, me(caller), today);
}

export async function myServing(caller: Caller): Promise<D1MyServing> {
  if (!churchSuiteConfigured()) return { dates: null, away: null, canSaveAway: false };
  const person = me(caller);
  if (!person.contactId && !person.childId) return { dates: [], away: [], canSaveAway: false };
  const today = londonDate(Date.now());
  const [dates, away, canSaveAway] = await Promise.all([
    orNull(myDates(caller, today)),
    orNull(getUnavailability(person, addDays(today, -1)).then((raw) => awayFrom(raw, today))),
    shared("rotas-write", WRITE_TTL_MS, canWriteRotas),
  ]);
  return { dates, away, canSaveAway };
}

export async function addAway(caller: Caller, input: D1AwayInput): Promise<D1AwayResult> {
  const today = londonDate(Date.now());
  if (input.from < today) throw new OneError("invalid", "Dates away can't start in the past.");
  if (input.to > addDays(today, MAX_AHEAD)) throw new OneError("invalid", "That's too far ahead. Choose a date within the next 18 months.");
  const { contactId, childId } = me(caller);
  if (!contactId && !childId) throw new OneError("forbidden", "Your account isn't linked to ChurchSuite yet. Please tell your team leader you're away.");
  const person = contactId ? ({ type: "addressbook_contact", id: contactId } as const) : ({ type: "children_child", id: childId! } as const);
  try {
    // Already saved (a second tap, or a retry after a lost reply): don't add it twice.
    const held = awayFrom(await getUnavailability({ contactId, childId }, addDays(today, -1)), today).find((a) => a.from === input.from && a.to === input.to);
    const away =
      held ??
      awayFrom([await addUnavailability(person, londonInstant(input.from, "00:00:00"), londonInstant(input.to, "23:59:59"), input.note?.trim() || null)], today)[0];
    if (!away) throw new ChurchSuiteUnavailable("ChurchSuite saved a date away but returned no record.");
    const dates = (await orNull(myDates(caller, today))) ?? [];
    return { away, clashes: clashesWith(dates, away) };
  } catch (err) {
    throw writeError(err);
  }
}

export async function removeAway(caller: Caller, id: number): Promise<void> {
  const today = londonDate(Date.now());
  try {
    // Only ever my own: the id is looked up in my list, never trusted.
    const mine = awayFrom(await getUnavailability(me(caller), addDays(today, -1)), today);
    if (!mine.some((a) => a.id === id)) throw new OneError("not_found", "That date away has already gone.");
    await deleteUnavailability(id);
  } catch (err) {
    throw writeError(err);
  }
}

function writeError(err: unknown): unknown {
  if (err instanceof ChurchSuiteRejected) {
    console.error("⚠️ Destiny One dates away:", err.message);
    return new OneError("unavailable", "ChurchSuite wouldn't save that. Please tell your team leader instead.");
  }
  if (err instanceof ChurchSuiteUnavailable) {
    console.warn("⚠️ Destiny One dates away:", err.message);
    return new OneError("unavailable", DOWN);
  }
  return err;
}
