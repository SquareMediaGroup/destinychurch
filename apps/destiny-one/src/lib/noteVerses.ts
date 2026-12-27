// Verses in a note, in place: type "John 3:16" and its words go in a quote
// under that line, with the reference and version on the line after them.
// These are the rules (which references, and where); the words are fetched in
// app/notes/[id].tsx. Pure, so it's unit-tested.
//
// A longer passage, a whole chapter, a reference in the title or one already
// in a quote or a numbered list (a quote would restart its numbers) isn't put
// in place. It shows as a card under the note instead.

import { findReferences } from "@destiny/shared";
import { escapeHtml, lineText, readLines, writeLines, type NoteLine } from "./noteHtml";

/** Kept with the note for each verse put in place, so taking one out doesn't bring it back. */
export interface PlacedVerse {
  passageId: string;
  /** The line under the words: "John 3:16 NIVUK". */
  source: string;
  copyright: string | null;
}

/** More than this shows as a card, so a note doesn't fill up with a chapter. */
const MAX_VERSES = 8;
export const MAX_WORDS = 900;

export interface VerseToPlace {
  line: number;
  passageId: string;
  /** The line is only the reference, so there's no sentence to interrupt. */
  alone: boolean;
}

const QUOTE: NoteLine["wrapper"] = { tag: "blockquote", attrs: "" };
const inQuote = (l: NoteLine | undefined) => l?.wrapper?.tag === "blockquote";

/** References whose words could go in place, leaving out `skip` (already placed, or there when the note was opened). */
export function versesToPlace(html: string, skip: Set<string>): VerseToPlace[] {
  const lines = readLines(html);
  const title = lines.findIndex((l) => lineText(l).trim());
  const seen = new Set(skip);
  return lines.flatMap((l, line) => {
    if (line <= title || (l.wrapper && l.wrapper.tag !== "ul")) return [];
    const text = lineText(l);
    return findReferences(text).flatMap((r) => {
      if (r.verseStart === null || (r.verseEnd ?? r.verseStart) - r.verseStart >= MAX_VERSES || seen.has(r.passageId)) return [];
      seen.add(r.passageId);
      return [{ line, passageId: r.passageId, alone: text.trim().length === r.length }];
    });
  });
}

/**
 * Puts a verse's words under line `line`, after any quote already there, and
 * makes sure there's a line below to carry on writing. `next` is that line,
 * and `added` how many lines went in above it.
 */
export function placeVerse(html: string, line: number, verse: { words: string; source: string }): { html: string; next: number; added: number } {
  const lines = readLines(html);
  let at = line + 1;
  while (inQuote(lines[at])) at++;
  const quoted = (text: string): NoteLine => ({ wrapper: QUOTE, tag: "p", attrs: "", inner: escapeHtml(text) });
  lines.splice(at, 0, quoted(verse.words.replace(/\s+/g, " ").trim()), quoted(verse.source));
  if (at + 2 === lines.length) lines.push({ wrapper: null, tag: "br", attrs: "", inner: "" });
  return { html: writeLines(lines), next: at + 2, added: 2 };
}

/** The verses still in the note: their copyright lines have to show with them. */
export function versesIn(html: string, placed: PlacedVerse[]): PlacedVerse[] {
  const quotes = new Set(readLines(html).filter(inQuote).map((l) => lineText(l).trim()));
  return placed.filter((v) => quotes.has(v.source));
}

/** The note without the words we put in: a message brings its own verse card. */
export function withoutVerses(html: string, placed: PlacedVerse[]): string {
  const sources = new Set(placed.map((v) => v.source));
  const lines = readLines(html);
  const ours = (i: number) => inQuote(lines[i]) && sources.has(lineText(lines[i]).trim());
  return writeLines(lines.filter((_, i) => !ours(i) && !(inQuote(lines[i]) && ours(i + 1))));
}
