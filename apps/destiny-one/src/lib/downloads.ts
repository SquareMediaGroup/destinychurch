// Files from chats that end up in this phone's cache folder: copies made to
// save or share (lib/media.ts), and what the pickers, the camera and the
// recorder leave behind on the way to sending. They go when the message is
// deleted, when someone leaves the chat, and all of them on sign-out.

import { Directory, File, Paths } from "expo-file-system";

/** What a downloaded attachment is called. The id comes first, so it can be found again. */
export const downloadName = (attachmentId: string, extension: string) => `d1-${attachmentId}.${extension}`;

/** Folders the Expo modules use for files on their way out. */
const WORK_FOLDERS = new Set(["ImagePicker", "ImageManipulator", "DocumentPicker", "Audio", "Camera"]);
/** On iPhone the photo picker can put its copies straight in the cache folder, named by a UUID. */
const PICKED = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.\w+$/i;

function clear(match: (entry: File | Directory) => boolean) {
  try {
    for (const entry of Paths.cache.list()) {
      if (!match(entry)) continue;
      try {
        entry.delete();
      } catch {
        // In use or already gone.
      }
    }
  } catch {
    // No cache folder (web).
  }
}

/** Drop the copies of these attachments. */
export function forgetDownloads(attachmentIds: readonly string[]) {
  if (!attachmentIds.length) return;
  clear((e) => e instanceof File && attachmentIds.some((id) => e.name.startsWith(`d1-${id}.`)));
}

/** Drop every file that came out of, or was on its way into, a chat, and any data export. */
export function forgetAllDownloads() {
  clear((e) => (e instanceof File ? e.name.startsWith("d1-") || e.name.startsWith("destiny-one-data-") || PICKED.test(e.name) : WORK_FOLDERS.has(e.name)));
}
