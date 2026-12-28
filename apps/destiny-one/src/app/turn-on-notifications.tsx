// "Turn on notifications": the sheet behind NotificationPrompt.

import { useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { router } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { liquidGlass } from "@/components/GlassSurface";
import { Icon } from "@/components/Icon";
import { ASKED_KEY } from "@/components/NotificationPrompt";
import { SheetBody } from "@/components/Sheet";
import { PrimaryButton, SecondaryButton } from "@/components/ui";
import { registerForPush } from "@/lib/push";
import { ORANGE, useTheme } from "@/theme/tokens";

export default function TurnOnNotifications() {
  const t = useTheme();
  const [busy, setBusy] = useState(false);
  const open = useRef(true);

  // Seeing it counts as asked, however it's closed (a button, or swiped away).
  useEffect(() => {
    open.current = true;
    void SecureStore.setItemAsync(ASKED_KEY, "1").catch(() => undefined);
    return () => {
      open.current = false;
    };
  }, []);

  async function turnOn() {
    setBusy(true);
    await registerForPush().catch(() => undefined);
    // Unless it was swiped away meanwhile: then Back would leave the chat.
    if (open.current) router.back();
  }

  return (
    <SheetBody ends="buttons" gap={20} style={{ paddingTop: 32 }}>
      <View style={{ alignItems: "center", gap: 16 }}>
        <View style={{ width: 64, height: 64, borderRadius: 20, backgroundColor: ORANGE, alignItems: "center", justifyContent: "center" }}>
          <Icon name="bell" size={30} color={t.onAccent} strokeWidth={1.9} />
        </View>
        <View style={{ gap: 6, alignItems: "center" }}>
          <Text accessibilityRole="header" style={{ fontSize: 22, fontWeight: "700", textAlign: "center", color: t.text }}>
            Turn on notifications
          </Text>
          {/* Not a greyer colour: the chat shows through the glass behind it. */}
          <Text style={{ fontSize: 15, lineHeight: 21, color: t.text, textAlign: "center", maxWidth: 290 }}>
            Know when your groups post. You can mute any group at any time.
          </Text>
        </View>
      </View>
      {/* Kept to a sensible width on an unfolded iPhone Duo. */}
      <View style={{ width: "100%", maxWidth: 480, alignSelf: "center", gap: 10 }}>
        <PrimaryButton label="Turn on" busy={busy} onPress={() => void turnOn()} />
        <SecondaryButton label="Not now" onPress={() => router.back()} style={liquidGlass ? undefined : { backgroundColor: t.card }} />
      </View>
    </SheetBody>
  );
}
