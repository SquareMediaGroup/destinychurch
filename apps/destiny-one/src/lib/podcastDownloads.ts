// Podcast episodes kept on the phone to play with no signal. They're public
// recordings, so every account on the phone shares them.

import { useSyncExternalStore } from "react";
import { Directory, File, Paths } from "expo-file-system";

const folder = () => new Directory(Paths.document, "podcast");
const fileFor = (id: string) => new File(folder(), `${id.replace(/[^A-Za-z0-9-]/g, "")}.mp3`);

/** id → "working", or "done". */
let known: ReadonlyMap<string, "working" | "done"> | null = null;
const listeners = new Set<() => void>();

function scan(): ReadonlyMap<string, "working" | "done"> {
  if (known) return known;
  const found = new Map<string, "working" | "done">();
  try {
    if (folder().exists) {
      for (const f of folder().list()) {
        if (!(f instanceof File)) continue;
        // A part-file is what's left of a download the app was closed during.
        if (f.name.endsWith(".mp3")) found.set(f.name.slice(0, -4), "done");
        else f.delete();
      }
    }
  } catch {
    // No documents folder (web).
  }
  known = found;
  return found;
}

function set(id: string, state: "working" | "done" | null) {
  const next = new Map(scan());
  if (state) next.set(id, state);
  else next.delete(id);
  known = next;
  for (const l of listeners) l();
}

/** Where to play an episode from: the phone's copy, if there is one. */
export function localEpisode(id: string): string | null {
  return scan().get(id) === "done" ? fileFor(id).uri : null;
}

export async function downloadEpisode(id: string, url: string): Promise<void> {
  if (scan().has(id)) return;
  set(id, "working");
  const part = new File(folder(), `${fileFor(id).name}.part`);
  try {
    if (!folder().exists) folder().create({ intermediates: true });
    if (part.exists) part.delete();
    await File.downloadFileAsync(url, part);
    await part.move(fileFor(id));
    set(id, "done");
  } catch (err) {
    try {
      if (part.exists) part.delete();
    } catch {
      // Nothing was written.
    }
    set(id, null);
    throw err;
  }
}

export function removeEpisode(id: string): void {
  try {
    fileFor(id).delete();
  } catch {
    // Already gone.
  }
  set(id, null);
}

export function useDownloads(): ReadonlyMap<string, "working" | "done"> {
  return useSyncExternalStore((l) => {
    listeners.add(l);
    return () => listeners.delete(l);
  }, scan);
}
