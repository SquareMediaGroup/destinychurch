// What a Siri shortcut asked the app to do (app-intents/*.swift), checked
// before anything acts on it. Kept free of React Native so it can be tested
// (tests/unit/destiny-one-siri.spec.ts).
//
// The names and params are the contract with the Swift side. A request can
// also wait on the phone from an older build, so don't rename them.

import { isPassageId, type D1ServingSlot } from "@destiny/shared";

export type SiriRequest =
  | { kind: "startNotes"; noteId: string }
  | { kind: "openChecklist" }
  | { kind: "openVerse" }
  | { kind: "playChapter"; chapterId: string }
  | { kind: "openEvent"; slug: string };

interface Invocation {
  id: string;
  name: string;
  params: Record<string, unknown>;
  createdAt: number;
}

/**
 * How long a request stays worth doing. One made while signed out, or before
 * setup is finished, shouldn't open a screen out of nowhere later on.
 */
export const SIRI_REQUEST_MS = 2 * 60_000;

/** Null for anything too old, unknown or malformed: it's dropped. */
export function readSiriRequest(invocation: Invocation, now: number): SiriRequest | null {
  if (now - invocation.createdAt > SIRI_REQUEST_MS) return null;
  const { chapterId, slug } = invocation.params;
  switch (invocation.name) {
    case "startNotes":
      // A request can be delivered twice. The note takes its id from the
      // request, so the second time finds the first note (state/notes.ts).
      return { kind: "startNotes", noteId: `siri-${invocation.id}` };
    case "openChecklist":
      return { kind: "openChecklist" };
    case "openVerse":
      return { kind: "openVerse" };
    case "playChapter":
      return typeof chapterId === "string" && chapterId.split(".").length === 2 && isPassageId(chapterId) ? { kind: "playChapter", chapterId } : null;
    case "openEvent":
      return typeof slug === "string" && slug ? { kind: "openEvent", slug } : null;
    default:
      return null;
  }
}

/**
 * The checklist "Open my serving checklist" means: the one for my next service.
 * Null when there isn't exactly one (not on the rota, ChurchSuite is down, or
 * two roles that day), and the app shows the list to pick from.
 */
export function nextChecklist(upcoming: D1ServingSlot[] | null | undefined): { slug: string; date: string } | null {
  const dates = (upcoming ?? []).map((s) => s.serviceDate).sort();
  const slots = (upcoming ?? []).filter((s) => s.serviceDate === dates[0]);
  const slugs = new Set(slots.map((s) => s.checklistSlug));
  return slugs.size === 1 ? { slug: slots[0].checklistSlug, date: slots[0].serviceDate } : null;
}
