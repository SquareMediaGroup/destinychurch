// Opens your notes for a sermon: the ones you've started, or new ones.

import { useCallback } from "react";
import { router } from "expo-router";
import { createNote, saveNote, useNotes, type SermonNote } from "@/state/notes";

/** videoId is null for a podcast episode with no video: its notes are found by title. */
export function useNoteFor(videoId: string | null | undefined, title: string): SermonNote | null {
  const notes = useNotes();
  return notes?.find((n) => (videoId ? n.sermon?.videoId === videoId : !n.sermon && n.title.startsWith(`${title} (`))) ?? null;
}

export function useOpenNote(videoId: string | null, title: string): () => void {
  const id = useNoteFor(videoId, title)?.id;
  return useCallback(() => {
    if (id) return router.push(`/notes/${id}`);
    void (async () => {
      const note = await createNote(videoId ? { videoId, title } : null);
      if (!videoId) {
        const date = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/London" });
        await saveNote(note.id, { title: `${title} (${date})` });
      }
      router.push(`/notes/${note.id}`);
    })();
  }, [id, videoId, title]);
}
