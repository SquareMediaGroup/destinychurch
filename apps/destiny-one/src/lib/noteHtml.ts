// The words of a sermon note, as the editor (react-native-enriched-html) writes
// them: simple HTML, one tag per line of the note, so line 3 of the note is the
// third block here. This reads and rewrites those lines without a DOM. Pure, so
// it's unit-tested (tests/unit/destiny-one-notes.spec.ts).
//
// The first line with words in it is the note's title, as in Apple Notes.

type Wrapper = "ul" | "ol" | "blockquote" | "codeblock";
type Tag = "p" | "li" | "h1" | "h2" | "h3" | "h4" | "h5" | "h6" | "br";

export interface NoteLine {
  /** The list or quote it sits in, with its attributes (a checklist is a `ul` with one). */
  wrapper: { tag: Wrapper; attrs: string } | null;
  tag: Tag;
  attrs: string;
  /** What's inside the line's own tag: words, bold, links, photos. */
  inner: string;
}

const BLOCKS = /<(ul|ol|blockquote|codeblock)(\s[^>]*)?>|<\/(ul|ol|blockquote|codeblock)>|<(p|li|h[1-6])(\s[^>]*)?>([\s\S]*?)<\/\4>|<br\s*\/?>/g;

export function readLines(html: string): NoteLine[] {
  const lines: NoteLine[] = [];
  let wrapper: NoteLine["wrapper"] = null;
  for (const m of html.matchAll(BLOCKS)) {
    if (m[1]) wrapper = { tag: m[1] as Wrapper, attrs: m[2] ?? "" };
    else if (m[3]) wrapper = null;
    else if (m[4]) lines.push({ wrapper, tag: m[4] as Tag, attrs: m[5] ?? "", inner: m[6] });
    else lines.push({ wrapper, tag: "br", attrs: "", inner: "" });
  }
  return lines;
}

const sameWrapper = (a: NoteLine["wrapper"], b: NoteLine["wrapper"]) => a?.tag === b?.tag && a?.attrs === b?.attrs;

