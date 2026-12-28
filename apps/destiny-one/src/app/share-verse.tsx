// Share a passage (or a sermon note) to one of your chats. It is sent as a
// normal message from you, so a reference in it arrives as a verse card, and it
// is covered by the usual reporting and retention.

import { useRef, useState } from "react";
import { Alert, ScrollView, Text, View } from "react-native";
import * as Crypto from "expo-crypto";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MAX_MESSAGE_LENGTH } from "@destiny/shared";
import { Avatar, Card, EmptyState, FloatingBack, LargeTitle, Lead, Separator } from "@/components/ui";
import { PressableScale } from "@/components/Motion";
import { api } from "@/lib/api";
import { noteHasPhotos, noteText } from "@/state/notes";
import { errorMessage, useSession } from "@/state/session";
import { useTheme } from "@/theme/tokens";

export default function ShareVerse() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { label, note } = useLocalSearchParams<{ label?: string; note?: string }>();
  const { communities } = useSession();
  const [busy, setBusy] = useState<string | null>(null);
  const clientIds = useRef<Record<string, string>>({});
  const groups = (communities ?? []).flatMap((c) => c.groups.filter((g) => g.state === "active" && !g.archived && (g.kind !== "announcements" || g.myRole === "admin")).map((g) => ({ g, c })));

  async function send(groupId: string, name: string) {
    const body = (note ? noteText(note) : label ?? "").slice(0, MAX_MESSAGE_LENGTH);
    if (!body.trim()) return;
    setBusy(groupId);
    try {
      // Trying again after a lost reply must not send it twice.
      const clientId = (clientIds.current[groupId] ??= Crypto.randomUUID());
      await api.send(groupId, { clientId, body });
      router.back();
      Alert.alert("Shared", `Sent to ${name}.`);
    } catch (err) {
      Alert.alert("Couldn't share it", errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  /** One tap on a list that includes Announcements is too easy to get wrong, so it asks first. */
  function confirm(groupId: string, name: string, community: string) {
    Alert.alert(`Send to ${name}?`, `${note ? "Your note" : label ?? "The passage"} will be sent to ${name} in ${community} as a message from you.${note && noteHasPhotos(note) ? " Only the words are sent, not the photos." : ""}`, [
      { text: "Cancel", style: "cancel" },
      { text: "Send", onPress: () => void send(groupId, name) },
    ]);
  }

  return (
    <View style={{ flex: 1, backgroundColor: t.grouped }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 56, paddingHorizontal: 16, paddingBottom: insets.bottom + 40, gap: 16 }}>
        <View style={{ paddingHorizontal: 4, gap: 6 }}>
          <LargeTitle>Share to a chat</LargeTitle>
          <Lead>{note ? "Your note is sent as a message from you." : `${label ?? "The passage"} is sent as a message from you.`}</Lead>
        </View>
        {groups.length === 0 ? <EmptyState title="No chats to post in" body="You're not in any group you can post in yet." /> : null}
        <Card>
          {groups.map(({ g, c }, i) => (
            <View key={g.id}>
              {i > 0 ? <Separator inset={70} /> : null}
              <PressableScale onPress={() => confirm(g.id, g.name, c.name)} disabled={busy !== null} accessibilityRole="button" accessibilityLabel={`Send to ${g.name}`} scaleTo={0.98} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, opacity: busy && busy !== g.id ? 0.5 : 1 }}>
                <Avatar name={g.name} size={44} announcements={g.kind === "announcements"} uri={g.iconUrl} />
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={{ fontSize: 17, fontWeight: "600", color: t.text }}>{g.name}</Text>
                  <Text numberOfLines={1} style={{ fontSize: 14, color: t.muted }}>{c.name}</Text>
                </View>
              </PressableScale>
            </View>
          ))}
        </Card>
      </ScrollView>
      <FloatingBack background={t.grouped} />
    </View>
  );
}
