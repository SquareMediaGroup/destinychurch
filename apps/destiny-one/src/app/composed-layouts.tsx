// Profile > DestinyAI layouts: whether DestinyAI may lay some answers out as
// small screens (cards, lists, tables, buttons) instead of plain text.
// 18+ is on unless you turn it off; under 18 is off unless you turn it on
// (and only a cut-down set, with no buttons). Only shown once the church has
// switched composed layouts on.

import { useState } from "react";
import { Alert, ScrollView, Switch, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Card, FloatingBack, LargeTitle } from "@/components/ui";
import { api } from "@/lib/api";
import { keys, useComposedLayoutPrefs } from "@/lib/queries";
import { queryClient } from "@/lib/queryClient";
import { errorMessage } from "@/state/session";
import { ORANGE, useTheme } from "@/theme/tokens";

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

  const adult = prefs?.isAdult !== false;
  return (
    <View style={{ flex: 1, backgroundColor: t.grouped }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 56, paddingHorizontal: 16, paddingBottom: 48, gap: 22 }}>
        <LargeTitle style={{ paddingHorizontal: 4 }}>DestinyAI layouts</LargeTitle>
        <View style={{ gap: 8 }}>
          <Card>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, paddingVertical: 12, paddingHorizontal: 16 }}>
              <Text style={{ flex: 1, fontSize: 17, color: t.text }}>Let DestinyAI lay out answers</Text>
              <Switch
                value={!!prefs?.enabled}
                disabled={busy || !prefs?.available || !!prefs?.needsGuardian}
                onValueChange={(on) => void change(on)}
                trackColor={{ true: ORANGE, false: t.fill2 }}
                accessibilityLabel="Let DestinyAI lay out answers"
              />
            </View>
          </Card>
          <Text style={{ paddingHorizontal: 16, fontSize: 13, lineHeight: 18, color: t.subtle }}>
            When this is on, DestinyAI can sometimes show an answer as a small screen made from approved pieces, such as event cards, lists and tables,
            instead of plain text. {adult ? "Buttons can let you say you're going to an event or open a page; nothing is ever sent or saved until you tap." : "For under-18s it is a simpler version: cards, lists and links, with no buttons."}
          </Text>
          <Text style={{ paddingHorizontal: 16, fontSize: 13, lineHeight: 18, color: t.subtle }}>
            DestinyAI is an AI and can get things wrong. Every screen it makes is checked first and kept for safeguarding review, the same as its chats.
            {adult ? " You can turn this off at any time and answers go back to plain text." : ""}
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
