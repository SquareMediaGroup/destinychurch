// Sermon timestamps in a note: "12:34" at the start of a line, linked to that
// moment in the podcast episode that was playing. Tapping it plays from there.
// Pure, so it's unit-tested.

import { addLine, escapeHtml, readLines, unescapeHtml, writeLines } from "./noteHtml";

export interface Moment {
  episodeId: string;
  /** Seconds. */
  at: number;
}

const LINK = "destinyone://player?";
const FIRST = /^<a\s[^>]*href="destinyone:\/\/player\?[^"]*"[^>]*>[^<]*<\/a>\s?/;

const urlFor = (m: Moment) => `${LINK}episode=${encodeURIComponent(m.episodeId)}&at=${Math.floor(m.at)}`;

function read(url: string): Moment | null {
  if (!url.startsWith(LINK)) return null;
  const m = /^episode=([^&]+)&at=(\d+)$/.exec(url.slice(LINK.length));
  return m ? { episodeId: decodeURIComponent(m[1]), at: Number(m[2]) } : null;
}

/**
 * Marks line `line` with a moment, in place of one it already has. The title
 * never gets one: a line under it does. Says which line, and how much longer
 * the start of it is now.
 */
export function stampLine(html: string, line: number, moment: Moment, clock: string): { html: string; line: number; shift: number } {
  const link = `<a href="${escapeHtml(urlFor(moment))}">${clock}</a> `;
  if (line === 0) {
    const under = addLine(html, "", 0);
    const lines = readLines(under.html);
    lines[1] = { wrapper: null, tag: "p", attrs: "", inner: link };
    return { html: writeLines(lines), line: 1, shift: clock.length + 1 };
  }
  const lines = readLines(html);
  const l = lines[line];
  if (!l) return { html, line, shift: 0 };
  const had = FIRST.exec(l.inner)?.[0] ?? "";
  lines[line] = { ...l, tag: l.tag === "br" ? "p" : l.tag, inner: link + l.inner.slice(had.length) };
  return { html: writeLines(lines), line, shift: clock.length + 1 - unescapeHtml(had.replace(/<[^>]*>/g, "")).length };
}

/** The moment linked at `offset` in the note's text, either end of its "12:34" included. */
export function momentAt(html: string, offset: number): Moment | null {
  let start = 0;
  for (const l of readLines(html)) {
    let at = start;
    let link: { from: number; moment: Moment | null } | null = null;
    for (const [part] of l.inner.matchAll(/<[^>]*>|[^<]+/g)) {
      if (/^<a\s/.test(part)) link = { from: at, moment: read(unescapeHtml(/href="([^"]*)"/.exec(part)?.[1] ?? "")) };
      else if (part === "</a>") {
        if (link?.moment && offset >= link.from && offset <= at) return link.moment;
        link = null;
      } else if (/^<img\s/.test(part)) at += 1;
      else if (!part.startsWith("<")) at += unescapeHtml(part).length;
    }
    if (offset <= at) return null;
    start = at + 1;
  }
  return null;
}
