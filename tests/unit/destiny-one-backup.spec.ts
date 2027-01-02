import { expect, test } from "@playwright/test";
import { withCopies } from "../../apps/destiny-one/src/lib/backupCopies";

function phone(saved: Record<string, string> = {}, copied: Record<string, string> = {}) {
  const main = new Map(Object.entries(saved));
  const files = new Map(Object.entries(copied));
  let writes = 0;
  const storage = withCopies(
    {
      getItem: async (k) => main.get(k) ?? null,
      setItem: async (k, v) => void main.set(k, v),
      removeItem: async (k) => void main.delete(k),
    },
    {
      read: (k) => files.get(k) ?? null,
      write: (k, v) => {
        writes++;
        files.set(k, v);
      },
      remove: (k) => void files.delete(k),
    },
    60_000,
  );
  return { main, files, storage, writes: () => writes };
}

test.describe("Destiny One iCloud backup copies", () => {
  test("a run of saves makes one copy, of the last", async () => {
    const p = phone();
    for (const v of ["1", "2", "3"]) await p.storage.setItem("notes", v);
    expect(p.writes()).toBe(0);
    p.storage.flush();
    expect(p.writes()).toBe(1);
    expect(p.files.get("notes")).toBe("3");
  });

  test("a restored phone gets the value back from its copy", async () => {
    const p = phone({}, { notes: '["a"]' });
    expect(await p.storage.getItem("notes")).toBe('["a"]');
    expect(p.main.get("notes")).toBe('["a"]');
  });

  test("what's on the phone wins over an older copy, and replaces it", async () => {
    const p = phone({ notes: '["new"]' }, { notes: '["old"]' });
    expect(await p.storage.getItem("notes")).toBe('["new"]');
    p.storage.flush();
    expect(p.files.get("notes")).toBe('["new"]');
  });

  test("a damaged copy is ignored", async () => {
    const p = phone({}, { notes: '["a' });
    expect(await p.storage.getItem("notes")).toBeNull();
    expect(p.main.has("notes")).toBe(false);
  });

  test("signing out removes the copy, and nothing waiting brings it back", async () => {
    const p = phone({ notes: '["a"]' }, { notes: '["a"]' });
    await p.storage.setItem("notes", '["b"]');
    const reading = p.storage.getItem("notes");
    await p.storage.removeItem("notes");
    await reading;
    p.storage.flush();
    expect(p.files.size).toBe(0);
    expect(await p.storage.getItem("notes")).toBeNull();
  });
});
