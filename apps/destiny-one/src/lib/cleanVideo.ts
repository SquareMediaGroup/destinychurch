// A video's hidden details (above all, where it was filmed) come out before
// it's uploaded, as cleanImage does for photos. See stripVideoMetadata in
// @destiny/shared: the copy the picker made is edited in place, so it's quick
// even for a long video. Throws if the file can't be cleaned; don't send it.

import { File, FileMode } from "expo-file-system";
import { stripVideoMetadata } from "@destiny/shared";

export async function cleanVideo(uri: string): Promise<void> {
  // Only ever a local copy: the picker puts one in the app's cache folder.
  const handle = new File(uri).open(FileMode.ReadWrite);
  try {
    await stripVideoMetadata({
      size: handle.size ?? 0,
      read: (offset, length) => {
        handle.offset = offset;
        return handle.readBytes(length);
      },
      write: (offset, bytes) => {
        handle.offset = offset;
        return handle.writeBytes(bytes);
      },
    });
  } finally {
    handle.close();
  }
}
