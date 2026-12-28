// The app's side of the Bible connection. The words always come through our
// API (api.passage), never from YouVersion directly, so no member data goes to
// them. This file only fetches and caches through TanStack Query, and opens a
// passage in the Bible App.

import { Linking } from "react-native";
import * as WebBrowser from "expo-web-browser";
import { useQuery } from "@tanstack/react-query";
import { BIBLE_BOOKS, D1ApiError, type D1Passage } from "@destiny/shared";
import { api } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";

/** True when this version has no such passage ("John 3:99", or Matthew 17:21 in the NIV), rather than it couldn't be loaded. */
export function isNoSuchPassage(err: unknown): boolean {
  return err instanceof D1ApiError && err.code === "not_found";
}

const passageQuery = (passageId: string | null | undefined, bibleId?: number, layout = false) => ({
  queryKey: ["passage", bibleId || "default", passageId, layout],
  // 0 (or none) asks for the church's default version.
  queryFn: () => api.passage(passageId!, bibleId || undefined, layout),
  staleTime: 3_600_000,
  gcTime: 6 * 3_600_000,
});

/** The same, outside a screen. Null when it can't be loaded. */
export function getPassage(passageId: string): Promise<D1Passage | null> {
  return queryClient.fetchQuery<D1Passage>(passageQuery(passageId)).catch(() => null);
}

/** A passage's words (with its version and copyright line). Cached for an hour on the phone. */
export function usePassage(passageId: string | null | undefined, bibleId?: number, layout = false) {
  return useQuery<D1Passage>({
    ...passageQuery(passageId, bibleId, layout),
    enabled: !!passageId,
    // Asking again won't make a verse exist.
    retry: (failures, err) => failures < 1 && !isNoSuchPassage(err),
  });
}

/** Where a passage is on bible.com, even when we couldn't fetch its version's abbreviation. */
export function passageUrl(passageId: string, bibleId: number, webUrl?: string | null): string {
  return webUrl || `https://www.bible.com/bible/${bibleId || 113}/${passageId}`;
}

/**
 * Opens the passage in the YouVersion Bible App when it's installed: bible.com
 * links are universal links the app claims. Without the app, the system opens
 * them in the browser; if even that fails, the in-app browser.
 */
export async function openInBibleApp(url: string): Promise<void> {
  try {
    await Linking.openURL(url);
  } catch {
    await WebBrowser.openBrowserAsync(url).catch(() => undefined);
  }
}

/** The chapter before or after, across books. Null at either end of the Bible. */
export function neighbourChapter(chapterId: string, step: 1 | -1): string | null {
  const [book, n] = chapterId.split(".");
  const i = BIBLE_BOOKS.findIndex((b) => b.id === book);
  if (i < 0) return null;
  const chapter = Number(n) + step;
  if (chapter >= 1 && chapter <= BIBLE_BOOKS[i].chapters) return `${book}.${chapter}`;
  const other = BIBLE_BOOKS[i + step];
  return other ? `${other.id}.${step === 1 ? 1 : other.chapters}` : null;
}
