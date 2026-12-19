// What this phone remembers about reading: the chosen version (0 is the
// church's) and the last chapter opened.

import { useSyncExternalStore } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY = "d1.bible";
interface Reading {
  version: number;
  last: string | null;
  /** The days a chapter was opened, "2026-12-19", newest last. */
  days: string[];
}
let reading: Reading = { version: 0, last: null, days: [] };
const listeners = new Set<() => void>();
const tell = () => {
  for (const l of listeners) l();
};

void AsyncStorage.getItem(KEY)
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

/** A date as this phone sees it. */
export function day(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export const bibleReading = {
  setVersion: (version: number) => set({ version }),
  setLast: (last: string) => {
    const today = day(new Date());
    set({ last, days: [...reading.days.filter((d) => d !== today), today].slice(-14) });
  },
};

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function useBibleReading(): Reading {
  return useSyncExternalStore(subscribe, () => reading);
}
