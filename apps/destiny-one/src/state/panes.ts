// What the right-hand half shows on each tab when the app is split in two
// (iPhone Duo unfolded). Kept outside the screens so folding doesn't lose it.

import { useSyncExternalStore } from "react";

export type Params = Record<string, string | undefined>;

interface Panes {
  /** The chat open beside the list. */
  chat: string | null;
  /** The chapter beside the Bible tab; null shows where you left off. */
  passage: Params | null;
  /** The Bible tab's left half is the list of books. */
  books: boolean;
  /** The settings page beside Profile, and its own parameters. */
  page: string;
  pageParams: Params;
}

let panes: Panes = { chat: null, passage: null, books: false, page: "appearance", pageParams: {} };
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function setPanes(next: Partial<Panes>) {
  panes = { ...panes, ...next };
  for (const l of listeners) l();
}

export const usePanes = () => useSyncExternalStore(subscribe, () => panes);