export function writeLines(lines: NoteLine[]): string {
  const out = ["<html>"];
  let open: NoteLine["wrapper"] = null;
  for (const line of lines) {
    if (!sameWrapper(open, line.wrapper)) {
      if (open) out.push(`</${open.tag}>`);
      if (line.wrapper) out.push(`<${line.wrapper.tag}${line.wrapper.attrs}>`);
      open = line.wrapper;
    }
    out.push(line.tag === "br" ? "<br>" : `<${line.tag}${line.attrs}>${line.inner}</${line.tag}>`);
  }
  if (open) out.push(`</${open.tag}>`);
  out.push("</html>");
  return out.join("\n");
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

export function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function unescapeHtml(text: string): string {
  return text.replace(/&(?:#(\d+)|#x([0-9a-f]+)|([a-z]+));/gi, (whole, dec: string | undefined, hex: string | undefined, name: string | undefined) => {
    if (name) return ENTITIES[name.toLowerCase()] ?? whole;
    const code = parseInt(dec ?? hex ?? "", dec ? 10 : 16);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });
}

const words = (inner: string) => unescapeHtml(inner.replace(/<[^>]*>/g, ""));

/** A line's words, without its formatting. */
export const lineText = (line: NoteLine) => words(line.inner);

/** The note as the editor counts it, for places in it: a line each, and a photo as one character. */
export function editorText(html: string): string {
  return readLines(html)
    .map((l) => words(l.inner.replace(/<img\s[^>]*>/g, "\uFFFC")))
    .join("\n");
}

const isChecklist = (line: NoteLine) => line.wrapper?.tag === "ul" && line.wrapper.attrs.includes("checkbox");

/** The note without its formatting, for searching, the list of notes, finding verses and sending to a chat. */
export function plainNote(html: string): { title: string; body: string } {
  const lines = readLines(html);
  const first = lines.findIndex((l) => words(l.inner).trim());
  if (first < 0) return { title: "", body: "" };
  let number = 0;
  const body = lines.slice(first + 1).map((line) => {
    const text = words(line.inner);
    number = line.wrapper?.tag === "ol" ? number + 1 : 0;
    if (line.wrapper?.tag === "ol") return `${number}. ${text}`;
    if (isChecklist(line)) return `${/\schecked/.test(line.attrs) ? "[x]" : "[ ]"} ${text}`;
    if (line.wrapper?.tag === "ul") return `- ${text}`;
    return text;
  });
  return { title: words(lines[first].inner).trim(), body: body.join("\n").trim() };
}

/** True when there's nothing worth keeping: no words and no photos. */
export function isBlankNote(html: string): boolean {
  return readLines(html).every((l) => !words(l.inner).trim() && !/<img\s/.test(l.inner));
}

/** A note from before formatting ("# " a heading, "- " a bullet), or one just started, for the editor. */
export function noteFromPlain(title: string, body: string): string {
  const line = (tag: Tag, text: string, wrapper: NoteLine["wrapper"] = null): NoteLine => (text || wrapper ? { wrapper, tag, attrs: "", inner: escapeHtml(text) } : { wrapper: null, tag: "br", attrs: "", inner: "" });
  // Nothing at all is one empty line, for the title. A title alone has one under it to start writing on.
  if (!title && !body.trim()) return writeLines([line("p", "")]);
  const rows = body.replace(/\s+$/, "").split("\n");
  return writeLines([
    line("h1", title),
    ...rows.map((row) => {
      const heading = /^#+\s+(.*)$/.exec(row);
      if (heading) return line("h2", heading[1]);
      const bullet = /^[-*•]\s+(.*)$/.exec(row);
      if (bullet) return line("li", bullet[1], { tag: "ul", attrs: "" });
      return line("p", row);
    }),
  ]);
}

/** Two copies of the same note, whatever line breaks sit between the tags. */
export function sameNote(a: string, b: string): boolean {
  return a === b || writeLines(readLines(a)) === writeLines(readLines(b));
}

/** Which line of the note `offset` is on, in its `editorText`. */
export function lineAt(text: string, offset: number): number {
  return text.slice(0, offset).split("\n").length - 1;
}

/** Where line `index` starts, in its `editorText`. */
export function lineStart(text: string, index: number): number {
  return index > 0 ? lineEnd(text, index - 1) + 1 : 0;
}

/** Where line `index` ends, in its `editorText`. */
export function lineEnd(text: string, index: number): number {
  return text.split("\n").slice(0, index + 1).join("\n").length;
}

/** Puts a new line under line `after` (the end when it isn't given), or in place of an empty one there. */
function insert(lines: NoteLine[], inner: string, after?: number): number {
  const added: NoteLine = { wrapper: null, tag: "p", attrs: "", inner };
  const at = Math.min(Math.max(after ?? lines.length - 1, 0), Math.max(lines.length - 1, 0));
  const here = lines[at];
  // The title's own line stays the title's.
  if (here && at > 0 && !here.inner && !here.wrapper) lines[at] = added;
  else lines.splice(at + 1, 0, added);
  return lines.indexOf(added);
}

/** Adds a line of words, and says which line it became. */
export function addLine(html: string, text: string, after?: number): { html: string; line: number } {
  const lines = readLines(html);
  const line = insert(lines, escapeHtml(text), after);
  return { html: writeLines(lines), line };
}

/** Swaps lines `from` to `to` with the one above (-1) or below (1). Null when they're already at that end. */
export function moveLines(html: string, from: number, to: number, by: -1 | 1): string | null {
  const lines = readLines(html);
  if (from < 0 || to >= lines.length || from + by < 0 || to + by >= lines.length) return null;
  const [passed] = lines.splice(by < 0 ? from - 1 : to + 1, 1);
  lines.splice(by < 0 ? to : from, 0, passed);
  return writeLines(lines);
}

// ── Photos ──────────────────────────────────────────────────────────────────
// Saved as "note-photos/<member>/<file>". iOS moves the app's folder between
// updates, so the full path is only put back when the note is opened.

export const PHOTO_FOLDER = "note-photos";

export function photosForSaving(html: string): string {
  return html.replace(/(<img\s[^>]*src=")[^"]*\/(note-photos\/[^"]+")/g, "$1$2");
}

export function photosForShowing(html: string, documents: string): string {
  const base = documents.endsWith("/") ? documents : `${documents}/`;
  return html.replace(/(<img\s[^>]*src=")(note-photos\/)/g, (_m, start: string, folder: string) => `${start}${base}${folder}`);
}

/** Adds a photo on a line of its own, with a line after it to carry on writing on: `line` is that one. */
export function addPhoto(html: string, photo: { uri: string; width: number; height: number }, after?: number): { html: string; line: number } {
  const lines = readLines(html);
  const at = insert(lines, `<img src="${escapeHtml(photo.uri)}" width="${photo.width}" height="${photo.height}"/>`, after);
  if (at === lines.length - 1) lines.push({ wrapper: null, tag: "br", attrs: "", inner: "" });
  return { html: photosForSaving(writeLines(lines)), line: at + 1 };
}

/** The saved photos a note uses, in order. */
export function photosIn(html: string): string[] {
  return [...html.matchAll(/<img\s[^>]*src="(?:[^"]*\/)?(note-photos\/[^"]+)"/g)].map((m) => m[1]);
}

