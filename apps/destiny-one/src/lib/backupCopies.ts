// Keeps a second copy of a few saved values somewhere the phone backs up.
// Just the rules, with the storage and files passed in, so they can be
// unit-tested. What uses them, and why, is in backedUpStorage.ts.

export interface KeyValue {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export interface Copies {
  /** Null when there's no copy. */
  read(key: string): string | null;
  write(key: string, value: string): void;
  remove(key: string): void;
}

const isJson = (text: string) => {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
};

/**
 * Reads and writes go to `storage` as usual. Each value is copied a moment
 * after it settles (typing a note saves on every keystroke), and a value
 * missing from `storage` is put back from its copy: that's a restored phone.
 */
export function withCopies(storage: KeyValue, copies: Copies, delayMs: number): KeyValue & { flush(): void } {
  const waiting = new Map<string, string>();
  /** How often each key was removed, so a read that began before a sign-out can't bring its copy back. */
  const removals = new Map<string, number>();
  let timer: ReturnType<typeof setTimeout> | null = null;

  function flush() {
    if (timer) clearTimeout(timer);
    timer = null;
    for (const [key, value] of waiting) {
      try {
        copies.write(key, value);
      } catch {
        // No space, say. The value itself is saved; the next save or launch tries the copy again.
      }
    }
    waiting.clear();
  }

  function copySoon(key: string, value: string) {
    waiting.set(key, value);
    timer ??= setTimeout(flush, delayMs);
  }

  return {
    flush,
    async getItem(key) {
      const before = removals.get(key) ?? 0;
      const value = await storage.getItem(key);
      if ((removals.get(key) ?? 0) !== before) return null;
      if (value !== null) {
        // Also makes the first copy of anything saved before there were copies. A newer save may be waiting already.
        if (!waiting.has(key)) copySoon(key, value);
        return value;
      }
      let copy: string | null = null;
      try {
        copy = waiting.get(key) ?? copies.read(key);
      } catch {
        // Unreadable: the same as none.
      }
      if (copy === null || !isJson(copy)) return null;
      await storage.setItem(key, copy).catch(() => undefined);
      return copy;
    },
    async setItem(key, value) {
      copySoon(key, value);
      await storage.setItem(key, value);
    },
    async removeItem(key) {
      removals.set(key, (removals.get(key) ?? 0) + 1);
      waiting.delete(key);
      try {
        copies.remove(key);
      } catch {
        // Nothing there.
      }
      await storage.removeItem(key);
    },
  };
}
