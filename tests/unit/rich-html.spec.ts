import { test, expect } from "@playwright/test";
import { sanitizeRichHtml } from "../../lib/richHtml";
import { BLOCK_RE, encodeProps, unescapeAttr } from "../../components/blocks/serialize";

/**
 * Rich text saved by anyone but a Super Admin goes through sanitizeRichHtml.
 * Public pages share an origin with /admin, so a script that survived here
 * would run with the access of the next admin to open the page.
 */

const block = (name: string, props: unknown) =>
  `<div data-block="${name}" data-block-version="1" data-props="${encodeProps(props)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")}"></div>`;

const propsOf = (html: string) => [...html.matchAll(BLOCK_RE)].map((m) => JSON.parse(unescapeAttr(m[3])));

test.describe("sanitizeRichHtml", () => {
  test("removes everything that can run script", () => {
    for (const bad of [
      "<script>alert(1)</script>",
      "<img src=x onerror=alert(1)>",
      "<svg onload=alert(1)></svg>",
      '<a href="javascript:alert(1)">x</a>',
      '<a href="java\tscript:alert(1)">x</a>',
      '<iframe src="javascript:alert(1)"></iframe>',
      '<iframe srcdoc="<script>alert(1)</script>"></iframe>',
      '<iframe src="data:text/html,<script>alert(1)</script>"></iframe>',
      '<form action="https://evil.example"><input name="password"></form>',
      '<math><mtext><table><mglyph><style><img src=x onerror=alert(1)></style></mglyph></table></mtext></math>',
      '<div data-html-embed="true"><script>alert(1)</script></div>',
      "<img src=x onerror=alert(1) ",
      '<object data="x"></object><embed src="x"><base href="//evil.example"><meta http-equiv="refresh" content="0">',
    ]) {
      const out = sanitizeRichHtml(`<p>ok</p>${bad}`);
      expect(out).toContain("<p>ok</p>");
      expect(out).not.toMatch(/<(script|svg|math|style|form|input|object|embed|base|meta)\b/i);
      expect(out).not.toMatch(/<[^>]*\s(on\w+|srcdoc)\s*=/i);
      expect(out).not.toMatch(/<[^>]*(javascript|data):/i);
    }
  });

  test("keeps what the editor writes", () => {
    const html =
      '<h2 style="text-align: center">Hi</h2><p><strong>Bold</strong> <mark>lit</mark> <u>u</u> <a target="_blank" rel="noopener noreferrer" href="https://example.com/?a=1">link</a></p><ul><li><p>One</p></li></ul>';
    expect(sanitizeRichHtml(html)).toBe(html);
  });

  test("keeps images, YouTube and https embeds", () => {
    const out = sanitizeRichHtml(
      '<img class="rounded-xl" src="https://cdn.example/a.jpg" alt="A"><div data-youtube-video=""><iframe width="640" height="360" allowfullscreen="true" src="https://www.youtube-nocookie.com/embed/abc"></iframe></div>',
    );
    expect(out).toContain('src="https://cdn.example/a.jpg"');
    expect(out).toContain("data-youtube-video");
    expect(out).toContain('src="https://www.youtube-nocookie.com/embed/abc"');
  });

  test("leaves other blocks byte for byte", () => {
    const faq = block("faq", { heading: 'Q & A "x" <b>', items: [] });
    expect(sanitizeRichHtml(`<p>a</p>${faq}<p>b</p>`)).toBe(`<p>a</p>${faq}<p>b</p>`);
  });

  test("cleans the code in an embed block and keeps the block readable", () => {
    const html = '<iframe src="https://maps.example/x"></iframe><script src="https://evil.example/x.js"></script><img src=x onerror=alert(1)>';
    const [props] = propsOf(sanitizeRichHtml(block("embed", { html, size: "wide" })));
    expect(props.size).toBe("wide");
    expect(props.html).toContain("https://maps.example/x");
    expect(props.html).not.toMatch(/script|onerror/);
  });

  test("keeps an embed the page already had, but not a new one beside it", () => {
    const old = block("embed", { html: '<script src="https://trusted.example/w.js"></script>' });
    const added = block("embed", { html: "<script>alert(1)</script>" });
    const out = propsOf(sanitizeRichHtml(`<p>typo fixed</p>${old}${added}`, [null, `<p>typo</p>${old}`]));
    expect(out[0].html).toContain("trusted.example");
    expect(out[1].html).toBe("");
  });

  test("a block marker hidden in an attribute can't smuggle markup through", () => {
    const out = sanitizeRichHtml(`<p title='${block("faq", {})}'><img src=x onerror=alert(1)>'>x</p>`);
    expect(out).not.toMatch(/<[^>]*\son\w+\s*=/i);
  });

  test("cleaning twice changes nothing more", () => {
    const once = sanitizeRichHtml(`<p>Tea &amp; cake<br>5 &lt; 6</p>${block("embed", { html: '<b onclick="x">hi & "you"</b>' })}`);
    expect(sanitizeRichHtml(once)).toBe(once);
  });
});
