import { expect, test } from "@playwright/test";
import { daysLeft, groupNotes } from "../../apps/destiny-one/src/lib/noteGroups";
import { addLine, addPhoto, editorText, isBlankNote, lineAt, lineEnd, lineStart, moveLines, noteFromPlain, photosForSaving, photosForShowing, photosIn, plainNote, readLines, sameNote, writeLines } from "../../apps/destiny-one/src/lib/noteHtml";
import { momentAt, stampLine } from "../../apps/destiny-one/src/lib/noteMoments";
import { placeVerse, versesIn, versesToPlace, withoutVerses } from "../../apps/destiny-one/src/lib/noteVerses";

// As the editor writes it: a tag per line of the note.
const NOTE = `<html>
<h1>Faith &amp; works</h1>
<p>James <b>2:17</b></p>
<br>
<ul data-type="checkbox">
<li checked>Read James</li>
<li>Pray</li>
</ul>
<ul>
<li>One</li>
</ul>
<ol>
<li>First</li>
<li>Second</li>
</ol>
<blockquote>
<p>Faith without works</p>
<br>
</blockquote>
<p style="text-align: center">5 &lt; 6</p>
</html>`;

test.describe("Destiny One notes", () => {
  test("reading and writing a note leaves it as it was", () => {
    expect(writeLines(readLines(NOTE))).toBe(NOTE);
    expect(readLines(NOTE)).toHaveLength(11);
    expect(sameNote(NOTE, NOTE.replace(/\n/g, ""))).toBe(true);
    expect(sameNote(NOTE, NOTE.replace("Pray", "Pray more"))).toBe(false);
  });

  test("the plain words keep lists readable, with the first line as the title", () => {
    expect(plainNote(NOTE)).toEqual({
      title: "Faith & works",
      body: "James 2:17\n\n[x] Read James\n[ ] Pray\n- One\n1. First\n2. Second\nFaith without works\n\n5 < 6",
    });
    expect(plainNote("<html>\n<br>\n<p>Late title</p>\n<p>Body</p>\n</html>")).toEqual({ title: "Late title", body: "Body" });
  });

  test("a note from before formatting opens with its headings and bullets", () => {
    const html = noteFromPlain("Sunday <1>", "# Point\n- a & b\n- c\n\nJohn 3:16\n");
    expect(html).toBe("<html>\n<h1>Sunday &lt;1&gt;</h1>\n<h2>Point</h2>\n<ul>\n<li>a &amp; b</li>\n<li>c</li>\n</ul>\n<br>\n<p>John 3:16</p>\n</html>");
    expect(plainNote(html)).toEqual({ title: "Sunday <1>", body: "Point\n- a & b\n- c\n\nJohn 3:16" });
  });

  test("a note with no words and no photo is blank", () => {
    expect(isBlankNote(noteFromPlain("", ""))).toBe(true);
    expect(readLines(noteFromPlain("", ""))).toHaveLength(1);
    expect(readLines(noteFromPlain("Title", ""))).toHaveLength(2);
    expect(isBlankNote("<html>\n<h1></h1>\n<p> &nbsp;</p>\n</html>")).toBe(true);
    expect(isBlankNote('<html>\n<p><img src="note-photos/m/a.jpg" width="10" height="10"/></p>\n</html>')).toBe(false);
    expect(isBlankNote(NOTE)).toBe(false);
  });

  test("a verse goes under the line you were on, or fills an empty one", () => {
    const html = noteFromPlain("Title", "One\n\nTwo");
    expect(plainNote(addLine(html, "John 3:16", 1).html).body).toBe("One\nJohn 3:16\n\nTwo");
    expect(plainNote(addLine(html, "John 3:16", 2).html).body).toBe("One\nJohn 3:16\nTwo");
    expect(addLine(html, "John 3:16").line).toBe(4);
    // Never in place of an empty title.
    expect(readLines(addLine(noteFromPlain("", ""), "John 3:16", 0).html).map((l) => l.inner)).toEqual(["", "John 3:16"]);
  });

  test("a photo gets its own line, with one after it to write on", () => {
    const photo = { uri: "file:///A/Documents/note-photos/m/a.jpg", width: 30, height: 20 };
    const last = addPhoto(noteFromPlain("Title", "One"), photo, 1);
    expect(last.html).toBe('<html>\n<h1>Title</h1>\n<p>One</p>\n<p><img src="note-photos/m/a.jpg" width="30" height="20"/></p>\n<br>\n</html>');
    expect(last.line).toBe(3);
    const between = addPhoto(noteFromPlain("Title", "One\nTwo"), photo, 1);
    expect(editorText(between.html)).toBe("Title\nOne\n\uFFFC\nTwo");
    expect(between.line).toBe(3);
  });

  test("moving lines carries their list with them, and stops at either end", () => {
    const html = noteFromPlain("Title", "One\n- a\n- b");
    expect(plainNote(moveLines(html, 2, 2, -1) ?? "").body).toBe("- a\nOne\n- b");
    expect(plainNote(moveLines(html, 1, 2, 1) ?? "").body).toBe("- b\nOne\n- a");
    expect(moveLines(html, 0, 1, -1)).toBeNull();
    expect(moveLines(html, 3, 3, 1)).toBeNull();
  });

  test("places in the text match lines", () => {
    const text = "Title\nOne\n\nTwo";
    expect([0, 5, 6, 9, 10, 11].map((at) => lineAt(text, at))).toEqual([0, 0, 1, 1, 2, 3]);
    expect([0, 1, 2, 3].map((line) => lineEnd(text, line))).toEqual([5, 9, 10, 14]);
    expect([0, 1, 2, 3].map((line) => lineStart(text, line))).toEqual([0, 6, 10, 11]);
    expect(editorText(noteFromPlain("Title", "One\n\nTwo"))).toBe(text);
    // No list markers, and a photo is one character.
    expect(editorText('<html>\n<ul>\n<li>a &amp; <b>b</b></li>\n</ul>\n<p>x<img src="note-photos/m/a.jpg" width="1" height="1"/></p>\n</html>')).toBe("a & b\nx\uFFFC");
  });

  test("photos are saved without the app's folder, which iOS moves", () => {
    const shown = '<html>\n<p>a<img src="file:///var/A/Documents/note-photos/m1/x.jpg" width="10" height="20"/></p>\n</html>';
    const saved = photosForSaving(shown);
    expect(saved).toContain('src="note-photos/m1/x.jpg"');
    expect(photosIn(saved)).toEqual(["note-photos/m1/x.jpg"]);
    expect(photosIn(shown)).toEqual(["note-photos/m1/x.jpg"]);
    expect(photosForShowing(saved, "file:///var/A/Documents")).toBe(shown);
    expect(photosForSaving(saved)).toBe(saved);
  });

  test("the list is split by when notes were last changed", () => {
    const now = new Date(2026, 11, 24, 9);
    const at = (y: number, m: number, d: number) => ({ updatedAt: new Date(y, m, d, 22).toISOString() });
    const groups = groupNotes([at(2026, 11, 24), at(2026, 11, 23), at(2026, 11, 18), at(2026, 11, 1), at(2026, 9, 4), at(2026, 9, 1), at(2025, 5, 1)], now);
    expect(groups.map((g) => [g.label, g.notes.length])).toEqual([["Today", 1], ["Yesterday", 1], ["Previous 7 days", 1], ["Previous 30 days", 1], ["October", 2], ["2025", 1]]);
  });

  test("pinned notes come first, whatever their date", () => {
    const now = new Date(2026, 11, 24, 9);
    const note = (d: number, pinned = false) => ({ updatedAt: new Date(2026, 11, d, 8).toISOString(), pinned });
    expect(groupNotes([note(24), note(23), note(10, true)], now).map((g) => [g.label, g.notes.length])).toEqual([["Pinned", 1], ["Today", 1], ["Yesterday", 1]]);
  });

  test("a deleted note has 30 days", () => {
    const now = Date.parse("2026-12-31T12:00:00Z");
    expect(daysLeft("2026-12-31T12:00:00Z", now)).toBe(30);
    expect(daysLeft("2026-12-01T13:00:00Z", now)).toBe(1);
    expect(daysLeft("2026-12-01T12:00:00Z", now)).toBe(0);
  });
});

