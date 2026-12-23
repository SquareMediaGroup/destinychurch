// What a chat is being linked to, shared between New group or Edit group and the
// "What's it for?" page each one opens. Like picker.ts, for the people chosen.

import { useSyncExternalStore } from "react";
import type { D1GroupLink } from "@destiny/shared";

let picked: D1GroupLink | null = null;
const listeners = new Set<() => void>();

export const linkPick = {
  set(next: D1GroupLink | null) {
    picked = next;
    for (const l of listeners) l();
  },
};

export function useLinkPick(): D1GroupLink | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => picked,
  );
}

export const sameLink = (a: D1GroupLink | null | undefined, b: D1GroupLink | null | undefined) => a?.kind === b?.kind && a?.id === b?.id;
