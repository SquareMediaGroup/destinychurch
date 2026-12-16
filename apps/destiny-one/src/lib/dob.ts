// Typing a date of birth: "DD / MM / YYYY" with the slashes put in for you.

/** "DD / MM / YYYY" as typed → YYYY-MM-DD, or null if it isn't a real date. */
export function parseDob(text: string): string | null {
  const m = /^(\d{1,2})\D+(\d{1,2})\D+(\d{4})$/.exec(text.trim());
  if (!m) return null;
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCDate() !== d || date.getUTCMonth() !== mo - 1 || y < 1900 || date > new Date()) return null;
  return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** Inserts the slashes as they type digits. */
export function maskDob(text: string): string {
  const digits = text.replace(/\D/g, "").slice(0, 8);
  const parts = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean);
  return parts.join(" / ");
}
