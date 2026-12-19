// Settings → YouVersion: connect or disconnect the member's own account.

import { useState } from "react";
import { Alert, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FloatingBack, LargeTitle, Lead, PrimaryButton, TextButton } from "@/components/ui";
import { useYouVersion } from "@/lib/youversion";
import { errorMessage } from "@/state/session";
import { useTheme } from "@/theme/tokens";

export default function YouVersion() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const yv = useYouVersion();
  const [busy, setBusy] = useState(false);

  async function connect() {
    setBusy(true);
    try {
      await yv.connect();
    } catch (err) {
      Alert.alert("Couldn't connect", errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: t.grouped }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 56, paddingHorizontal: 20, paddingBottom: insets.bottom + 40, gap: 16 }}>
        <LargeTitle>YouVersion</LargeTitle>
        <Lead>
          {yv.tokens
            ? `Connected${yv.tokens.name ? ` as ${yv.tokens.name}` : ""}. Open a chapter and tap a verse to highlight it or add a note.`
            : "Connect your Bible App account to highlight verses and keep notes here. They stay in step with the Bible App."}
        </Lead>
        <Text style={{ fontSize: 14, lineHeight: 20, color: t.muted }}>
          Your highlights and notes are kept by YouVersion, not by the church. Notes you write here are private.
        </Text>
        {yv.tokens ? (
          <TextButton label="Disconnect" onPress={() => void yv.disconnect()} style={{ alignSelf: "center" }} />
        ) : (
          <PrimaryButton label={busy ? "Connecting..." : "Connect YouVersion"} onPress={() => void (busy ? null : connect())} />
        )}
      </ScrollView>
      <FloatingBack background={t.grouped} />
    </View>
  );
}
