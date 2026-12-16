// The pure half of the YouVersion connector, so it can be unit tested.

import { isPassageId, passageLabel } from "@destiny/shared";

const MAX_WORDS = 4;
const MAX_CHARS = 60;

/**
 * A theme to search the Bible for, cut to a few plain words. The model writes
 * it, and it goes to YouVersion, so a member's own sentence, name or number
 * must not: only "anxiety" leaves, never what they said about theirs.
 */
export function searchTheme(raw: unknown): string {
  return String(raw ?? "")
    .replace(/[^\p{L}\s'-]/gu, " ")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, MAX_WORDS)
    .join(" ")
    .slice(0, MAX_CHARS)
    .trim();
}

/** The references in a search-verses answer that are ones we know, as written for people. */
export function searchReferences(json: unknown): string[] {
  const verses = (json as { verses?: unknown } | null)?.verses;
  if (!Array.isArray(verses)) return [];
  return verses
    .map((v) => (v as { reference?: unknown } | null)?.reference)
    .filter((id): id is string => typeof id === "string" && isPassageId(id))
    .map((id) => passageLabel(id))
    .filter((label): label is string => Boolean(label));
}
