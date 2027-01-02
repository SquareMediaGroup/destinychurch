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

/** Whether the phone's own clock reads the same as the UK's at that moment, so a time needs no "UK time" beside it. */
export function isUkTime(when: Date): boolean {
  const local = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(when);
  return local === formatUkTime(when);
}

const LONDON_PARTS = (iso: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", ...options }).format(new Date(iso));

/** "7:00pm", UK time, as the Church tab writes times. */
export function clock12(iso: string): string {
  return LONDON_PARTS(iso, { hour: "numeric", minute: "2-digit", hour12: true }).replace(/\s/g, "").toLowerCase();
}

/** "Thursday 31 December, 9:00pm", or "Thu 31 Dec, 9:00pm" when short. */
export function eventDay(iso: string, short = false): string {
  const day = LONDON_PARTS(iso, { weekday: short ? "short" : "long", day: "numeric", month: short ? "short" : "long" }).replace(",", "");
  return `${day}, ${clock12(iso)}`;
}

/** "29 November", with the year when it isn't this one. */
export function shortDay(iso: string): string {
  const year = LONDON_PARTS(iso, { year: "numeric" }) !== LONDON_PARTS(new Date().toISOString(), { year: "numeric" });
  return LONDON_PARTS(iso, { day: "numeric", month: "long", ...(year ? { year: "numeric" } : {}) });
}

/** "1 hr 18 min", from seconds. */
export function longLength(seconds: number): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  const h = Math.floor(minutes / 60);
  // Joined with no-break spaces, so a line never ends "1 hr 18".
  return [h ? `${h}\u00a0hr` : null, minutes % 60 || !h ? `${minutes % 60}\u00a0min` : null].filter(Boolean).join("\u00a0");
}

/** "18:07" or "1:02:03", from seconds. */
export function playClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  return `${h ? `${h}:${String(mm).padStart(2, "0")}` : mm}:${String(s % 60).padStart(2, "0")}`;
}

/** YYYY-MM-DD as "Sunday 3 January", with the year when it isn't this one. */
export function dayName(date: string, weekday: "long" | "short" = "long"): string {
  const year = date.slice(0, 4) !== String(new Date().getFullYear());
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-GB", { weekday, day: "numeric", month: weekday, ...(year ? { year: "numeric" } : {}), timeZone: "UTC" }).replace(",", "");
}

/** Pence as "£5" or "£7.50"; 0 is "Free". */
export function price(pence: number): string {
  return pence ? `£${pence % 100 ? (pence / 100).toFixed(2) : pence / 100}` : "Free";
}

/** What a chat is for, in a word or two: its ministry, or "Connect Group". */
export function chatPurpose(g: { department?: string | null; link?: { kind: "ministry" | "connect"; name: string } | null } | null | undefined): string | null {
  return g?.link?.kind === "connect" ? "Connect Group" : (g?.link?.name ?? g?.department ?? null);
}
