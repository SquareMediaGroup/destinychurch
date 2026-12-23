// Android has no SwiftUI menu: the composer draws its own there (AttachSheet.tsx).
// The menu itself is AttachMenu.ios.tsx.

import type { ComponentType } from "react";

export interface AttachMenuProps {
  /** Off while a message is being edited. */
  disabled?: boolean;
  onCamera: () => void;
  onPhotos: () => void;
  /** A photo copied in another app. */
  onPastePhoto: () => void;
  /** A video from the library. */
  onVideo: () => void;
  onDocument: () => void;
  onPoll: () => void;
  onEvent: () => void;
  /** Omitted where they aren't offered (the DestinyAI chat). */
  onVerse?: () => void;
  onPrayer?: () => void;
}

export const AttachMenu: ComponentType<AttachMenuProps> | null = null;
