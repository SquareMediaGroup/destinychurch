// Display helpers. British English, London time, as the church uses.

const TZ = "Europe/London";

export function initials(name: string | null | undefined): string {
  if (!name) return "?";
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

/** The London calendar day a moment falls on, "2026-12-20". */
export function londonDay(d: Date): string {
  const [day, month, year] = dayKey(d).split("/");
  return `${year}-${month}-${day}`;
}

/** The seven London days, Monday first, of the week `offset` weeks from this one. */
export function weekDays(offset = 0, now = new Date()): string[] {
  const today = new Date(`${londonDay(now)}T12:00:00Z`);
  const monday = today.getTime() - ((today.getUTCDay() + 6) % 7) * 86_400_000 + offset * 7 * 86_400_000;
  return Array.from({ length: 7 }, (_, i) => new Date(monday + i * 86_400_000).toISOString().slice(0, 10));
}

/** A "2026-12-20" day in words, e.g. `{ weekday: "short", day: "numeric" }` gives "Sun 20". */
export function dayText(day: string, opts: Intl.DateTimeFormatOptions): string {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { timeZone: TZ, ...opts }).replace(",", "");
}

function dayKey(d: Date): string {
  return d.toLocaleDateString("en-GB", { timeZone: TZ });
}

/** Days since the epoch for the London calendar date, so "yesterday" is right across clock changes (23/25-hour days). */
function dayNumber(d: Date): number {
  const [day, month, year] = dayKey(d).split("/").map(Number);
  return Date.UTC(year, month - 1, day) / 86_400_000;
}

function isYesterday(d: Date, now: Date): boolean {
  return dayNumber(now) - dayNumber(d) === 1;
}

/** "09:14" today, "Yesterday", "Tue" this week, else "3 Oct". For list rows. */
export function shortTime(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  const now = new Date();
  if (dayKey(d) === dayKey(now)) return d.toLocaleTimeString("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
  if (isYesterday(d, now)) return "Yesterday";
  if (now.getTime() - d.getTime() < 6 * 86_400_000) return d.toLocaleDateString("en-GB", { timeZone: TZ, weekday: "short" });
  return d.toLocaleDateString("en-GB", { timeZone: TZ, day: "numeric", month: "short" });
}

export function clockTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
}

/** "Today 09:40", "Yesterday 20:05", "Mon 21:12", "3 Oct 14:05". */
export function whenTime(iso: string): string {
  const s = shortTime(iso);
  const t = clockTime(iso);
  return s === t ? `Today ${t}` : `${s} ${t}`;
}

/** Day separator in a conversation: "Today", "Yesterday", "Saturday", "3 October". */
export function dayLabel(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  if (dayKey(d) === dayKey(now)) return "Today";
  if (isYesterday(d, now)) return "Yesterday";
  if (now.getTime() - d.getTime() < 6 * 86_400_000) return d.toLocaleDateString("en-GB", { timeZone: TZ, weekday: "long" });
  return d.toLocaleDateString("en-GB", { timeZone: TZ, day: "numeric", month: "long", year: dayKey(d).slice(-4) === dayKey(now).slice(-4) ? undefined : "numeric" });
}

export function sameDay(a: string, b: string): boolean {
  return dayKey(new Date(a)) === dayKey(new Date(b));
}

export function longDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { timeZone: TZ, day: "numeric", month: "long", year: "numeric" });
}

export function dateAndTime(iso: string): string {
  const d = new Date(iso);
  return `${d.toLocaleDateString("en-GB", { timeZone: TZ, day: "numeric", month: "short" })} at ${clockTime(iso)}`;
}

export function fileSize(bytes: number | null | undefined): string {
  if (!bytes) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}
