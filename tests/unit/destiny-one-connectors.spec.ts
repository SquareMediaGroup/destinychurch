import { expect, test } from "@playwright/test";
import { searchReferences, searchTheme, withoutVerseWords } from "../../lib/connectors/bibleSearch";
import { ownDescription } from "../../lib/connectors/sermonDescription";

// DestinyAI's YouVersion connector: what leaves for YouVersion, and what comes back.

test("a theme is a few plain words, never a member's sentence, number or address", () => {
  expect(searchTheme("peace")).toBe("peace");
  expect(searchTheme("  God's   love ")).toBe("God's love");
  expect(searchTheme("anxiety about my exams next Tuesday at Conyers")).toBe("anxiety about my exams");
  expect(searchTheme("fear 07700 900123")).toBe("fear");
  expect(searchTheme("x".repeat(200)).length).toBeLessThanOrEqual(60);
  expect(searchTheme(undefined)).toBe("");
  expect(searchTheme("?!")).toBe("");
});

test("search results become readable references", () => {
  expect(searchReferences({ verses: [{ reference: "JHN.3.16" }, { reference: "1JN.4.8" }] })).toEqual(["John 3:16", "1 John 4:8"]);
});

test("anything that isn't a passage we know is dropped", () => {
  expect(searchReferences({ verses: [{ reference: "XYZ.1.1" }, { reference: 5 }, null, {}, { reference: "PSA.23.1" }] })).toEqual(["Psalm 23:1"]);
  expect(searchReferences({ verses: [] })).toEqual([]);
  expect(searchReferences(null)).toEqual([]);
  expect(searchReferences({ error: "nope" })).toEqual([]);
});

const JOHN = "For God so loved the world that he gave his one and only Son, that whoever believes in him shall not perish but have eternal life.";

test("an answer that retells the verse loses that sentence: the card has the real words", () => {
  // What DestinyAI really said on 16 December 2026.
  const said =
    "John 3:16 says that God loved the world so much that He gave His only Son, so that whoever believes in Him shall not perish but have eternal life. It's a key verse about God's love and salvation.";
  expect(withoutVerseWords(said, JOHN, "John 3:16")).toBe("Here's John 3:16. It's a key verse about God's love and salvation.");
  expect(withoutVerseWords(`"${JOHN}"`, JOHN, "John 3:16")).toBe("Here's John 3:16.");
});

test("an answer that only names the verse is left alone", () => {
  const fine = "Here's John 3:16.\n\nYour Connect Group is a great place to talk about it.";
  expect(withoutVerseWords(fine, JOHN, "John 3:16")).toBe(fine);
  expect(withoutVerseWords("Here's John 11:35.", "Jesus wept.", "John 11:35")).toBe("Here's John 11:35.");
});

test("a sermon's description leaves out the welcome text every video has", () => {
  const welcome = "Welcome to Destiny Church's live stream!\n\nJoin us in prayer and worship, and let's grow together in faith!";
  const archive = [
    { id: "a", description: `${welcome}\n\n#DestinyChurch #Carols` },
    { id: "b", description: `${welcome}\nHow Barnabas encouraged the early church.\n#DestinyChurch` },
    { id: "c", description: welcome },
  ];
  expect(ownDescription(archive[0], archive)).toBe("");
  expect(ownDescription(archive[1], archive)).toBe("How Barnabas encouraged the early church.");
});
