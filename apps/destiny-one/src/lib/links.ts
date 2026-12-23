// What can be tapped inside a message: web links, email addresses and phone
// numbers. Pure, so it's unit tested (tests/unit/destiny-one-links.spec.ts).

export interface TextPart {
  text: string;
  /** Where a tap goes; null for ordinary words. */
  url: string | null;
}

const WEB = String.raw`\bhttps?:\/\/[^\s<>"'\x60]+|\bwww\.[a-z0-9-]+(?:\.[a-z0-9-]+)+[^\s<>"'\x60]*`;
const EMAIL = String.raw`\b[a-z0-9][a-z0-9._%+-]*@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}\b`;
// UK numbers: 0 or +44, then nine or ten more digits, with the usual spaces. Not part of a longer run of digits.
const PHONE = String.raw`(?<![\d+])(?:\+44[ -]?(?:\(0\))?|0)\d(?:[ -]?\d){8,9}(?!\d)`;
const ANY = new RegExp(`(${WEB})|(${EMAIL})|(${PHONE})`, "gi");

/** Splits text into plain runs and things to tap. */
export function linkParts(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let at = 0;
  for (const m of text.matchAll(ANY)) {
    // A link at the end of a sentence doesn't take the full stop with it.
    const found = m[1] ? m[0].replace(/[.,;:!?)\]}'"]+$/, "") : m[0];
    const start = m.index ?? 0;
    if (start > at) parts.push({ text: text.slice(at, start), url: null });
    const url = m[1] ? (/^www\./i.test(found) ? `https://${found}` : found) : m[2] ? `mailto:${found}` : `tel:${found.replace("(0)", "").replace(/[ -]/g, "")}`;
    parts.push({ text: found, url });
    at = start + found.length;
  }
  if (at < text.length) parts.push({ text: text.slice(at), url: null });
  return parts;
}

export const hasLink = (text: string) => linkParts(text).some((p) => p.url);
