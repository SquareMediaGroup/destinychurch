import { expect, test } from "@playwright/test";
import { newestFirst } from "../../apps/destiny-one/src/lib/chatOrder";

const chat = (createdAt: string | null) => ({ lastMessage: createdAt ? { id: 1, senderName: null, preview: "Hi", hasAttachment: false, deleted: false, createdAt } : null });
const card = (name: string, ...times: (string | null)[]) => ({ community: { name }, groups: times.map(chat) });
const names = (cards: { community: { name: string } }[]) => cards.map((c) => c.community.name);

test.describe("Order of the communities on Chats", () => {
  test("the newest message in any chat puts its community first", () => {
    const cards = [card("Youth", "2026-12-19T10:00:00Z", null), card("Church", "2026-10-09T10:00:00Z", "2026-12-20T10:00:00Z")];
    expect(names(newestFirst(cards))).toEqual(["Church", "Youth"]);
  });

  test("communities with no messages go last, by name", () => {
    const cards = [card("Worship", null), card("Kids", null), card("Church", "2026-01-01T10:00:00Z")];
    expect(names(newestFirst(cards))).toEqual(["Church", "Kids", "Worship"]);
  });

  test("leaves the list it was given alone", () => {
    const cards = [card("A", null), card("B", "2026-01-01T10:00:00Z")];
    newestFirst(cards);
    expect(names(cards)).toEqual(["A", "B"]);
  });
});
