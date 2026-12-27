// Folders for sermon notes. Kept on the phone with the notes, and in an
// iPhone's iCloud backup. A note knows which folder it's in (state/notes.ts);
// deleting a folder leaves its notes, out of any folder.

import * as Crypto from "expo-crypto";
import { memberStore } from "@/state/memberStore";

export interface NoteFolder {
  id: string;
  name: string;
}

const store = memberStore<{ list: NoteFolder[] }>("d1.noteFolders.v1", { list: [] }, { backedUp: true });

export const useNoteFolders = () => store.use().list;

export async function addNoteFolder(name: string): Promise<string> {
  const id = Crypto.randomUUID();
  await store.update((now) => ({ list: [...now.list, { id, name }].sort((a, b) => a.name.localeCompare(b.name)) }));
  return id;
}

export function renameNoteFolder(id: string, name: string): Promise<void> {
  return store.update((now) => ({ list: now.list.map((f) => (f.id === id ? { ...f, name } : f)).sort((a, b) => a.name.localeCompare(b.name)) }));
}

export function removeNoteFolder(id: string): Promise<void> {
  return store.update((now) => ({ list: now.list.filter((f) => f.id !== id) }));
}

export const forgetNoteFolders = (memberId: string) => store.forget(memberId);
