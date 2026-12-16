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

const SHARED_RUN = 4;

const plainWords = (s: string) =>
  s
    .toLowerCase()
    .replace(/[’']/g, "")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

/**
 * An answer without the sentences that repeat a passage (four or more of its
 * words in a row). The verse card shows the real words, so a version from
 * memory is at best a copy and at worst a misquote.
 */
export function withoutVerseWords(text: string, passage: string, label: string): string {
  const words = plainWords(passage);
  const runs = new Set(words.slice(0, Math.max(words.length - SHARED_RUN + 1, 0)).map((_, i) => words.slice(i, i + SHARED_RUN).join(" ")));
  const repeats = (sentence: string) => {
    const w = plainWords(sentence);
    return w.some((_, i) => i + SHARED_RUN <= w.length && runs.has(w.slice(i, i + SHARED_RUN).join(" ")));
  };

  let removed = false;
  const kept = text
    .split("\n")
    .map((line) =>
      line
        .split(/(?<=[.!?]["'”’)]*)\s+/)
        .filter((s) => {
          const drop = repeats(s);
          removed ||= drop;
          return !drop;
        })
        .join(" "),
    )
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (!removed) return text;
  return kept.includes(label) ? kept : `Here's ${label}. ${kept}`.trim();
}
