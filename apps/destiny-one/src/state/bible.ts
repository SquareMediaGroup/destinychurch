// What this phone remembers about reading: the chosen version (0 is the
// church's) and the last chapter opened.

import { useSyncExternalStore } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY = "d1.bible";
interface Reading {
  version: number;
  last: string | null;
  /** The chapters opened lately, newest first. */
  recent: string[];
  /** The versions picked lately, newest first (never the church's 0). */
  versions: number[];
}
let reading: Reading = { version: 0, last: null, recent: [], versions: [] };
const listeners = new Set<() => void>();
const tell = () => {
  for (const l of listeners) l();
};

const loaded = AsyncStorage.getItem(KEY)
  .then((v) => {
    if (v) reading = { ...reading, ...(JSON.parse(v) as Partial<Reading>) };
    tell();
  })
  .catch(() => undefined);

function set(next: Partial<Reading>) {
  reading = { ...reading, ...next };
  tell();
  void AsyncStorage.setItem(KEY, JSON.stringify(reading)).catch(() => undefined);
}

export const bibleReading = {
  /** The chosen version, once it's been read back from the phone. */
  version: () => loaded.then(() => reading.version),
  setVersion: (version: number) => set({ version, versions: version ? [version, ...reading.versions.filter((v) => v !== version)].slice(0, 3) : reading.versions }),
  setLast: (last: string) => {
    set({ last, recent: [last, ...reading.recent.filter((c) => c !== last)].slice(0, 8) });
  },
};

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function useBibleReading(): Reading {
  return useSyncExternalStore(subscribe, () => reading);
}
