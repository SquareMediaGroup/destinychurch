import { expect, test } from "@playwright/test";
import { BIBLE_BOOKS, findReference } from "../../packages/shared/src/destinyOne/bible";
import { NEW_TESTAMENT_BOOKS, OLD_TESTAMENT_BOOKS, pickedReference, searchBooks, verseCount } from "../../packages/shared/src/destinyOne/bibleVerses";

const book = (id: string) => BIBLE_BOOKS.find((b) => b.id === id)!;

test("every chapter has its verses, and they add up to the whole Bible", () => {
  let total = 0;
  for (const b of BIBLE_BOOKS) {
    for (let c = 1; c <= b.chapters; c++) {
      expect(verseCount(b.id, c), `${b.name} ${c}`).toBeGreaterThan(0);
      total += verseCount(b.id, c);
    }
    expect(verseCount(b.id, b.chapters + 1)).toBe(0);
  }
  expect(total).toBe(31_102);
  expect([OLD_TESTAMENT_BOOKS.length, NEW_TESTAMENT_BOOKS.length]).toEqual([39, 27]);
  expect(verseCount("JHN", 3)).toBe(36);
  expect(verseCount("PSA", 119)).toBe(176);
});

test("whatever is picked is the passage the message's card shows", () => {
  for (const b of BIBLE_BOOKS) {
    for (let c = 1; c <= b.chapters; c++) {
      const last = verseCount(b.id, c);
      for (const [start, end] of [[1, null], [last, null], [1, 2], [1, last]] as const) {
        const ref = findReference(pickedReference(b, c, start, end));
        const ranged = end !== null && end > start;
        expect(ref?.passageId, `${b.name} ${c}:${start}-${end}`).toBe(`${b.id}.${c}.${start}${ranged ? `-${end}` : ""}`);
      }
      const whole = findReference(pickedReference(b, c, null, null));
      expect([whole?.book, whole?.chapter], `${b.name} ${c}`).toEqual([b.id, c]);
    }
  }
});

test("a whole chapter reads naturally where a message understands it", () => {
  expect(pickedReference(book("PSA"), 23, null, null)).toBe("Psalm 23");
  expect(pickedReference(book("MRK"), 4, null, null)).toBe("Mark 4:1-41");
  expect(pickedReference(book("JUD"), 1, null, null)).toBe("Jude 1:1-25");
});

test("finding a book", () => {
  const names = (q: string) => searchBooks(q).map((b) => b.name);
  expect(names("cor")).toEqual(["1 Corinthians", "2 Corinthians"]);
  expect(names("1 j")).toEqual(["1 John"]);
  expect(names("1john")).toEqual(["1 John"]);
  expect(names("psalms")).toEqual(["Psalm"]);
  expect(names("")).toHaveLength(66);
  expect(names("zzz")).toEqual([]);
});
