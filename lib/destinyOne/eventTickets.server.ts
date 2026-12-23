// Destiny One — an event's tickets, and whether I'm signed up.
//
// ChurchSuite's API can list tickets but has nothing that takes a payment, so
// the app shows what there is and opens ChurchSuite's own page to buy them.

import "server-only";
import type { D1EventTicket, D1EventTickets } from "@destiny/shared";
import type { Caller } from "@/lib/destinyOne/auth.server";
import { me } from "@/lib/destinyOne/checklists.server";
import { ChurchSuiteRejected, ChurchSuiteUnavailable, churchSuiteConfigured, getEventSignups, getEventTickets } from "@/lib/destinyOne/churchsuite.server";
import { findEventSignup } from "@/lib/destinyOne/events.server";
import { OneError } from "@/lib/destinyOne/http";
import { shared } from "@/lib/destinyOne/sharedCache";
import { isSignedUp, onSale } from "@/lib/destinyOne/tickets";

const TICKETS_TTL_MS = 60 * 1000;

async function orEmpty<T>(what: string, work: Promise<T[]>): Promise<T[]> {
  try {
    return await work;
  } catch (err) {
    if (!(err instanceof ChurchSuiteUnavailable || err instanceof ChurchSuiteRejected)) throw err;
    console.warn(`⚠️ Destiny One events: couldn't load ${what}:`, err.message);
    return [];
  }
}

export async function eventTickets(caller: Caller, slug: string): Promise<D1EventTickets> {
  const event = await findEventSignup(slug);
  if (!event) throw new OneError("not_found", "That event isn't available any more.");
  if (!event.url || !churchSuiteConfigured()) return { url: event.url, tickets: [], signedUp: false };
  const [tickets, signups] = await Promise.all([
    orEmpty<D1EventTicket>("tickets", shared(`tickets:${event.eventId}`, TICKETS_TTL_MS, () => getEventTickets(event.eventId)).then((raw) => onSale(raw, Date.now()))),
    // Not cached: it's asked again as soon as someone comes back from signing up.
    orEmpty("sign-ups", getEventSignups(event.eventId)),
  ]);
  return { url: event.url, tickets, signedUp: isSignedUp(signups, me(caller)) };
}
