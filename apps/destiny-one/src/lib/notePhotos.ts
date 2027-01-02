// Photos in sermon notes. Like the notes, they never leave the phone (an
// iPhone's own backup includes them): each is shrunk, stripped of hidden
// details (GPS location and the like) and kept in the app's private documents
// folder, in a folder per member so signing out can clear theirs.

import * as Crypto from "expo-crypto";
import { Directory, File, Paths } from "expo-file-system";
import { cleanImage } from "@/lib/cleanImage";
import { PHOTO_FOLDER } from "@/lib/noteHtml";

const folder = (memberId: string) => new Directory(Paths.document, PHOTO_FOLDER, memberId);

/** Saves a copy for a note. The size is the photo's own, in pixels. */
export async function addNotePhoto(memberId: string, uri: string, mimeType: string): Promise<{ uri: string; width: number; height: number }> {
  const clean = await cleanImage(uri, "Photo", mimeType, { quality: "standard" });
  const dir = folder(memberId);
  if (!dir.exists) dir.create({ intermediates: true });
  const file = new File(dir, `${Crypto.randomUUID()}.${clean.mimeType === "image/png" ? "png" : "jpg"}`);
  const temp = new File(clean.uri);
  await temp.copy(file);
  try {
    temp.delete();
  } catch {
    // It's in the cache folder, which the system clears anyway.
  }
  return { uri: file.uri, width: clean.width, height: clean.height };
}

/** Deletes a member's note photos that aren't in `used` ("note-photos/<member>/<file>"). */
export function keepOnlyPhotos(memberId: string, used: Set<string>): void {
  try {
    const dir = folder(memberId);
    if (!dir.exists) return;
    for (const item of dir.list()) if (item instanceof File && !used.has(`${PHOTO_FOLDER}/${memberId}/${item.name}`)) item.delete();
  } catch {
    // A stray photo is only a few hundred KB; the next tidy tries again.
  }
}

export function forgetNotePhotos(memberId: string): void {
  try {
    const dir = folder(memberId);
    if (dir.exists) dir.delete();
  } catch {
    // Nothing there.
  }
}
