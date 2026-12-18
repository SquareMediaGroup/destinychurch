import { expect, test } from "@playwright/test";
import { passageBlocks } from "../../packages/shared/src/destinyOne/bibleLayout";

test("headings, verse numbers and paragraphs", () => {
  const html = `<div><div class="s1 yv-h">Faith in action</div><div class="p"><span class="yv-v" v="1"></span><span class="yv-vlbl">1</span>Now faith is <span class="nd">confidence</span>.<span class="f note"><span class="ft">A footnote</span></span> <span class="yv-v" v="2"></span><span class="yv-vlbl">2</span>This is what the ancients&#8217; were commended for.</div></div>`;
  expect(passageBlocks(html)).toEqual([
    { type: "heading", text: "Faith in action" },
    { type: "paragraph", indent: 0, verses: [{ number: "1", text: "Now faith is confidence." }, { number: "2", text: "This is what the ancients’ were commended for." }] },
  ]);
});

test("poetry keeps its lines and indents, and a verse can run on", () => {
  const html = `<div class="chapter"><div class="label">23</div><div class="q1"><span class="yv-v" v="1">The Lord is my shepherd,</span></div><div class="q2">I lack nothing.</div></div>`;
  expect(passageBlocks(html)).toEqual([
    { type: "paragraph", indent: 1, verses: [{ number: "1", text: "The Lord is my shepherd," }] },
    { type: "paragraph", indent: 2, verses: [{ text: "I lack nothing." }] },
  ]);
});

test("unknown markup gives nothing, so plain text is shown", () => {
  expect(passageBlocks("<p>Just words</p>")).toBeNull();
});
