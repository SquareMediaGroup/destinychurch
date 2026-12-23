// The chat a tapped notification wants opened, waiting until the app can open
// it: on a cold start the tap arrives before anyone is signed in or the chat
// list is on screen. Same tiny-external-store pattern as state/pollDraft.ts.

import { useSyncExternalStore } from "react";

/** `prayers`: the group's Prayer page rather than the chat. */
export type Tapped = { groupId: string; prayers: boolean; event?: undefined } | { /** An event reminder: its page. */ event: string };

let pending: Tapped | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

export const notificationTap = {
  set(groupId: string, prayers = false) {
    pending = { groupId, prayers };
    emit();
  },
  setEvent(slug: string) {
    pending = { event: slug };
    emit();
  },
  clear() {
    if (pending === null) return;
    pending = null;
    emit();
  },
};

export function usePendingNotification(): Tapped | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => pending,
  );
}
