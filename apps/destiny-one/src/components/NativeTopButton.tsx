// Android has no SwiftUI: the top buttons are drawn in TopButtons.tsx there.
// The button itself is NativeTopButton.ios.tsx.

import type { ComponentType } from "react";

export type NativeTopButtonItem = { id: string; title: string; symbol: string; disabled?: boolean };

export type NativeTopButtonProps = {
  size: number;
  symbol: string;
  tint: string | null;
  dark: boolean;
  label: string;
  /** Tapping the button runs this, unless there are `items`. */
  onButtonPress: () => void;
  /** For a button that opens Apple's pull-down menu on some screens: its rows, or an empty list where a tap is onButtonPress. */
  items?: NativeTopButtonItem[];
  onItemPress?: (event: { nativeEvent: { id: string } }) => void;
};

export const NativeTopButton: ComponentType<NativeTopButtonProps> | null = null;
