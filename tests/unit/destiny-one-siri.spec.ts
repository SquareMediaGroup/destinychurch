import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test, expect } from "@playwright/test";
import type { D1ServingSlot } from "../../packages/shared/src/destinyOne/types";
import { BIBLE_BOOKS } from "../../packages/shared/src/destinyOne/bible";
import { nextChecklist, readSiriRequest, SIRI_REQUEST_MS } from "../../apps/destiny-one/src/lib/siriShortcuts";

/**
 * Siri shortcuts in Destiny One. The Swift side can't be run here, but what it
 * hands to JavaScript can, and so can the parts that must match across the two.
 */

const swift = (file: string) => readFileSync(join(__dirname, "../../apps/destiny-one/app-intents", file), "utf8");
const now = 1_800_000_000_000;
const ask = (name: string, params: Record<string, unknown> = {}, age = 0) => readSiriRequest({ id: "A1", name, params, createdAt: now - age }, now);

test.describe("what Siri asked for", () => {
  test("each request the app understands", () => {
    expect(ask("startNotes")).toEqual({ kind: "startNotes", noteId: "siri-A1" });
    expect(ask("openChecklist")).toEqual({ kind: "openChecklist" });
    expect(ask("openVerse")).toEqual({ kind: "openVerse" });
    expect(ask("playChapter", { chapterId: "JHN.3" })).toEqual({ kind: "playChapter", chapterId: "JHN.3" });
    expect(ask("openEvent", { slug: "alpha-at-destiny" })).toEqual({ kind: "openEvent", slug: "alpha-at-destiny" });
  });

  test("anything malformed or unknown is dropped", () => {
    expect(ask("playChapter")).toBeNull();
    expect(ask("playChapter", { chapterId: "JHN.99" })).toBeNull();
    expect(ask("playChapter", { chapterId: "JHN.3.16" })).toBeNull();
    expect(ask("openEvent", { slug: "" })).toBeNull();
    expect(ask("deleteEverything")).toBeNull();
  });

  test("an old request doesn't open a screen later on", () => {
    expect(ask("openVerse", {}, SIRI_REQUEST_MS)).not.toBeNull();
    expect(ask("openVerse", {}, SIRI_REQUEST_MS + 1)).toBeNull();
  });
});

test.describe("which checklist", () => {
  const slot = (checklistSlug: string, serviceDate: string) => ({ checklistSlug, serviceDate }) as D1ServingSlot;

  test("the next service's, whatever order they come in", () => {
    expect(nextChecklist([slot("sound", "2027-01-10"), slot("welcome", "2027-01-03")])).toEqual({ slug: "welcome", date: "2027-01-03" });
  });

  test("the list, when there isn't one answer", () => {
    expect(nextChecklist([slot("sound", "2027-01-03"), slot("welcome", "2027-01-03")])).toBeNull();
    expect(nextChecklist([])).toBeNull();
    expect(nextChecklist(null)).toBeNull();
    expect(nextChecklist(undefined)).toBeNull();
  });
});

test.describe("the Swift side matches", () => {
  test("Bible books: ids, names and chapter counts", () => {
    const source = swift("PlayBibleChapterIntent.swift");
    const ids = new Map([...source.matchAll(/^ {2}case (\w+) = "(\w+)"$/gm)].map((m) => [m[1], m[2]]));
    const names = new Map([...source.matchAll(/^ {4}\.(\w+): "([^"]+)",$/gm)].map((m) => [m[1], m[2]]));
    const chapters = new Map([...source.matchAll(/^ {4}case \.(\w+): (\d+)$/gm)].map((m) => [m[1], Number(m[2])]));
    expect([...ids].map(([key, id]) => ({ id, name: names.get(key), chapters: chapters.get(key) }))).toEqual(BIBLE_BOOKS.map(({ id, name, chapters: c }) => ({ id, name, chapters: c })));
  });

  test("every request it sends is one the app understands", () => {
    const sent = ["EventIntents.swift", "OpenAppIntents.swift", "PlayBibleChapterIntent.swift"].flatMap((f) => [...swift(f).matchAll(/dispatch\(name: "(\w+)"/g)].map((m) => m[1]));
    expect(sent.sort()).toEqual(["openChecklist", "openEvent", "openVerse", "playChapter", "startNotes"]);
    for (const name of sent) expect(ask(name, { chapterId: "GEN.1", slug: "x" })).not.toBeNull();
  });

  test("every phrase names the app, and there are at most 10 shortcuts", () => {
    const source = swift("AppShortcuts.swift");
    const phrases = [...source.matchAll(/^ {8}"(.+)",$/gm)].map((m) => m[1]);
    expect(phrases.length).toBeGreaterThan(0);
    for (const p of phrases) expect(p).toContain("\\(.applicationName)");
    expect([...source.matchAll(/AppShortcut\(/g)].length).toBeLessThanOrEqual(10);
  });
});
