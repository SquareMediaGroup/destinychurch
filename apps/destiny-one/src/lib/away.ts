// Dates away, on the app side: the Sundays on offer, and what a stretch clashes with.

import type { D1Away, D1ServingDate } from "@destiny/shared";
import { dayName } from "@/lib/format";

const DAY = 86_400_000;
const noon = (date: string) => Date.parse(`${date}T12:00:00Z`);

/** The next `count` Sundays after today, YYYY-MM-DD. Someone away today should talk to their leader. */
export function sundaysAfter(today: string, count: number): string[] {
  const at = noon(today);
  const first = at + (7 - new Date(at).getUTCDay()) * DAY;
  return Array.from({ length: count }, (_, i) => new Date(first + i * 7 * DAY).toISOString().slice(0, 10));
}

export const isAway = (away: D1Away[], date: string) => away.some((a) => date >= a.from && date <= a.to);

export function clashes(dates: D1ServingDate[], from: string, to: string): D1ServingDate[] {
  return dates.filter((d) => d.date >= from && d.date <= to);
}

/** "You're on the rota for Sound on Sunday 3 January." and what to do about it. null when nothing clashes. */
export function clashWarning(found: D1ServingDate[]): string | null {
  if (!found.length) return null;
  const said = found.slice(0, 3).map((d) => `${d.role ?? d.team} on ${dayName(d.date)}`);
  const more = found.length - said.length;
  const list = said.length > 1 ? `${said.slice(0, -1).join(", ")}${more ? ", " : " and "}${said.at(-1)}` : said[0];
  return `You're already on the rota for ${list}${more ? ` and ${more} more` : ""}. Saving this won't take you off, so please tell your team leader too.`;
}

export const stretch = (a: Pick<D1Away, "from" | "to">) => (a.from === a.to ? dayName(a.from) : `${dayName(a.from, "short")} to ${dayName(a.to, "short")}`);
