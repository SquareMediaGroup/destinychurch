// The SwiftUI button in modules/native-top-button: Apple's Liquid Glass, and
// its symbol replace transition when the icon changes. iOS 26 only, so check
// `liquidGlass` before drawing one. NativeTopButton.tsx is everywhere else.

import { Host } from "@expo/ui/swift-ui";
import { requireNativeView } from "expo";
import type { ComponentType } from "react";
import type { ViewProps } from "react-native";
import type { NativeTopButtonProps } from "./NativeTopButton";

const NativeView = requireNativeView<NativeTopButtonProps & ViewProps>("NativeTopButton");

export const NativeTopButton: ComponentType<NativeTopButtonProps> | null = function NativeTopButton(props) {
  // A SwiftUI view has to sit inside a Host, which gives it its size.
  return (
    <Host style={{ width: props.size, height: props.size }}>
      <NativeView {...props} />
    </Host>
  );
};
