// The headings notes sit under in the list, as in Apple Notes: Today,
// Yesterday, Previous 7 days, Previous 30 days, then by month, then by year.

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
export function groupNotes<T extends { updatedAt: string }>(notes: T[], now = new Date()): { label: string; notes: T[] }[] {
  const groups: { label: string; notes: T[] }[] = [];
  for (const note of notes) {
    const label = heading(note.updatedAt, now);
    const last = groups.at(-1);
    if (last?.label === label) last.notes.push(note);
    else groups.push({ label, notes: [note] });
  }
  return groups;
}
