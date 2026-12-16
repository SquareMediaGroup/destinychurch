import { expect, test } from "@playwright/test";
import { searchReferences, searchTheme } from "../../lib/connectors/bibleSearch";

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
