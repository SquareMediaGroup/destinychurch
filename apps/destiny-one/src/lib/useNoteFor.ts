// Opens your notes for a sermon: the ones you've started, or new ones.

import { useCallback, useState } from "react";
import { router } from "expo-router";
import { createNote, newNoteId, useNotes, type SermonNote } from "@/state/notes";

/** videoId is null for a podcast episode with no video: its notes are found by title. */
export function useNoteFor(videoId: string | null | undefined, title: string): SermonNote | null {
  const notes = useNotes();
  return notes?.find((n) => (videoId ? n.sermon?.videoId === videoId : !n.sermon && n.title.startsWith(`${title} (`))) ?? null;
}

/** The page those notes are on, and what to wait for before opening it: new notes are made then. */
export function useNotePage(videoId: string | null, title: string): { href: `/notes/${string}`; ready: () => Promise<void> } {
  const id = useNoteFor(videoId, title)?.id;
  // Picked ahead of time, so the page is known before its note is made.
  const [nextId, setNextId] = useState(newNoteId);
  const ready = useCallback(async () => {
    if (id) return;
    const date = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/London" });
    await createNote(videoId ? { videoId, title } : null, { id: nextId, title: `${title} (${date})` });
    setNextId(newNoteId());
  }, [id, nextId, videoId, title]);
  return { href: `/notes/${id ?? nextId}`, ready };
}

export function useOpenNote(videoId: string | null, title: string): () => void {
  const { href, ready } = useNotePage(videoId, title);
  return useCallback(() => void ready().then(() => router.push(href)), [href, ready]);
}
