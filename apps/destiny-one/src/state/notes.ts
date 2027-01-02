// Sermon notes: kept on this phone, per member (so each account on a shared
// phone has its own), and wiped on sign-out. Nothing is uploaded to us, but an
// iPhone's own iCloud backup includes them (lib/backedUpStorage.ts). Backing
// them up to the account is a later decision (scope doc).
//
// A note's words and formatting are `html`, written by the editor
// (lib/noteHtml.ts). `title` (its first line) and `body` are the same words
// without the formatting, kept beside it for the list, search, verse cards and
// sending to a chat. A note from before 0.24 has no `html` until it's
// changed: "# " started a heading in those, and "- " a bullet. Photos in a note
// are files of ours (lib/notePhotos.ts).

import { useEffect, useMemo, useState } from "react";
import { activeMemberId } from "@/lib/accounts";
import { backedUpStorage } from "@/lib/backedUpStorage";
import { addLine, noteFromPlain, photosIn, plainNote } from "@/lib/noteHtml";
import { daysLeft } from "@/lib/noteGroups";
import { forgetNotePhotos, keepOnlyPhotos } from "@/lib/notePhotos";
import { withoutVerses, type PlacedVerse } from "@/lib/noteVerses";
import { forgetNoteFolders } from "@/state/noteFolders";

export interface SermonNote {
  id: string;
  title: string;
  body: string;
  /** The note with its formatting. Missing on one not changed since before 0.24. */
  html?: string;
  /** Verses whose words were put in place (lib/noteVerses.ts). */
  verses?: PlacedVerse[];
  pinned?: boolean;
  /** The folder it's in (state/noteFolders.ts). */
  folderId?: string | null;
  /** Set while it's in Recently deleted, where it stays 30 days. */
  deletedAt?: string;
  /** The sermon it was started from, if any. */
  sermon: { videoId: string; title: string } | null;
  createdAt: string;
  updatedAt: string;
}

const key = (memberId: string) => `d1.notes.v1.${memberId}`;
const cache = new Map<string, SermonNote[]>();
const listeners = new Set<() => void>();
const notify = () => {
  for (const l of listeners) l();
};

async function load(memberId: string): Promise<SermonNote[]> {
  const hit = cache.get(memberId);
  if (hit) return hit;
  let notes: SermonNote[] = [];
  try {
    const raw = await backedUpStorage.getItem(key(memberId));
    if (raw) notes = JSON.parse(raw) as SermonNote[];
  } catch {
    notes = [];
  }
  const kept = notes.filter((n) => !n.deletedAt || daysLeft(n.deletedAt) > 0);
  cache.set(memberId, kept);
  if (kept.length < notes.length) {
    await store(memberId, kept);
    tidyPhotos(memberId, kept);
  }
  return kept;
}

async function store(memberId: string, notes: SermonNote[]): Promise<void> {
  cache.set(memberId, notes);
  notify();
  try {
    await backedUpStorage.setItem(key(memberId), JSON.stringify(notes));
  } catch {
    // kept in memory until the app closes
  }
}

/** My notes, newest first, without the deleted ones. Undefined while loading. */
export function useNotes(): SermonNote[] | undefined {
  const all = useAllNotes();
  return useMemo(() => all?.filter((n) => !n.deletedAt), [all]);
}

/** Recently deleted, latest first. */
export function useDeletedNotes(): SermonNote[] | undefined {
  const all = useAllNotes();
  return useMemo(() => all?.filter((n) => n.deletedAt).sort((a, b) => b.deletedAt!.localeCompare(a.deletedAt!)), [all]);
}

function useAllNotes(): SermonNote[] | undefined {
  const memberId = activeMemberId();
  const [notes, setNotes] = useState<{ id: string | null; list: SermonNote[] } | undefined>(undefined);
  useEffect(() => {
    if (!memberId) return;
    let live = true;
    const sync = () => {
      const list = cache.get(memberId);
      if (live && list) setNotes({ id: memberId, list: [...list].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)) });
    };
    listeners.add(sync);
    void load(memberId).then(sync);
    return () => {
      live = false;
      listeners.delete(sync);
    };
  }, [memberId]);
  return notes && notes.id === memberId ? notes.list : undefined;
}

