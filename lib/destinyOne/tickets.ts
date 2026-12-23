// Destiny One — ChurchSuite event tickets (pure; no network).

import type { D1EventTicket } from "@destiny/shared";

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === "object" ? (v as Obj) : {});
const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

/** The tickets someone could buy now, in ChurchSuite's order. Hidden, not-yet and finished ones are left out; sold out ones stay. */
export function onSale(raw: unknown[], now: number): D1EventTicket[] {
  return raw
    .map(obj)
    .filter((t) => t.hidden !== true && !(Date.parse(str(t.starts_at)) > now) && !(Date.parse(str(t.ends_at)) < now))
    .sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0))
    .flatMap((t) => {
      const id = Number(t.id);
      const name = str(t.name);
      if (!Number.isSafeInteger(id) || id <= 0 || !name) return [];
      const remaining = t.num_remaining === null || t.num_remaining === undefined ? null : Math.max(0, Number(t.num_remaining) || 0);
      return [
        {
          id,
          name,
          description: str(t.description).replace(/<[^>]+>/g, "") || null,
          price: Math.max(0, Math.round(Number(t.price) || 0)),
          remaining,
          payOnArrival: t.pay_on_arrival === true,
          closesAt: str(t.ends_at) || null,
        },
      ];
    });
}

export function isSignedUp(signups: unknown[], me: { contactId: number | null; childId: number | null }): boolean {
  return signups.map(obj).some((s) => (me.contactId !== null && Number(s.contact_id) === me.contactId) || (me.childId !== null && Number(s.child_id) === me.childId));
}
