// Android has no SwiftUI: the top buttons are drawn in TopButtons.tsx there.
// The button itself is NativeTopButton.ios.tsx.

import type { ComponentType } from "react";

export type NativeTopButtonProps = {
  size: number;
  symbol: string;
  tint: string | null;
  dark: boolean;
  label: string;
  onButtonPress: () => void;
};

export const NativeTopButton: ComponentType<NativeTopButtonProps> | null = null;
