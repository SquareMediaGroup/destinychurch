// Dates, times and sizes as the design shows them (UK style, 24-hour clock),
// and the one-line summary of a message.

import { contentPreview, type D1Message } from "@destiny/shared";

const DAY = 86_400_000;

function startOfDay(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

function daysAgo(iso: string, now = new Date()): number {
  return Math.round((startOfDay(now) - startOfDay(new Date(iso))) / DAY);
}

/** "09:14" */
export function clock(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** Chat list: "09:14", "Yesterday", "Tue", "12/09/26". */
export function listTime(iso: string): string {
  const n = daysAgo(iso);
  if (n <= 0) return clock(iso);
  if (n === 1) return "Yesterday";
  if (n < 7) return new Date(iso).toLocaleDateString("en-GB", { weekday: "short" });
  return new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "2-digit" });
}

/** Day separators in a conversation: "Today", "Yesterday", "Saturday", "12 September". */
export function dayLabel(iso: string): string {
  const n = daysAgo(iso);
  if (n <= 0) return "Today";
  if (n === 1) return "Yesterday";
  if (n < 7) return new Date(iso).toLocaleDateString("en-GB", { weekday: "long" });
  const d = new Date(iso);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", ...(sameYear ? {} : { year: "numeric" }) });
}

export function sameDay(a: string, b: string): boolean {
  return startOfDay(new Date(a)) === startOfDay(new Date(b));
}

/** "1.2 MB", "340 KB", "2.1 GB". Zero is "0 KB". */
export function formatBytes(bytes: number): string {
  if (bytes <= 0) return "0 KB";
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** "PDF · 1.2 MB" */
export function fileMeta(mimeType: string, sizeBytes: number | null): string {
  const kind = mimeType === "application/pdf" ? "PDF" : mimeType.startsWith("image/") ? "Image" : mimeType.startsWith("audio/") ? "Voice message" : mimeType.startsWith("video/") ? "Video" : "File";
  if (sizeBytes == null) return kind;
  return `${kind} · ${formatBytes(sizeBytes)}`;
}

/** A video's length: "0:42", "2:05". */
export function videoLength(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

/** How long a video has left: "Expires today", "Expires tomorrow", "Expires in 12 days". Null when it has no date. */
export function expiresIn(expiresAt: string | null | undefined, now = Date.now()): string | null {
  if (!expiresAt) return null;
  // Calendar days, so something that goes this evening says "today".
  const days = Math.round((startOfDay(new Date(expiresAt)) - startOfDay(new Date(now))) / DAY);
  if (days <= 0) return "Expires today";
  if (days === 1) return "Expires tomorrow";
  return `Expires in ${days} days`;
}

/** Event cards: "12 September, 18:30" */
export function eventWhen(iso: string): string {
  const d = new Date(iso);
  return `${d.toLocaleDateString("en-GB", { day: "numeric", month: "long" })}, ${clock(iso)}`;
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

/**
 * A message in one line, for reply quotes and reports: its text, else what it
 * carries ("Poll: …", "Event: …", "Photo", "PDF").
 */
export function messageSummary(m: Pick<D1Message, "body" | "content" | "attachment" | "deleted"> & { localAttachment?: { mimeType: string } }): string {
  if (m.deleted) return "Message deleted";
  if (m.body) return m.body;
  const content = contentPreview(m.content);
  if (content) return content;
  const mime = m.attachment?.mimeType ?? m.localAttachment?.mimeType ?? "";
  if (mime.startsWith("image/")) return "Photo";
  if (mime === "application/pdf") return "PDF";
  if (mime.startsWith("audio/")) return "Voice message";
  if (mime.startsWith("video/")) return "Video";
  return "Attachment";
}

/** "Sat 14 Nov, 09:00", in UK time whatever time zone the phone is in. Used for when a message sends or a poll closes. */
export function formatUkTime(when: Date | string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(when));
}
