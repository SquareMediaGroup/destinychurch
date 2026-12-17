// Destiny One — serving-team checklists: the pure parts (no network, no DB),
// shared by the API and the unit tests (tests/unit/d1-checklists.spec.ts).

import type { D1ChecklistPhase } from "@destiny/shared";

/** Reads a stored `phases` value defensively: anything malformed is dropped, not trusted. */
export function readPhases(value: unknown): D1ChecklistPhase[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((p) => {
      const o = (p && typeof p === "object" ? p : {}) as { name?: unknown; items?: unknown };
      const name = typeof o.name === "string" ? o.name.trim() : "";
      const items = Array.isArray(o.items) ? o.items.filter((i): i is string => typeof i === "string" && i.trim() !== "").map((i) => i.trim()) : [];
      return { name, items };
    })
    .filter((p) => p.name && p.items.length);
}

export function readCounts(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((c): c is string => typeof c === "string" && c.trim() !== "").map((c) => c.trim()) : [];
}

export const taskCount = (phases: D1ChecklistPhase[]) => phases.reduce((n, p) => n + p.items.length, 0);

/**
 * Splits the checklist's tasks into done and not done, from what the app says
 * was ticked. Ticks for tasks the checklist no longer has (edited since the
 * phone opened it) are ignored, so the email only lists real tasks.
 */
export function score(phases: D1ChecklistPhase[], ticked: string[]): { done: string[]; notDone: string[] } {
  const want = new Set(ticked.map((t) => t.trim()));
  const done: string[] = [];
  const notDone: string[] = [];
  for (const p of phases) for (const item of p.items) (want.has(item) ? done : notDone).push(item);
  return { done, notDone };
}

/** "Sunday 20 December 2026" for YYYY-MM-DD. */
export function serviceDay(date: string): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).replace(",", "");
}

export interface SubmissionForEmail {
  checklistName: string;
  teamName: string;
  memberName: string;
  serviceDate: string;
  done: string[];
  notDone: string[];
  counts: Record<string, number>;
  countLabels: string[];
  wentWell?: string | null;
  notWell?: string | null;
  improvements?: string | null;
  servedWith: string[];
}

/** The rows of the team leaders' email, in the order the old site's form asked. */
export function emailRows(s: SubmissionForEmail): [string, string][] {
  const total = s.done.length + s.notDone.length;
  const rows: [string, string][] = [
    ["Sent by", s.memberName],
    ["Service", serviceDay(s.serviceDate)],
  ];
  if (s.servedWith.length) rows.push(["Serving with them", s.servedWith.join(", ")]);
  rows.push(["Done", `${s.done.length} of ${total}`]);
  if (s.notDone.length) rows.push(["Not done", s.notDone.map((t) => `- ${t}`).join("\n")]);
  for (const label of s.countLabels) rows.push([label, s.counts[label] === undefined ? "Not given" : String(s.counts[label])]);
  rows.push(["What went well", s.wentWell?.trim() || "Nothing written"]);
  rows.push(["What didn't go so well", s.notWell?.trim() || "Nothing written"]);
  if (s.improvements?.trim()) rows.push(["Improvements, checklist changes or repairs", s.improvements.trim()]);
  return rows;
}
