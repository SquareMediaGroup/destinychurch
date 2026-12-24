import { expect, test } from "@playwright/test";
import { groupNotes } from "../../apps/destiny-one/src/lib/noteGroups";
import { addLine, addPhoto, editorText, isBlankNote, lineAt, lineEnd, lineStart, moveLines, noteFromPlain, photosForSaving, photosForShowing, photosIn, plainNote, readLines, sameNote, writeLines } from "../../apps/destiny-one/src/lib/noteHtml";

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
});
