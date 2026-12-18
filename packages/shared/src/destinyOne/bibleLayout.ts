// A chapter's headings and verse numbers, read out of YouVersion's passage HTML
// (format=html). Their classes follow the Bible markup standard (USFM): "s1" a
// section heading, "p" a paragraph, "q1"/"q2" lines of poetry, "yv-v" where a
// verse starts and "yv-vlbl" its printed number. Footnotes are dropped.
//
// Returns null when no verse number is found, so the caller shows plain text
// instead of guessing.

import type { D1PassageBlock } from "./types";

const HEADING = /^(s\d?|ms\d?|mt\d?|imt\d?|is\d?|d|sp|qa|mr|sr|r|heading)$/;
const HIDDEN = /^(f|fe|x|note|footnote|crossref|yv-n|id|ide|usfm|h|sts|rem|toc\d|cl)$/;
const INDENTED = /^(q|qm|li|pi)([1-4])?$/;
const BLOCK = new Set(["div", "p", "tr", "li", "h1", "h2", "h3", "h4"]);
const VOID = new Set(["br", "hr", "img", "wbr"]);
const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

function decode(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, e: string) => {
    if (e[0] !== "#") return ENTITIES[e.toLowerCase()] ?? all;
    const code = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return code <= 0x10ffff ? String.fromCodePoint(code) : all;
  });
}

export function passageBlocks(html: string): D1PassageBlock[] | null {
  const blocks: D1PassageBlock[] = [];
  const stack: { tag: string; classes: string[] }[] = [];
  let current: D1PassageBlock | null = null;
  let number: string | null = null;
  let numbered = false;

  const flush = () => {
    if (current?.type === "heading") {
      current.text = current.text.replace(/\s+/g, " ").trim();
      if (current.text) blocks.push(current);
    } else if (current) {
      const verses = current.verses.map((v) => ({ ...v, text: v.text.replace(/\s+/g, " ").trim() })).filter((v) => v.text);
      if (verses.length) blocks.push({ ...current, verses });
    }
    current = null;
  };

  const addText = (text: string) => {
    const has = (re: RegExp) => stack.some((e) => e.classes.some((c) => re.test(c)));
    // The chapter's own big number is not part of the words.
    const top = stack[stack.length - 1];
    if (has(HIDDEN) || (top?.classes.includes("label") && stack[stack.length - 2]?.classes.includes("chapter"))) return;
    if (top?.classes.includes("yv-vlbl") || top?.classes.includes("label")) {
      number = text.trim() || number;
      return;
    }
    if (!text.trim() && !current) return;
    if (has(HEADING)) {
      if (current?.type !== "heading") {
        flush();
        current = { type: "heading", text: "" };
      }
      current.text += text;
      return;
    }
    if (current?.type !== "paragraph") {
      flush();
      const indent = stack.flatMap((e) => e.classes).map((c) => INDENTED.exec(c)).find(Boolean);
      current = { type: "paragraph", indent: indent ? Number(indent[2] ?? 1) : 0, verses: [] };
    }
    if (number !== null) {
      // Space alone before the number's words is not a verse yet.
      if (!text.trim()) return;
      current.verses.push({ number, text });
      numbered = true;
      number = null;
    } else if (current.verses.length) current.verses[current.verses.length - 1].text += text;
    else current.verses.push({ text });
  };

  for (const token of html.match(/<!--[\s\S]*?-->|<[^>]*>|[^<]+/g) ?? []) {
    if (token.startsWith("<!--")) continue;
    if (!token.startsWith("<")) {
      addText(decode(token));
      continue;
    }
    const m = /^<\s*(\/)?\s*([a-zA-Z][a-zA-Z0-9]*)/.exec(token);
    if (!m) continue;
    const tag = m[2].toLowerCase();
    if (m[1]) {
      const at = stack.map((e) => e.tag).lastIndexOf(tag);
      if (at >= 0) stack.length = at;
      if (BLOCK.has(tag)) flush();
      continue;
    }
    const attr = (name: string) => new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(token)?.slice(1).find((v) => v !== undefined);
    const classes = (attr("class") ?? "").split(/\s+/).filter(Boolean);
    if (classes.includes("yv-v")) number = attr("v") ?? number;
    if (BLOCK.has(tag)) flush();
    if (tag === "br") addText(" ");
    if (!VOID.has(tag) && !token.endsWith("/>")) stack.push({ tag, classes });
  }
  flush();
  return numbered ? blocks : null;
}
