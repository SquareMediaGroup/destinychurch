// The admin Schedule: everything set to go live or come down at a set time,
// gathered from the places that hold a schedule window:
//
//   posts        publish_from / publish_until (only once published)
//   site_banner  starts_at / ends_at (the sitewide banner)
//   site_popup   starts_at / ends_at
//   link_blocks  starts_at / ends_at (a block on a /links page)
//
// app/api/admin/schedule reads them; this file turns rows into dated entries
// and groups them by day, so that logic is testable without a database.

export type ScheduleKind = "post" | "banner" | "popup" | "link";
export type ScheduleEdge = "starts" | "ends";

export interface ScheduleEntry {
  /** Stable across reloads: kind, row id and edge. */
  key: string;
  kind: ScheduleKind;
  edge: ScheduleEdge;
  /** ISO time it happens. */
  at: string;
  title: string;
  /** Where to edit it. */
  href: string;
  /**
   * Off: the thing is switched off or unpublished, so this time won't do
   * anything until someone switches it on. Shown, but greyed and labelled.
   */
  inactive: boolean;
}

export interface ScheduleWindowRow {
  id: string | number;
  title: string;
  href: string;
  active: boolean;
  starts_at: string | null;
  ends_at: string | null;
}

export const KIND_LABELS: Record<ScheduleKind, string> = {
  post: "Post",
  banner: "Banner",
  popup: "Popup",
  link: "Links page",
};

/** Both edges of a window, each kept only if it falls inside [from, to). */
export function entriesFor(
  kind: ScheduleKind,
  rows: ScheduleWindowRow[],
  from: Date,
  to: Date,
): ScheduleEntry[] {
  const out: ScheduleEntry[] = [];
  for (const row of rows) {
    for (const edge of ["starts", "ends"] as const) {
      const at = edge === "starts" ? row.starts_at : row.ends_at;
      if (!at) continue;
      const t = new Date(at).getTime();
      if (Number.isNaN(t) || t < from.getTime() || t >= to.getTime()) continue;
      out.push({
        key: `${kind}:${row.id}:${edge}`,
        kind,
        edge,
        at: new Date(t).toISOString(),
        title: row.title,
        href: row.href,
        inactive: !row.active,
      });
    }
  }
  return out;
}

/** Monday 00:00 local time of the week holding `date`. */
export function weekStart(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const offset = (d.getDay() + 6) % 7; // Monday = 0
  d.setDate(d.getDate() - offset);
  return d;
}

export function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

/** Local YYYY-MM-DD, for grouping entries by the day they fall on. */
export function dayKey(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** The seven days from `start`, each with its entries in time order. */
export function groupByDay(
  start: Date,
  entries: ScheduleEntry[],
): { day: Date; key: string; entries: ScheduleEntry[] }[] {
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const sorted = [...entries].sort((a, b) => a.at.localeCompare(b.at));
  return days.map((day) => {
    const key = dayKey(day);
    return { day, key, entries: sorted.filter((e) => dayKey(new Date(e.at)) === key) };
  });
}
