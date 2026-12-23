// Stands in front of everything from a locked chat (the chat, its photos and
// files, prayers, the viewer) until Face ID (or the passcode) says it's the
// phone's owner. Asks on arrival, and again when the app comes back from the
// background; if that's cancelled it waits with an Unlock button rather than
// showing anything of the chat. While one is open, iOS blurs the app in the
// app switcher.

import { useEffect, useRef, type ComponentType, type ReactNode } from "react";
import { AppState, Platform, Text, View } from "react-native";
import { useIsFocused, useLocalSearchParams, usePathname } from "expo-router";
import * as ScreenCapture from "expo-screen-capture";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { HEADER_LIFT } from "@/components/ScreenInsets";
import { Icon } from "@/components/Icon";
import { BackButton, PrimaryButton } from "@/components/ui";
import { useGroupSummary } from "@/state/session";
import { unlockChat, useUnlockedChats } from "@/state/chatLock";
import { useUnlockName } from "@/lib/unlockName";
import { useTheme } from "@/theme/tokens";

// How many open locked screens want the app switcher picture hidden.
let covers = 0;
function coverAppSwitcher(): () => void {
  if (Platform.OS !== "ios") return () => undefined;
  if (++covers === 1) void ScreenCapture.enableAppSwitcherProtectionAsync(1).catch(() => undefined);
  return () => {
    if (--covers === 0) void ScreenCapture.disableAppSwitcherProtectionAsync().catch(() => undefined);
  };
}

/** `edgeToEdge`: the screen insets its own sides (the root stack pads the rest), so the lock page must too. */
export function ChatLockGate({ id, edgeToEdge = false, children }: { id: string; edgeToEdge?: boolean; children: ReactNode }) {
  const t = useTheme();
  const unlockName = useUnlockName();
  const insets = useSafeAreaInsets();
  const summary = useGroupSummary(id)?.group;
  const locked = Boolean(summary?.locked);
  const name = summary?.name ?? "this chat";
  // Worked out every time, never remembered: a lock that arrives late, or the
  // app going to the background, closes this at once.
  const unlocked = useUnlockedChats().has(id);
  const shut = locked && !unlocked;
  const focused = useIsFocused();
  // The chat screen itself already has a Back button, drawn above it by TopButtons.
  const hasBack = /^\/group\/[^/]+$/.test(usePathname());

  useEffect(() => (locked && unlocked ? coverAppSwitcher() : undefined), [locked, unlocked]);

  // Ask when a shut chat is in front of you, and once more each time the app
  // comes back. Face ID itself only makes the app inactive, so cancelling it
  // doesn't ask again.
  const away = useRef(AppState.currentState === "background");
  useEffect(() => {
    if (!shut || !focused) return;
    if (AppState.currentState !== "background") void unlockChat(id, name);
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "background") away.current = true;
      else if (state === "active" && away.current) {
        away.current = false;
        void unlockChat(id, name);
      }
    });
    return () => sub.remove();
    // The name is only for the question; a new one shouldn't ask again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shut, focused, id]);

  if (!shut) return <>{children}</>;
  return (
    <View style={{ flex: 1, backgroundColor: t.bg, paddingTop: insets.top, paddingLeft: edgeToEdge ? insets.left : 0, paddingRight: edgeToEdge ? insets.right : 0 }}>
      <View style={{ height: 56, marginTop: -HEADER_LIFT, justifyContent: "center", paddingHorizontal: 16 }}>
        {hasBack ? null : <BackButton />}
      </View>
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 32 }}>
        <Icon name="lock" size={40} color={t.muted} />
        <Text style={{ fontSize: 20, fontWeight: "700", color: t.text, textAlign: "center" }}>{name} is locked</Text>
        <Text style={{ fontSize: 15, color: t.muted, textAlign: "center" }}>{unlockName === "your passcode" ? "Use your passcode to open it." : `Use ${unlockName} or your passcode to open it.`}</Text>
        <PrimaryButton label="Unlock" onPress={() => void unlockChat(id, name)} style={{ alignSelf: "stretch", marginTop: 12 }} />
      </View>
    </View>
  );
}

/** Puts a screen that shows part of a chat behind its lock. The chat is the screen's `id` or `groupId`. */
export function withChatLock(Screen: ComponentType, { edgeToEdge = false } = {}) {
  return function Locked() {
    const { id, groupId } = useLocalSearchParams<{ id?: string; groupId?: string }>();
    return (
      <ChatLockGate id={groupId ?? id ?? ""} edgeToEdge={edgeToEdge}>
        <Screen />
      </ChatLockGate>
    );
  };
}

/** What a peek at a locked chat shows (from anywhere that offers one). */
export function LockedPeek() {
  const t = useTheme();
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 10, backgroundColor: t.bg, padding: 32 }}>
      <Icon name="lock" size={32} color={t.muted} />
      <Text style={{ fontSize: 16, fontWeight: "600", color: t.muted }}>Locked chat</Text>
    </View>
  );
}
