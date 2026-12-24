// The order of the community cards on Chats: the one with the newest message
// first. The server sends them in no particular order.

import type { D1GroupSummary } from "@destiny/shared";

interface CommunityCard {
  community: { name: string };
  groups: Pick<D1GroupSummary, "lastMessage">[];
}

/** Newest message in any of the card's chats first; the ones with no messages come last, by name. */
export function newestFirst<T extends CommunityCard>(cards: T[]): T[] {
  const newest = (card: T) => card.groups.reduce((at, g) => ((g.lastMessage?.createdAt ?? "") > at ? g.lastMessage!.createdAt : at), "");
  return cards
    .map((card) => ({ card, at: newest(card) }))
    .sort((a, b) => b.at.localeCompare(a.at) || a.card.community.name.localeCompare(b.card.community.name))
    .map(({ card }) => card);
}
