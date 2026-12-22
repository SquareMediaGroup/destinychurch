// The tab you were on last, so a cold start opens there again rather than always
// on Chats. Search isn't kept (it's somewhere you
// pass through), nor is Bible, which is on its way out.

import { useSyncExternalStore } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY = "d1.lastTab";
const TABS = ["chats", "church", "profile"] as const;
export type Tab = (typeof TABS)[number];
const isTab = (v: unknown): v is Tab => (TABS as readonly unknown[]).includes(v);

let atLaunch: Tab | null = null;
let saved: Tab | null = null;
const listeners = new Set<() => void>();

function loaded(tab: Tab) {
  atLaunch = tab;
  for (const l of listeners) l();
}

void AsyncStorage.getItem(KEY)
  .then((v) => loaded(isTab(v) ? v : "chats"))
  .catch(() => loaded("chats"));

export function rememberTab(tab: string | undefined) {
  if (!isTab(tab) || tab === saved) return;
  saved = tab;
  void AsyncStorage.setItem(KEY, tab).catch(() => undefined);
}

/** The tab to open on, or null for the moment it takes to read it. */
export function useTabAtLaunch(): Tab | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => atLaunch,
  );
}
