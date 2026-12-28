// "Move to a folder", from a note or the list: the folders, none, or a new one.

import { router } from "expo-router";
import { choose } from "@/lib/choose";
import { useNoteFolders } from "@/state/noteFolders";
import { getNote, moveNote } from "@/state/notes";

export function useMoveNote(): (noteId: string) => void {
  const folders = useNoteFolders();
  return (noteId) => {
    const at = getNote(noteId)?.folderId;
    choose("Move to a folder", [
      ...folders.filter((f) => f.id !== at).map((f) => ({ label: f.name, run: () => void moveNote(noteId, f.id) })),
      { label: "New folder", run: () => router.push({ pathname: "/notes/folder", params: { note: noteId } }) },
      ...(folders.some((f) => f.id === at) ? [{ label: "Take out of its folder", run: () => void moveNote(noteId, null) }] : []),
    ]);
  };
}
