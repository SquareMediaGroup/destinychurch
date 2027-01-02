// The headings notes sit under in the list, as in Apple Notes: Pinned, Today,
// Yesterday, Previous 7 days, Previous 30 days, then by month, then by year.
// And how long a deleted one is kept.

const DAY = 86_400_000;
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

function heading(iso: string, now: Date): string {
  const d = new Date(iso);
  const days = Math.round((startOfDay(now) - startOfDay(d)) / DAY);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days <= 7) return "Previous 7 days";
  if (days <= 30) return "Previous 30 days";
  return d.getFullYear() === now.getFullYear() ? d.toLocaleDateString("en-GB", { month: "long" }) : String(d.getFullYear());
}

/** `notes` newest first, split under their headings. */
export function groupNotes<T extends { updatedAt: string; pinned?: boolean }>(notes: T[], now = new Date()): { label: string; notes: T[] }[] {
  const pinned = notes.filter((n) => n.pinned);
  const groups: { label: string; notes: T[] }[] = pinned.length ? [{ label: "Pinned", notes: pinned }] : [];
  for (const note of notes) {
    if (note.pinned) continue;
    const label = heading(note.updatedAt, now);
    const last = groups.at(-1);
    if (last?.label === label) last.notes.push(note);
    else groups.push({ label, notes: [note] });
  }
  return groups;
}

/** Days a deleted note stays in Recently deleted. */
export const BIN_DAYS = 30;

/** Whole days a deleted note has left. 0 means its time is up. */
export function daysLeft(deletedAt: string, now = Date.now()): number {
  return Math.max(0, Math.ceil(BIN_DAYS - (now - new Date(deletedAt).getTime()) / DAY));
}
