// The ways into DestinyAI, and what it suggests once you're there:
//   openDestinyAI   what the round button beside the tab bar does (iOS 26, app/(tabs)/_layout.tsx)
//   AskButton       the same button floating over Chats, where the tab bar has no place for it
//   AskPill         "Ask" inside the search box, once you've typed something
//   AskWelcome      the empty chat: things to tap that send straight away
//   AskChips        what to ask next, above the message box, written for the last answer
//
// None of them show while DestinyAI is switched off (session's `assistant` is null then).

import { Pressable, ScrollView, Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import type { D1GroupSummary } from "@destiny/shared";
import { GlassSurface } from "@/components/GlassSurface";
import { Icon, type IconName } from "@/components/Icon";
import { Appear, PressableScale } from "@/components/Motion";
import { useTwoPane } from "@/components/Pane";
import { Avatar } from "@/components/ui";
import { api } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { prefetchGroup } from "@/lib/queries";
import { useChatPrefs } from "@/state/chatPrefs";
import { setPanes } from "@/state/panes";
import { useTheme } from "@/theme/tokens";

const ASK_BUTTON_SIZE = 56;

/** Everything here is something DestinyAI has a tool for (lib/smartSearch/tools.ts), so it never offers what it can't do. */
const SUGGESTIONS: { icon: IconName; text: string }[] = [
  { icon: "calendar", text: "What's on this week?" },
  { icon: "headphones", text: "Find me a sermon about anxiety" },
  { icon: "location", text: "How do I get to church on Sunday?" },
  { icon: "people", text: "Who leads the youth?" },
  { icon: "hand", text: "How can I get involved?" },
];

/** Opens the chat over whichever tab you're on; unfolded, beside the chat list. */
export function openDestinyAI(id: string, split: boolean) {
  haptic.selection();
  if (!split) return router.push(`/group/${id}`);
  setPanes({ chat: id });
  router.navigate("/chats");
}

/** Whether DestinyAI has an answer I haven't seen. */
export function useAskUnread(assistant: D1GroupSummary | null): boolean {
  const { markedUnread } = useChatPrefs();
  return !!assistant && (assistant.unreadCount > 0 || markedUnread.includes(assistant.id));
}

/** Floats over the chat list on Android and before iOS 26. */
export function AskButton({ assistant, bottom, right }: { assistant: D1GroupSummary; bottom: number; right: number }) {
  const t = useTheme();
  const split = useTwoPane();
  const unread = useAskUnread(assistant);
  return (
    <View pointerEvents="box-none" style={{ position: "absolute", right, bottom }}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={unread ? "DestinyAI, new answer" : "DestinyAI"}
        accessibilityHint="Opens your chat with DestinyAI"
        scaleTo={0.9}
        onPressIn={assistant.locked ? undefined : () => prefetchGroup(assistant.id)}
        onPress={() => openDestinyAI(assistant.id, split)}
      >
        <GlassSurface interactive style={[{ width: ASK_BUTTON_SIZE, height: ASK_BUTTON_SIZE, borderRadius: ASK_BUTTON_SIZE / 2, alignItems: "center", justifyContent: "center" }, t.shadow]}>
          <Icon name="sparkle" size={28} color={t.tint} strokeWidth={2} />
        </GlassSurface>
        {unread ? <View pointerEvents="none" style={{ position: "absolute", top: 2, right: 2, width: 14, height: 14, borderRadius: 7, backgroundColor: t.tint, borderWidth: 2, borderColor: t.bg }} /> : null}
      </PressableScale>
    </View>
  );
}

/** Sits in the search box once there's something to ask. */
export function AskPill({ onPress }: { onPress: () => void }) {
  const t = useTheme();
  return (
    <Appear from={{ scale: 0.8 }} style={{ marginRight: -10 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Ask DestinyAI"
        accessibilityHint="Sends what you've typed to DestinyAI and opens the chat"
        onPress={onPress}
        hitSlop={{ top: 6, bottom: 6, left: 4, right: 6 }}
        style={({ pressed }) => ({ height: 32, borderRadius: 16, flexDirection: "row", alignItems: "center", gap: 5, paddingLeft: 9, paddingRight: 12, backgroundColor: t.bg, opacity: pressed ? 0.6 : 1 })}
      >
        <Icon name="sparkle" size={17} color={t.tint} strokeWidth={2.1} />
        <Text maxFontSizeMultiplier={1.2} style={{ fontSize: 15, fontWeight: "600", color: t.text }}>Ask</Text>
      </Pressable>
    </Appear>
  );
}

/** The empty chat: what DestinyAI is, and things to tap that send straight away. */
export function AskWelcome({ onAsk }: { onAsk: (question: string) => void }) {
  const t = useTheme();
  return (
    <View style={{ paddingHorizontal: 20, paddingVertical: 28, alignItems: "center", gap: 14 }}>
      <Avatar name="DestinyAI" size={72} assistant />
      <Text accessibilityRole="header" style={{ fontSize: 22, fontWeight: "700", color: t.text, textAlign: "center" }}>Ask DestinyAI</Text>
      <View style={{ alignSelf: "stretch", gap: 10, paddingTop: 4 }}>
        {SUGGESTIONS.map((s) => (
          <PressableScale
            key={s.text}
            accessibilityRole="button"
            accessibilityHint="Sends this to DestinyAI"
            scaleTo={0.98}
            onPress={() => onAsk(s.text)}
            style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 18, backgroundColor: t.bubbleIn }}
          >
            <Icon name={s.icon} size={20} color={t.tint} strokeWidth={2} />
            <Text style={{ flex: 1, fontSize: 16, color: t.text }}>{s.text}</Text>
          </PressableScale>
        ))}
      </View>
      <Text style={{ fontSize: 13, lineHeight: 18, color: t.muted, textAlign: "center" }}>
        DestinyAI is in beta and can get things wrong, so check anything important with a leader. In a group, type @DestinyAI to ask it there: it only sees that message and the one you&apos;re replying to.
      </Text>
    </View>
  );
}

/**
 * What to ask next, above the message box. The server writes them from the last
 * few messages (lib/destinyOne/followUps.server.ts), so there are none until
 * they arrive, and none at all if nothing fits or the chat turned serious.
 */
export function AskChips({ answerId, onAsk }: { answerId: number; onAsk: (question: string) => void }) {
  const t = useTheme();
  const { data } = useQuery({ queryKey: ["assistantFollowUps", answerId], queryFn: () => api.assistantFollowUps(), staleTime: Infinity, retry: false });
  if (!data?.questions.length) return null;
  return (
    <ScrollView horizontal scrollsToTop={false} showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ marginHorizontal: -12, marginBottom: 8 }} contentContainerStyle={{ paddingHorizontal: 12, gap: 8 }}>
      {data.questions.map((question) => (
        <PressableScale
          key={question}
          accessibilityRole="button"
          accessibilityHint="Sends this to DestinyAI"
          scaleTo={0.95}
          onPress={() => onAsk(question)}
          style={{ minHeight: 36, borderRadius: 18, paddingHorizontal: 14, justifyContent: "center", backgroundColor: t.bubbleIn }}
        >
          <Text maxFontSizeMultiplier={1.4} style={{ fontSize: 14, fontWeight: "500", color: t.text }}>{question}</Text>
        </PressableScale>
      ))}
    </ScrollView>
  );
}
