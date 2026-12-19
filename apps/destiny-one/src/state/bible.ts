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
  /** The days a chapter was opened, "2026-12-19", newest last. */
  days: string[];
}
let reading: Reading = { version: 0, last: null, recent: [], versions: [], days: [] };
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
  setVersion: (version: number) => set({ version, versions: version ? [version, ...reading.versions.filter((v) => v !== version)].slice(0, 3) : reading.versions }),
  setLast: (last: string) => {
    const today = day(new Date());
    set({ last, recent: [last, ...reading.recent.filter((c) => c !== last)].slice(0, 8), days: [...reading.days.filter((d) => d !== today), today].slice(-14) });
  },
};

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function useBibleReading(): Reading {
  return useSyncExternalStore(subscribe, () => reading);
}
