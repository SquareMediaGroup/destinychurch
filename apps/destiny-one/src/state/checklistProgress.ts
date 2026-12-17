// A serving-team checklist being filled in, kept on the phone until it's sent
// (Church tab > You're serving today). One record per account, checklist and
// service day, so closing the app mid-service loses nothing, and next week's
// Sunday starts clean. Nothing is saved on the server before Send.

import { useEffect, useSyncExternalStore } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { activeMemberId } from "@/lib/accounts";

export interface ChecklistProgress {
  /** Ticked tasks, by their text. */
  done: string[];
  /** The phase last open (0 = first). */
  phase: number;
  counts: Record<string, string>;
  wentWell: string;
  notWell: string;
  improvements: string;
  /** Who served with them. null until they change it: then the rota's names are used. */
  servedWith: string[] | null;
}

export const EMPTY_PROGRESS: ChecklistProgress = { done: [], phase: 0, counts: {}, wentWell: "", notWell: "", improvements: "", servedWith: null };

const PREFIX = "d1.checklist.v1";
const memory = new Map<string, ChecklistProgress>();
const loaded = new Set<string>();
const listeners = new Set<() => void>();

const keyFor = (slug: string, date: string) => `${PREFIX}:${activeMemberId() ?? "none"}:${slug}:${date}`;

function emit() {
  for (const l of listeners) l();
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

async function load(key: string) {
  if (loaded.has(key)) return;
  loaded.add(key);
  try {
    const raw = await AsyncStorage.getItem(key);
    if (raw && !memory.has(key)) {
      memory.set(key, { ...EMPTY_PROGRESS, ...(JSON.parse(raw) as Partial<ChecklistProgress>) });
      emit();
    }
  } catch {
    // Unreadable: start empty.
  }
}

export const checklistProgress = {
  update(slug: string, date: string, change: Partial<ChecklistProgress> | ((p: ChecklistProgress) => Partial<ChecklistProgress>)) {
    const key = keyFor(slug, date);
    const now = memory.get(key) ?? EMPTY_PROGRESS;
    const next = { ...now, ...(typeof change === "function" ? change(now) : change) };
    memory.set(key, next);
    emit();
    void AsyncStorage.setItem(key, JSON.stringify(next)).catch(() => {});
  },
  /** After sending. Also tidies up records for other days of this checklist. */
  async clear(slug: string, date: string) {
    const key = keyFor(slug, date);
    memory.delete(key);
    emit();
    try {
      const prefix = `${PREFIX}:${activeMemberId() ?? "none"}:${slug}:`;
      const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(prefix));
      await AsyncStorage.multiRemove(keys);
    } catch {
      // Best effort.
    }
  },
};

/** The saved progress for this checklist and day (empty until loaded or started). */
export function useChecklistProgress(slug: string, date: string): ChecklistProgress {
  const key = keyFor(slug, date);
  useEffect(() => {
    void load(key);
  }, [key]);
  return useSyncExternalStore(subscribe, () => memory.get(key) ?? EMPTY_PROGRESS);
}