export function newNoteId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * A new note, titled with the sermon and today's date (or just the date), or with `title`, in a folder if you're in one.
 * Asked twice for the same `id` (a Siri request delivered again), it returns
 * the note already made.
 */
export async function createNote(sermon: SermonNote["sermon"] = null, { id = newNoteId(), title, folderId = null }: { id?: string; title?: string; folderId?: string | null } = {}): Promise<SermonNote> {
  const memberId = activeMemberId();
  const made = memberId ? (await load(memberId)).find((n) => n.id === id) : undefined;
  if (made) return made;
  const now = new Date();
  const date = now.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/London" });
  const note: SermonNote = { id, title: title ?? (sermon ? `${sermon.title} (${date})` : `Sermon notes, ${date}`), body: "", sermon, folderId, createdAt: now.toISOString(), updatedAt: now.toISOString() };
  if (memberId) await store(memberId, [note, ...(await load(memberId))]);
  return note;
}

export function getNote(id: string): SermonNote | null {
  const memberId = activeMemberId();
  return (memberId && cache.get(memberId)?.find((n) => n.id === id && !n.deletedAt)) || null;
}

/** The note as the editor reads it. */
export function noteHtml(note: SermonNote): string {
  return note.html ?? noteFromPlain(note.title, note.body);
}

async function change(id: string, patch: (n: SermonNote) => Partial<SermonNote>): Promise<void> {
  const memberId = activeMemberId();
  if (!memberId) return;
  await store(memberId, (await load(memberId)).map((n) => (n.id === id ? { ...n, ...patch(n) } : n)));
}

export function saveNote(id: string, html: string, verses?: PlacedVerse[]): Promise<void> {
  return change(id, () => ({ ...plainNote(html), html, ...(verses ? { verses } : {}), updatedAt: new Date().toISOString() }));
}

// Neither of these counts as changing the note, so it keeps its date.
export const pinNote = (id: string, pinned: boolean) => change(id, () => ({ pinned }));
export const moveNote = (id: string, folderId: string | null) => change(id, () => ({ folderId }));

/** Takes a folder's notes out of it, when the folder goes. */
export async function emptyFolder(folderId: string): Promise<void> {
  const memberId = activeMemberId();
  if (memberId) await store(memberId, (await load(memberId)).map((n) => (n.folderId === folderId ? { ...n, folderId: null } : n)));
}

/** To Recently deleted, for 30 days. */
export const binNote = (id: string) => change(id, () => ({ deletedAt: new Date().toISOString(), pinned: false }));
export const restoreNote = (id: string) => change(id, () => ({ deletedAt: undefined }));

/** Adds a reference on its own line (the Verse screen's "Add"), under line `after` or at the end. */
export async function appendToNote(id: string, line: string, after?: number): Promise<void> {
  const note = getNote(id);
  if (note) await saveNote(id, addLine(noteHtml(note), line, after).html);
}

/** Deletes notes for good. */
export async function deleteNotes(ids: string[]): Promise<void> {
  const memberId = activeMemberId();
  if (!memberId) return;
  const kept = (await load(memberId)).filter((n) => !ids.includes(n.id));
  await store(memberId, kept);
  tidyPhotos(memberId, kept);
}

function tidyPhotos(memberId: string, notes: SermonNote[]): void {
  keepOnlyPhotos(memberId, new Set(notes.flatMap((n) => photosIn(n.html ?? ""))));
}

/** Deletes the photos no note uses any more. Recently deleted ones still count. */
export async function tidyNotePhotos(): Promise<void> {
  const memberId = activeMemberId();
  if (memberId) tidyPhotos(memberId, await load(memberId));
}

/** Signing an account out: its notes go with it. */
export function forgetNotes(memberId: string): void {
  cache.delete(memberId);
  void backedUpStorage.removeItem(key(memberId)).catch(() => undefined);
  forgetNotePhotos(memberId);
  forgetNoteFolders(memberId);
  notify();
}

export function noteHasPhotos(id: string): boolean {
  return photosIn(getNote(id)?.html ?? "").length > 0;
}

/** A note as one message, for sharing to a group. */
export function noteText(id: string): string {
  const n = getNote(id);
  if (!n) return "";
  // Bible words we put in stay out: the message gets its own verse card.
  const { title, body } = n.html && n.verses?.length ? plainNote(withoutVerses(n.html, n.verses)) : n;
  return `${title}\n\n${body}`.trim();
}
