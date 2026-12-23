// Cleans rich text (posts, training, jobs, products) before it is stored.
//
// Public pages render this HTML as written, on the same origin as /admin. So a
// script saved by someone with one limited role would run with the access of
// whichever admin opened the page next. Only a Super Admin can store scripts;
// everyone else's HTML goes through here. lib/richHtml.server.ts decides who.
//
// Kept: formatting, links, images, tables, video, and https iframes (another
// origin's iframe can't reach our pages). Dropped: scripts, event handlers,
// forms, srcdoc, and javascript: links.

import sanitizeHtml from "sanitize-html";
import { BLOCK_RE, encodeProps, unescapeAttr } from "@/components/blocks/serialize";

const OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [
    "h1", "h2", "h3", "h4", "h5", "h6", "p", "br", "hr", "div", "span", "section", "article", "figure", "figcaption",
    "strong", "b", "em", "i", "u", "s", "del", "mark", "small", "sub", "sup", "blockquote", "pre", "code",
    "ul", "ol", "li", "dl", "dt", "dd", "a", "img", "picture", "source", "video", "audio", "track", "iframe",
    "table", "caption", "colgroup", "col", "thead", "tbody", "tfoot", "tr", "th", "td", "details", "summary",
  ],
  allowedAttributes: {
    "*": ["class", "style", "id", "title", "role", "aria-*", "lang", "dir", "data-html-embed", "data-youtube-video", "data-type"],
    a: ["href", "target", "rel", "download"],
    img: ["src", "srcset", "sizes", "alt", "width", "height", "loading"],
    source: ["src", "srcset", "sizes", "type", "media"],
    video: ["src", "poster", "controls", "width", "height", "loop", "muted", "playsinline", "preload"],
    audio: ["src", "controls", "loop", "preload"],
    track: ["src", "kind", "srclang", "label", "default"],
    iframe: ["src", "width", "height", "allow", "allowfullscreen", "frameborder", "scrolling", "loading", "referrerpolicy", "name"],
    ol: ["start", "type"],
    col: ["span"],
    colgroup: ["span"],
    th: ["colspan", "rowspan", "scope"],
    td: ["colspan", "rowspan"],
    details: ["open"],
  },
  allowedSchemes: ["http", "https", "mailto", "tel", "sms"],
  allowedSchemesByTag: { iframe: ["https"] },
  allowedSchemesAppliedToAttributes: ["href", "src", "cite", "poster"],
  allowIframeRelativeUrls: false,
  // Styles are kept as typed: the editor writes text-align, and embeds use
  // inline styles for their size. CSS can't run script.
  parseStyleAttributes: false,
};

const clean = (html: string) => sanitizeHtml(html, OPTIONS);

/** The embed code inside a serialised embed block, or null if it can't be read. */
function embedHtml(rawProps: string): { props: Record<string, unknown>; html: string } | null {
  try {
    const props = JSON.parse(unescapeAttr(rawProps)) as Record<string, unknown> | null;
    return props && typeof props.html === "string" ? { props, html: props.html } : null;
  } catch {
    return null;
  }
}

const escapeAttr = (value: string) => value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/\u00a0/g, "&nbsp;");

/**
 * Cleans stored rich text, keeping content blocks intact.
 *
 * `stored` is what the row already holds. An embed block already there (a Super
 * Admin's) is kept exactly, so somebody fixing a typo doesn't break the page.
 */
export function sanitizeRichHtml(html: string, stored: readonly (string | null | undefined)[] = []): string {
  const approved = new Set<string>();
  for (const old of stored) {
    for (const [, name, , raw] of (old ?? "").matchAll(BLOCK_RE)) {
      const embed = name === "embed" ? embedHtml(raw) : null;
      if (embed) approved.add(embed.html);
    }
  }

  // Split exactly where RichContent does, so what is cleaned here is what it renders.
  let out = "";
  let cursor = 0;
  for (const match of html.matchAll(BLOCK_RE)) {
    const [full, name, version, raw] = match;
    const start = match.index ?? 0;
    out += clean(html.slice(cursor, start));
    const embed = name === "embed" ? embedHtml(raw) : null;
    if (embed && !approved.has(embed.html)) {
      const props = escapeAttr(encodeProps({ ...embed.props, html: clean(embed.html) }));
      out += `<div data-block="embed" data-block-version="${version}" data-props="${props}"></div>`;
    } else {
      // Every other block renders its props as text or through safeUrl.
      out += full;
    }
    cursor = start + full.length;
  }
  return out + clean(html.slice(cursor));
}
