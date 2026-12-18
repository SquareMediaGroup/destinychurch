// Chat options — the sheet behind "More" on a chat row's swipe actions (as in
// WhatsApp): the chat's picture and name, then Mute, Group info, Pin and
// Read/Unread, and Leave group apart at the bottom.
//
// Opened with ?id=<group id>. It reads the chat from the Chats list's cache,
// so it updates as soon as an action applies.

import { Alert, Pressable, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { D1GroupSummary } from "@destiny/shared";
import { liquidGlass } from "@/components/GlassSurface";
import { Icon, type IconName } from "@/components/Icon";
import { Avatar, Card, Separator } from "@/components/ui";
import { api } from "@/lib/api";
import { canPin, markChatRead, markChatUnread, toggleChatMute, toggleChatPin } from "@/lib/chatActions";
import { haptic } from "@/lib/haptics";
import { removeGroupLocally } from "@/lib/queries";
import { useChatPrefs } from "@/state/chatPrefs";
import { errorMessage, useSession } from "@/state/session";
import { useTheme } from "@/theme/tokens";

export default function ChatOptions() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { communities, assistant } = useSession();
  const prefs = useChatPrefs();
  const g: D1GroupSummary | undefined = assistant?.id === id ? assistant : communities?.flatMap((c) => c.groups).find((x) => x.id === id);

  if (!g) return null;
  const pinned = prefs.pinned.includes(g.id);
  const unread = g.unreadCount > 0 || prefs.markedUnread.includes(g.id);
  const danger = t.dark ? "#FF6961" : "#D70015";

  // Most options apply and close the sheet, so the change shows on the list behind.
  const act = (fn: () => void) => () => {
    haptic.selection();
    fn();
    router.back();
  };

  function leave() {
    if (!g) return;
    Alert.alert(`Leave ${g.name}?`, "You won't get new messages from this group. A leader can add you back. If the group stops meeting the rules, it will pause.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Leave",
        style: "destructive",
        onPress: async () => {
          try {
            await api.leaveGroup(g.id);
            haptic.success();
            router.back();
            removeGroupLocally(g.id);
          } catch (err) {
            Alert.alert("Couldn't leave the group", errorMessage(err));
          }
        },
      },
    ]);
  }

  return (
    <View style={{ backgroundColor: liquidGlass ? "transparent" : t.grouped, paddingTop: 22, paddingHorizontal: 16, paddingBottom: Math.max(insets.bottom, 16) + 8, gap: 14 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 4 }}>
        <Avatar name={g.name} size={48} radius={15} uri={g.iconUrl} announcements={g.kind === "announcements"} assistant={g.kind === "assistant"} />
        <Text numberOfLines={1} style={{ flex: 1, fontSize: 19, fontWeight: "700", color: t.text }}>
          {g.name}
        </Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => router.back()} hitSlop={8} style={({ pressed }) => ({ width: 36, height: 36, borderRadius: 18, backgroundColor: t.fill, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.6 : 1 })}>
          <Icon name="close" size={16} color={t.text} strokeWidth={2.4} />
        </Pressable>
      </View>

      <Card>
        <Option icon={g.muted ? "bell" : "bellOff"} label={g.muted ? "Unmute" : "Mute"} onPress={act(() => toggleChatMute(g))} />
        {g.kind === "assistant" ? null : (
          <>
            <Separator inset={56} />
            <Option icon="info" label="Group info" onPress={() => router.replace(`/group/${g.id}/info`)} />
          </>
        )}
        {canPin(g) ? (
          <>
            <Separator inset={56} />
            <Option icon="pin" label={pinned ? "Unpin chat" : "Pin chat"} onPress={act(() => toggleChatPin(g))} />
          </>
        ) : null}
        <Separator inset={56} />
        <Option icon={unread ? "checks" : "unread"} label={unread ? "Mark as read" : "Mark as unread"} onPress={act(() => (unread ? markChatRead(g) : markChatUnread(g)))} />
      </Card>

      {g.kind === "group" ? (
        <Card>
          <Option icon="leave" label="Leave group" color={danger} onPress={leave} />
        </Card>
      ) : null}
    </View>
  );
}

function Option({ icon, label, onPress, color }: { icon: IconName; label: string; onPress: () => void; color?: string }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 16, minHeight: 52, paddingHorizontal: 18, backgroundColor: pressed ? t.fill : "transparent" })}>
      <Icon name={icon} size={22} color={color ?? t.text} />
      <Text style={{ flex: 1, fontSize: 17, color: color ?? t.text }}>{label}</Text>
    </Pressable>
  );
}
