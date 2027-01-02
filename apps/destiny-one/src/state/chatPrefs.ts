// How I've arranged my chat list, per member, kept on this phone: pinned,
// marked unread, favourites and deleted chats. (Locked chats are on the server,
// D1GroupSummary.locked, because the server writes the notifications.)
//
// All of it is personal list-tidying (as in WhatsApp), so for now it lives in
// phone storage rather than on the server: they only follow you to another
// iPhone if it's set up from a backup (lib/backedUpStorage.ts). A sign-out
// forgets them with the rest of that account's local data.
//
//   pinned        chat ids, oldest pin first; pinned chats sit at the top of
//                 their community card (under Announcements). At most 3 per
//                 community, as in WhatsApp; a fourth unpins the oldest.
//   markedUnread  chat ids shown with an unread dot until opened or marked read.
//   favourites    chat ids in the Favourites filter.
//   deleted       chat id -> the time of its latest message when I deleted it.
//                 Hidden from the list, with its saved messages gone from the
//                 phone, until a newer message arrives (as WhatsApp does when
//                 you delete a chat you're still in). I stay in the group.

import { useSyncExternalStore } from "react";
import { activeMemberId } from "@/lib/accounts";
import { backedUpStorage } from "@/lib/backedUpStorage";

export interface ChatPrefs {
  pinned: string[];
  markedUnread: string[];
  favourites: string[];
  deleted: Record<string, string>;
}

const EMPTY: ChatPrefs = { pinned: [], markedUnread: [], favourites: [], deleted: {} };
const key = (memberId: string) => `d1.chatPrefs.v1.${memberId}`;
const cache = new Map<string, ChatPrefs>();
const loading = new Set<string>();
const listeners = new Set<() => void>();
const notify = () => {
  for (const l of listeners) l();
};

function current(): ChatPrefs {
  const member = activeMemberId();
  if (!member) return EMPTY;
  const hit = cache.get(member);
  if (hit) return hit;
  if (!loading.has(member)) {
    loading.add(member);
    backedUpStorage.getItem(key(member))
      .then((raw) => {
        const parsed = raw ? (JSON.parse(raw) as Partial<ChatPrefs>) : {};
        if (!cache.has(member)) cache.set(member, { ...EMPTY, ...parsed });
      })
      .catch(() => {
        if (!cache.has(member)) cache.set(member, EMPTY);
      })
      .finally(() => {
        loading.delete(member);
        notify();
      });
  }
  return EMPTY;
}

function update(fn: (p: ChatPrefs) => ChatPrefs) {
  const member = activeMemberId();
  if (!member) return;
  const next = fn(cache.get(member) ?? EMPTY);
  cache.set(member, next);
  notify();
  backedUpStorage.setItem(key(member), JSON.stringify(next)).catch(() => undefined); // kept in memory until the app closes
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** This member's chat list arrangement; re-renders when it changes. */
export function useChatPrefs(): ChatPrefs {
  return useSyncExternalStore(subscribe, current, current);
}

const MAX_PINS = 3;

const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

/** Deleted on this phone, and nothing newer has arrived since. */
export function isDeletedChat(p: ChatPrefs, g: { id: string; lastMessage: { createdAt: string } | null }): boolean {
  const at = p.deleted[g.id];
  return at !== undefined && (g.lastMessage?.createdAt ?? "") <= at;
}

export const chatPrefs = {
  isPinned: (groupId: string) => current().pinned.includes(groupId),
  /** Pin or unpin. `siblings` are the other chats in the same community, to keep it to three pins there. */
  togglePin(groupId: string, siblings: string[] = []) {
    update((p) => {
      if (p.pinned.includes(groupId)) return { ...p, pinned: p.pinned.filter((id) => id !== groupId) };
      const inCommunity = p.pinned.filter((id) => siblings.includes(id));
      const drop = inCommunity.length >= MAX_PINS ? inCommunity[0] : null;
      return { ...p, pinned: [...p.pinned.filter((id) => id !== drop), groupId] };
    });
  },
  isMarkedUnread: (groupId: string) => current().markedUnread.includes(groupId),
  markUnread(groupId: string) {
    update((p) => (p.markedUnread.includes(groupId) ? p : { ...p, markedUnread: [...p.markedUnread, groupId] }));
  },
  /** Opened or marked read: the dot goes. */
  clearUnread(groupIds: string | string[]) {
    const ids = Array.isArray(groupIds) ? groupIds : [groupIds];
    if (!ids.some((id) => current().markedUnread.includes(id))) return;
    update((p) => ({ ...p, markedUnread: p.markedUnread.filter((id) => !ids.includes(id)) }));
  },
  isFavourite: (groupId: string) => current().favourites.includes(groupId),
  toggleFavourite(groupId: string) {
    update((p) => ({ ...p, favourites: toggle(p.favourites, groupId) }));
  },
  /** Hide a chat until something newer than `lastAt` arrives. Unpins and unmarks it too. */
  markDeleted(groupId: string, lastAt: string) {
    update((p) => ({
      ...p,
      deleted: { ...p.deleted, [groupId]: lastAt },
      pinned: p.pinned.filter((x) => x !== groupId),
      markedUnread: p.markedUnread.filter((x) => x !== groupId),
    }));
  },
  /** Signing an account out: its pins go with it. */
  forget(memberId: string) {
    cache.delete(memberId);
    backedUpStorage.removeItem(key(memberId)).catch(() => undefined);
    notify();
  },
};