test.describe("Destiny One notes: verses in place", () => {
  const none = new Set<string>();
  const found = (body: string, skip = none) => versesToPlace(noteFromPlain("Romans 8:1 title", body), skip).map((v) => [v.line, v.passageId, v.alone]);

  test("finds typed verses, but not in the title, and not whole chapters or long passages", () => {
    expect(found("John 3:16\nHe quoted Rom 8:28-30 twice\n- Psalm 23:1")).toEqual([[1, "JHN.3.16", true], [2, "ROM.8.28-30", false], [3, "PSA.23.1", true]]);
    expect(found("Romans 8\nPsalm 119:1-40")).toEqual([]);
    expect(found("John 3:16\nJohn 3:16")).toEqual([[1, "JHN.3.16", true]]);
    expect(found("John 3:16", new Set(["JHN.3.16"]))).toEqual([]);
  });

  test("leaves quotes and numbered lists alone", () => {
    expect(versesToPlace("<html>\n<h1>T</h1>\n<blockquote>\n<p>John 3:16</p>\n</blockquote>\n<ol>\n<li>John 1:1</li>\n</ol>\n</html>", none)).toEqual([]);
  });

  const verse = { words: "For God  so\nloved & gave", source: "John 3:16 NIVUK" };
  const kept = [{ passageId: "JHN.3.16", source: verse.source, copyright: "©" }];

  test("puts the words under the line, with somewhere to carry on", () => {
    const end = placeVerse(noteFromPlain("T", "John 3:16"), 1, verse);
    expect(editorText(end.html)).toBe("T\nJohn 3:16\nFor God so loved & gave\nJohn 3:16 NIVUK\n");
    expect(end.next).toBe(4);
    expect(end.html).toContain("<blockquote>\n<p>For God so loved &amp; gave</p>");
    const middle = placeVerse(noteFromPlain("T", "John 3:16\nafter"), 1, verse);
    expect(editorText(middle.html)).toBe("T\nJohn 3:16\nFor God so loved & gave\nJohn 3:16 NIVUK\nafter");
    // A second one on the same line goes after the first.
    const second = placeVerse(middle.html, 1, { words: "Jesus wept.", source: "John 11:35 NIVUK" });
    expect(editorText(second.html).split("\n").slice(3, 6)).toEqual(["John 3:16 NIVUK", "Jesus wept.", "John 11:35 NIVUK"]);
    // And isn't found again in its own quote.
    expect(versesToPlace(middle.html, new Set(["JHN.3.16"]))).toEqual([]);
  });

  test("keeps the copyright only while the verse is there, and leaves the words out of a message", () => {
    const html = placeVerse(noteFromPlain("T", "John 3:16\nafter"), 1, verse).html;
    expect(versesIn(html, kept)).toEqual(kept);
    expect(plainNote(withoutVerses(html, kept)).body).toBe("John 3:16\nafter");
    expect(versesIn(withoutVerses(html, kept), kept)).toEqual([]);
    // Someone's own quote stays.
    const own = "<html>\n<h1>T</h1>\n<blockquote>\n<p>Mine</p>\n</blockquote>\n</html>";
    expect(withoutVerses(own, kept)).toBe(own);
  });
});

