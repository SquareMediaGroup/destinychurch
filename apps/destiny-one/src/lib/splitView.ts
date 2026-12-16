// Wide screens (iPhone Duo unfolded) show the chat list beside the open chat
// instead of stretching the phone layout across the display.
//
// The width is the window's, in points: 951 on the Duo's open inner display in
// landscape, about 655 on its closed outer display and in portrait (about 670
// open), and under 450 on every other iPhone, which this app only runs on in
// portrait. 800 splits only the open landscape Duo.

import { useWindowDimensions } from "react-native";
import { usePathname } from "expo-router";

export const SPLIT_MIN_WIDTH = 800;
/** Width of the chat list pane, in points. */
export const LIST_PANE_WIDTH = 340;

/** True when the window is wide enough for the chat list and a chat side by side. */
export function useSplitView(): boolean {
  return useWindowDimensions().width >= SPLIT_MIN_WIDTH;
}

/** The chat open in the right pane (the chat screen itself, not one of its sub-pages), if any. */
export function useOpenChatId(): string | undefined {
  return /^\/group\/([^/]+)\/?$/.exec(usePathname())?.[1];
}
