// The native buttons along the top (modules/glass-header), iOS 26 only.
// Everywhere else they're drawn in HeaderButtons.tsx and TopButtons.tsx.

import type { ComponentType } from "react";
import type { ViewProps } from "react-native";

export interface GlassHeaderItem {
  id: string;
  title: string;
  symbol: string;
  disabled?: boolean;
}

export interface GlassHeaderButton {
  id: string;
  /** SF Symbol. */
  symbol: string;
  label: string;
  prominent?: boolean;
  disabled?: boolean;
  /** Apple's pull-down menu. With none, a tap is onPressButton. */
  items?: GlassHeaderItem[];
}

export type GlassHeaderProps = ViewProps & {
  leading: GlassHeaderButton | null;
  /** Each list is one piece of glass: a circle for one button, a pill for more. */
  trailing: GlassHeaderButton[][];
  /** Both sides at the right. */
  together: boolean;
  dark: boolean;
  onPressButton: (event: { nativeEvent: { id: string } }) => void;
  onPressItem: (event: { nativeEvent: { id: string } }) => void;
};

export const GlassHeader: ComponentType<GlassHeaderProps> | null = null;
