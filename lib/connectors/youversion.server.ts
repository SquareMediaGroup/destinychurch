// YouVersion: the Bible, for DestinyAI. The model picks a passage and YouVersion
// confirms it exists; the words go from YouVersion to the member on a verse card
// (VerseCard in the app), with the version and copyright line. The model is
// never given them. So it can't misquote a verse, and licensed Bible text isn't
// sent to an AI company.

import "server-only";
import { findReference } from "@destiny/shared";
import { bibleConfigured, getPassage, searchVerses, verseOfTheDay, type PassageResult } from "@/lib/destinyOne/bible.server";
import { searchTheme } from "@/lib/connectors/bibleSearch";
import { unavailable, type Connector, type ConnectorOutcome } from "@/lib/connectors/types";

const CARD_NOTE = "The app shows the real words on a card under your answer. Name the reference, and never write out, paraphrase as a quote, or complete the verse yourself.";

function passageOutcome(result: PassageResult): ConnectorOutcome {
  if (result.status === "unavailable") return unavailable("YouVersion");
  if (result.status === "not_found") {
    return { data: { available: true, found: false, reason: "That passage isn't in the church's Bible version. Say so. Don't guess at what it says." } };
  }
  const { passageId, reference, versionTitle } = result.passage;
  return { data: { available: true, found: true, reference, version: versionTitle, note: CARD_NOTE }, verse: { passageId, label: reference } };
}

export const youversion: Connector = {
  id: "youversion",
  name: "YouVersion",
  configured: bibleConfigured,
  statusLabels: {
    show_verse: "Opening the Bible",
    search_bible: "Searching the Bible",
    verse_of_the_day: "Opening the verse of the day",
  },
  tools: [
    {
      type: "function",
      function: {
        name: "show_verse",
        description:
          "Show a Bible passage, from YouVersion in the church's version, on a card under your answer. Use it whenever someone asks what a passage says, or before you mention any verse. Also tells you whether the passage exists. One passage per answer.",
        parameters: {
          type: "object",
          properties: { reference: { type: "string", description: "Book, chapter and verse, e.g. 'John 3:16', 'Romans 8:28-30' or 'Psalm 23'." } },
          required: ["reference"],
          additionalProperties: false,
        },
      },
    },
    {
      type: "function",
      function: {
        name: "search_bible",
        description: "Search YouVersion for verses on a theme. Returns references only. Then call show_verse with the best one.",
        parameters: {
          type: "object",
          properties: { theme: { type: "string", description: "One to four plain words, e.g. 'peace' or 'fear'. Never anything personal about the member." } },
          required: ["theme"],
          additionalProperties: false,
        },
      },
    },
    {
      type: "function",
      function: {
        name: "verse_of_the_day",
        description: "Show YouVersion's verse of the day, the same one as at the top of Chats, on a card under your answer.",
        parameters: { type: "object", properties: {}, additionalProperties: false },
      },
    },
  ],
  guidance: `- Looking up a Bible passage, finding one on a theme, and the verse of the day are in scope.
- Never quote or mention a Bible verse from memory. Call show_verse (or verse_of_the_day) first, and only name a passage one of them found.
- The card shows the words. Reply with the reference and at most a sentence or two. Never write out the verse or retell it ("John 3:16 says that..."), even if they ask what it says: say "Here's John 3:16."
- Don't explain what a passage means beyond a plain sentence: suggest their Connect Group or a leader for that.
- For "a verse about…", call search_bible, then show_verse with one result.`,
  async run(tool, args) {
    if (tool === "verse_of_the_day") return passageOutcome((await verseOfTheDay()).result);

    if (tool === "search_bible") {
      const theme = searchTheme(args.theme);
      if (!theme) return { data: { available: true, references: [], reason: "Give a theme of one to four words." } };
      const references = await searchVerses(theme);
      if (!references) return unavailable("YouVersion's search");
      return { data: { available: true, theme, references, note: references.length ? "Choose one and call show_verse." : "Nothing matched. Try a simpler word, or say you couldn't find one." } };
    }

    const ref = findReference(String(args.reference ?? ""));
    if (!ref) return { data: { available: true, found: false, reason: "That isn't a Bible reference. Use a form like 'John 3:16'." } };
    return passageOutcome(await getPassage(ref.passageId));
  },
};
