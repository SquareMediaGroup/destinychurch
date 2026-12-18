// Pinned chats and "Mark as unread", per member, kept on this phone.
//
// Both are personal list-tidying (as in WhatsApp), so for now they live in
// AsyncStorage rather than on the server: they don't follow you to another
// phone. A sign-out forgets them with the rest of that account's local data.
//
//   pinned        chat ids, oldest pin first; pinned chats sit at the top of
//                 their community card (under Announcements). At most 3 per
//                 community, as in WhatsApp; a fourth unpins the oldest.
//   markedUnread  chat ids shown with an unread dot until opened or marked read.

import { useSyncExternalStore } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { activeMemberId } from "@/lib/accounts";

interface Prefs {
  pinned: string[];
  markedUnread: string[];
}

const EMPTY: Prefs = { pinned: [], markedUnread: [] };
const key = (memberId: string) => `d1.chatPrefs.v1.${memberId}`;
const cache = new Map<string, Prefs>();
const loading = new Set<string>();
const listeners = new Set<() => void>();
const notify = () => {
  for (const l of listeners) l();
};

function current(): Prefs {
  const member = activeMemberId();
  if (!member) return EMPTY;
  const hit = cache.get(member);
  if (hit) return hit;
  if (!loading.has(member)) {
    loading.add(member);
    AsyncStorage.getItem(key(member))
      .then((raw) => {
        const parsed = raw ? (JSON.parse(raw) as Partial<Prefs>) : {};
        if (!cache.has(member)) cache.set(member, { pinned: parsed.pinned ?? [], markedUnread: parsed.markedUnread ?? [] });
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

function update(fn: (p: Prefs) => Prefs) {
  const member = activeMemberId();
  if (!member) return;
  const next = fn(cache.get(member) ?? EMPTY);
  cache.set(member, next);
  notify();
  AsyncStorage.setItem(key(member), JSON.stringify(next)).catch(() => undefined); // kept in memory until the app closes
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** This member's pinned and marked-unread chats; re-renders when they change. */
export function useChatPrefs(): Prefs {
  return useSyncExternalStore(subscribe, current, current);
}

const MAX_PINS = 3;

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
  /** Signing an account out: its pins go with it. */
  forget(memberId: string) {
    cache.delete(memberId);
    AsyncStorage.removeItem(key(memberId)).catch(() => undefined);
    notify();
  },
};
