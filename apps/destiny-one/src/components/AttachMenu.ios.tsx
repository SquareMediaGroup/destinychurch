// The composer's + button and its menu on iPhone: Apple's own menu (SwiftUI Menu).
// The system places it (clear of the keyboard and the edges of the screen), sizes its
// text, and has put it away by the time a row's action runs, so a row can open a
// system picker straight away. Android keeps the drawn one: AttachSheet.tsx.

import type { ComponentType } from "react";
import { View } from "react-native";
import { Button, Host, Image, Menu } from "@expo/ui/swift-ui";
import { accessibilityLabel, contentShape, disabled as disabledModifier, frame, glassEffect, menuOrder, shapes } from "@expo/ui/swift-ui/modifiers";
import { GlassSurface, liquidGlass } from "@/components/GlassSurface";
import { haptic } from "@/lib/haptics";
import { useTheme } from "@/theme/tokens";
import type { AttachMenuProps } from "./AttachMenu";

const SIZE = 44;

export const AttachMenu: ComponentType<AttachMenuProps> | null = function AttachMenu({ disabled = false, onCamera, onPhotos, onVideo, onDocument, onPoll, onEvent, onVerse, onPrayer }) {
  const t = useTheme();
  const pick = (action: () => void) => () => {
    haptic.selection();
    action();
  };
  return (
    <View style={{ width: SIZE, height: SIZE, opacity: disabled ? 0.35 : 1 }}>
      {/* Real glass is drawn by SwiftUI below, so the menu grows out of it. */}
      {liquidGlass ? null : <GlassSurface style={[{ position: "absolute", width: SIZE, height: SIZE, borderRadius: SIZE / 2 }, t.shadow]} />}
      <Host colorScheme={t.dark ? "dark" : "light"} ignoreSafeArea="all" style={{ width: SIZE, height: SIZE }}>
        <Menu
          modifiers={[menuOrder("fixed"), disabledModifier(disabled), accessibilityLabel("Add to message")]}
          label={
            <Image
              systemName="plus"
              size={20}
              color={t.text}
              modifiers={[
                frame({ width: SIZE, height: SIZE }),
                contentShape(shapes.circle()),
                ...(liquidGlass ? [glassEffect({ glass: { variant: "regular", interactive: true }, shape: "circle" })] : []),
              ]}
            />
          }
        >
          <Button label="Camera" systemImage="camera" onPress={pick(onCamera)} />
          <Button label="Photos" systemImage="photo.on.rectangle" onPress={pick(onPhotos)} />
          <Button label="Video" systemImage="video" onPress={pick(onVideo)} />
          <Button label="Document" systemImage="doc" onPress={pick(onDocument)} />
          <Button label="Poll" systemImage="chart.bar" onPress={pick(onPoll)} />
          <Button label="Event" systemImage="calendar" onPress={pick(onEvent)} />
          {onVerse ? <Button label="Verse" systemImage="book" onPress={pick(onVerse)} /> : null}
          {onPrayer ? <Button label="Prayer request" systemImage="heart" onPress={pick(onPrayer)} /> : null}
        </Menu>
      </Host>
    </View>
  );
};