test.describe("Destiny One notes: sermon timestamps", () => {
  const moment = { episodeId: "ep/1&2", at: 754.6 };
  const note = noteFromPlain("Title", "Grace\n- point");

  test("marks the line, and finds the moment from either end of the time", () => {
    const { html, line, shift } = stampLine(note, 1, moment, "12:34");
    expect([line, shift]).toEqual([1, 6]);
    expect(editorText(html)).toBe("Title\n12:34 Grace\npoint");
    const start = lineStart(editorText(html), 1);
    for (const at of [0, 3, 5]) expect(momentAt(html, start + at)).toEqual({ episodeId: "ep/1&2", at: 754 });
    for (const at of [-1, 6, 11, 14]) expect(momentAt(html, start + at)).toBeNull();
  });

  test("a line has one, and the title none", () => {
    const once = stampLine(note, 2, moment, "12:34").html;
    const twice = stampLine(once, 2, { ...moment, at: 3700 }, "1:01:40");
    expect(editorText(twice.html)).toBe("Title\nGrace\n1:01:40 point");
    expect(twice.shift).toBe(2);
    const title = stampLine(noteFromPlain("Title", "Grace"), 0, moment, "12:34");
    expect(editorText(title.html)).toBe("Title\n12:34 \nGrace");
    expect(title.line).toBe(1);
  });

  test("an ordinary link isn't a moment", () => {
    expect(momentAt('<html>\n<p><a href="https://destiny.org">12:34</a></p>\n</html>', 2)).toBeNull();
  });
});
