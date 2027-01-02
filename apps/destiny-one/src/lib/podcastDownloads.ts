// Podcast episodes kept on the phone to play with no signal. They're public
// recordings, so every account on the phone shares them.
//
// Each has a small file beside it with its title, so Free up storage can name
// it with no signal.
//
// The folder is kept out of iCloud Backup: they can all be downloaded again.

import { useSyncExternalStore } from "react";
import { Platform } from "react-native";
import Constants from "expo-constants";
import { Directory, File, Paths } from "expo-file-system";
import type { D1Episode } from "@destiny/shared";
import { excludeFromBackup } from "@/lib/backupExclusion";

/**
 * Buzzsprout, which hosts the podcast, refuses requests from plain "okhttp": the
 * name Android's playing and downloading go by unless the app gives its own.
 */
export const PODCAST_HEADERS: Record<string, string> | undefined =
  Platform.OS === "android" ? { "User-Agent": `DestinyOne/${Constants.expoConfig?.version ?? "0"} (Android)` } : undefined;

const folder = () => new Directory(Paths.document, "podcast");
const fileFor = (id: string, ending: "mp3" | "json" = "mp3") => new File(folder(), `${id.replace(/[^A-Za-z0-9-]/g, "")}.${ending}`);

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
        else if (!f.name.endsWith(".json")) f.delete();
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

/** At launch, for a folder made before 0.23.15. */
export function keepDownloadsOutOfBackup(): void {
  try {
    if (folder().exists) excludeFromBackup(folder().uri);
  } catch {
    // No documents folder (web).
  }
}

/** Where to play an episode from: the phone's copy, if there is one. */
export function localEpisode(id: string): string | null {
  return scan().get(id) === "done" ? fileFor(id).uri : null;
}

export async function downloadEpisode({ id, title, audioUrl }: Pick<D1Episode, "id" | "title" | "audioUrl">): Promise<void> {
  if (scan().has(id)) return;
  set(id, "working");
  const part = new File(folder(), `${fileFor(id).name}.part`);
  try {
    if (!folder().exists) folder().create({ intermediates: true });
    excludeFromBackup(folder().uri);
    if (part.exists) part.delete();
    await File.downloadFileAsync(audioUrl, part, { headers: PODCAST_HEADERS });
    await part.move(fileFor(id));
    try {
      fileFor(id, "json").write(JSON.stringify({ title }));
    } catch {
      // It still plays; it's only without its name offline.
    }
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
  for (const file of [fileFor(id), fileFor(id, "json")]) {
    try {
      if (file.exists) file.delete();
    } catch {
      // In use: checked below.
    }
  }
  // Still there if it couldn't be deleted, so it can be tried again.
  set(id, fileFor(id).exists ? "done" : null);
}

export interface DownloadedEpisode {
  id: string;
  /** Null for one downloaded before titles were kept (0.23.5). */
  title: string | null;
  bytes: number;
}

/** The episodes on the phone, biggest first. */
export function downloadedEpisodes(): DownloadedEpisode[] {
  const found: DownloadedEpisode[] = [];
  for (const [id, state] of scan()) {
    if (state !== "done") continue;
    let title: string | null = null;
    let bytes = 0;
    try {
      bytes = fileFor(id).size ?? 0;
      const about = fileFor(id, "json");
      if (about.exists) title = (JSON.parse(about.textSync()) as { title?: string }).title ?? null;
    } catch {
      // Unreadable: list it anyway, so it can still be removed.
    }
    found.push({ id, title, bytes });
  }
  return found.sort((a, b) => b.bytes - a.bytes);
}

export function useDownloads(): ReadonlyMap<string, "working" | "done"> {
  return useSyncExternalStore((l) => {
    listeners.add(l);
    return () => listeners.delete(l);
  }, scan);
}
