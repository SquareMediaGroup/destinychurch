// A small thing kept on this phone for each member (what they've saved, how
// far they've listened): loaded once, kept in memory, wiped on sign-out.
// `backedUp` ones also go in an iPhone's iCloud backup (lib/backedUpStorage.ts).

import { useEffect, useSyncExternalStore } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { activeMemberId } from "@/lib/accounts";
import { backedUpStorage } from "@/lib/backedUpStorage";

export function memberStore<T extends object>(prefix: string, empty: T, { backedUp = false }: { backedUp?: boolean } = {}) {
  const storage = backedUp ? backedUpStorage : AsyncStorage;
  const memory = new Map<string, T>();
  const loads = new Map<string, Promise<void>>();
  const listeners = new Set<() => void>();
  const keyFor = (memberId: string | null) => `${prefix}.${memberId ?? "none"}`;
  const emit = () => {
    for (const l of listeners) l();
  };
  const subscribe = (l: () => void) => {
    listeners.add(l);
    return () => listeners.delete(l);
  };

  function load(key: string): Promise<void> {
    const started = loads.get(key);
    if (started) return started;
    const work = (async () => {
      try {
        const raw = await storage.getItem(key);
        if (raw && !memory.has(key)) {
          memory.set(key, { ...empty, ...(JSON.parse(raw) as Partial<T>) });
          emit();
        }
      } catch {
        // Unreadable: start empty.
      }
    })();
    loads.set(key, work);
    return work;
  }

  return {
    async read(): Promise<T> {
      const key = keyFor(activeMemberId());
      await load(key);
      return memory.get(key) ?? empty;
    },
    async update(change: (now: T) => T): Promise<void> {
      const key = keyFor(activeMemberId());
      await load(key);
      const next = change(memory.get(key) ?? empty);
      memory.set(key, next);
      emit();
      await storage.setItem(key, JSON.stringify(next)).catch(() => undefined);
    },
    /** Signing an account out. */
    forget(memberId: string) {
      const key = keyFor(memberId);
      memory.delete(key);
      loads.delete(key);
      emit();
      void storage.removeItem(key).catch(() => undefined);
    },
    use(): T {
      const key = keyFor(activeMemberId());
      useEffect(() => {
        void load(key);
      }, [key]);
      return useSyncExternalStore(subscribe, () => memory.get(key) ?? empty);
    },
  };
}
