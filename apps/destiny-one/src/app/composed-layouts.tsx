// Profile > DestinyAI layouts: whether DestinyAI may lay some answers out as
// small screens (cards, lists, tables, buttons) instead of plain text.
// 18+ is on unless you turn it off; under 18 is off unless you turn it on
// (and only a cut-down set, with no buttons). Only shown once the church has
// switched composed layouts on.

import { useState } from "react";
import { Alert, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Card, FloatingBack, LargeTitle, Toggle } from "@/components/ui";
import { api } from "@/lib/api";
import { keys, useComposedLayoutPrefs } from "@/lib/queries";
import { queryClient } from "@/lib/queryClient";
import { errorMessage } from "@/state/session";
import { useTheme } from "@/theme/tokens";

export default function ComposedLayouts() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { data: prefs } = useComposedLayoutPrefs();
  const [busy, setBusy] = useState(false);

  async function change(enabled: boolean) {
    setBusy(true);
    try {
      queryClient.setQueryData(keys.composedLayoutPrefs, await api.setComposedLayouts(enabled));
    } catch (err) {
      Alert.alert("Couldn't save that", errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: t.grouped }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 56, paddingHorizontal: 16, paddingBottom: 48, gap: 22 }}>
        <LargeTitle style={{ paddingHorizontal: 4 }}>DestinyAI layouts</LargeTitle>
        <View style={{ gap: 8 }}>
          <Card>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, paddingVertical: 12, paddingHorizontal: 16 }}>
              <Text style={{ flex: 1, fontSize: 17, color: t.text }}>Let DestinyAI lay out answers</Text>
              <Toggle
                value={!!prefs?.enabled}
                disabled={busy || !prefs?.available || !!prefs?.needsGuardian}
                onValueChange={(on) => void change(on)}
                accessibilityLabel="Let DestinyAI lay out answers"
              />
            </View>
          </Card>
          <Text style={{ paddingHorizontal: 16, fontSize: 13, lineHeight: 18, color: t.subtle }}>
            DestinyAI can get things wrong. Answers are kept for safeguarding review.
          </Text>
          {prefs?.needsGuardian ? (
            <Text style={{ paddingHorizontal: 16, fontSize: 13, lineHeight: 18, color: t.subtle }}>A parent or guardian needs to turn this on for you.</Text>
          ) : null}
        </View>
      </ScrollView>
      <FloatingBack background={t.grouped} />
    </View>
  );
}
