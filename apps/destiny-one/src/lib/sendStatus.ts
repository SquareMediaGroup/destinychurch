// What the line under one of my messages says: a clock while it's slow to
// send, two grey ticks once our server has it, two orange ticks once everyone
// has read it.
//
// Grey means "Sent", never "Delivered": nothing tells us a message reached
// someone's phone.

import type { D1ReadMark } from "@destiny/shared";

/** Most messages send faster than this, so nothing flickers: the clock only shows for the slow ones. */
export const CLOCK_AFTER_MS = 1000;

/** How long until a message still sending should show the clock (0: now). */
export function clockDelay(createdAt: string, now = Date.now()): number {
  return Math.min(CLOCK_AFTER_MS, Math.max(0, CLOCK_AFTER_MS - (now - new Date(createdAt).getTime())));
}

/** Read by everyone who was there and shares read receipts. `receiptsOn` is my own setting: off hides everyone else's. */
export function isReadByAll(m: { id: number; mine: boolean }, mark: D1ReadMark | null | undefined, receiptsOn: boolean): boolean {
  return receiptsOn && m.mine && !!mark && m.id > 0 && m.id >= mark.from && m.id <= mark.to;
}

/** A live update and a page fetch can arrive in either order: what has been read stays read. */
export function laterMark(a: D1ReadMark | null | undefined, b: D1ReadMark): D1ReadMark {
  return a && a.to > b.to ? a : b;
}

/** In my own chat with DestinyAI: it has no read marker, but it has read everything up to its latest answer. */
export function answeredMark(messages: { id: number; mine: boolean }[]): D1ReadMark | null {
  const answer = messages.findLast((m) => !m.mine && m.id > 0);
  return answer ? { from: 1, to: answer.id } : null;
}
