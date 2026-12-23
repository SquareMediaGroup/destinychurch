// A question typed into Search and handed to DestinyAI with Ask: its chat opens
// and sends it straight away. Addressed to one chat, like state/pollDraft.ts.

import { useSyncExternalStore } from "react";

let waiting: { groupId: string; question: string } | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

export const askAI = {
  set(groupId: string, question: string) {
    waiting = { groupId, question };
    emit();
  },
  /**
   * The question, once: whoever takes it sends it. Unfolded, the same chat can be
   * open beside the list as well, and a question must never go twice.
   */
  take(groupId: string): string | null {
    if (waiting?.groupId !== groupId) return null;
    const { question } = waiting;
    waiting = null;
    emit();
    return question;
  },
  /** Drop a question that never got sent (Face ID cancelled, no connection), so it can't go out later. */
  clear() {
    if (!waiting) return;
    waiting = null;
    emit();
  },
};

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** True while a question is waiting for this chat to send it. */
export function useAskWaiting(groupId: string): boolean {
  return useSyncExternalStore(subscribe, () => waiting?.groupId === groupId);
}
