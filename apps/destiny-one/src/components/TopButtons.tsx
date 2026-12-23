// The two round buttons along the top of Chats and of a chat, drawn once above
// the navigator so they morph as you move between the two (as in WhatsApp)
// instead of sliding away with their screen:
//
//   left:  "..." on Chats  <->  back in a chat
//   right: orange + on Chats  <->  search in a chat ("..." in DestinyAI's)
//
// Each screen says what its buttons do through state/topButtons.ts. Sheets
// opened from either screen (More, accounts) keep the buttons as they were;
// any other screen (group info, search, the other tabs) has its own header,
// so they go.
//
// On iOS 26 each button is Apple's own (NativeTopButton), which morphs its
// symbol. Elsewhere we cross-fade our icons.

import { useEffect, useState } from "react";
import { Animated, Platform, View, useWindowDimensions } from "react-native";
import { router, usePathname } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { GlassSurface, liquidGlass } from "@/components/GlassSurface";
import { HEADER_LIFT } from "@/components/ScreenInsets";
import { NativeTopButton } from "@/components/NativeTopButton";
import { Icon } from "@/components/Icon";
import { PressableScale, reduceMotion, springs } from "@/components/Motion";
import { useLeftWidth, useTwoPane } from "@/components/Pane";
import { useUnlockedChats } from "@/state/chatLock";
import { useGroupSummary } from "@/state/session";
import { useChatButtons, useListButtons } from "@/state/topButtons";
import { ORANGE, useTheme } from "@/theme/tokens";

type Mode = "list" | "chat";

/** Sheets that open over Chats or a chat and leave its buttons where they are. */
const SHEETS = new Set(["/chat-options", "/accounts", "/add-account", "/update-available", "/turn-on-notifications"]);

function modeFor(path: string): Mode | null {
  if (path === "/chats") return "list";
  if (/^\/group\/[^/]+$/.test(path)) return "chat";
  return null;
}

const SIZE = 44;

export function TopButtons() {
  const path = usePathname();
  // The last Chats or chat screen shown, for a sheet opened over it.
  const [last, setLast] = useState<Mode | null>(null);
  const here = modeFor(path);
  if (here && here !== last) setLast(here);
  const mode = here ?? (SHEETS.has(path) ? last : null);
  return mode ? <Buttons mode={mode} /> : null;
}

function Buttons({ mode }: { mode: Mode }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const list = useListButtons();
  const chat = useChatButtons();
  // 0 = Chats, 1 = inside a chat.
  const [p] = useState(() => new Animated.Value(mode === "chat" ? 1 : 0));

  useEffect(() => {
    const to = mode === "chat" ? 1 : 0;
    if (reduceMotion()) {
      p.setValue(to);
      return;
    }
    Animated.spring(p, { toValue: to, ...springs.enter, useNativeDriver: true }).start();
  }, [mode, p]);

  const inChat = mode === "chat";
  const split = useTwoPane() && !inChat;
  const leftWidth = useLeftWidth();
  const { width } = useWindowDimensions();
  const leftAction = inChat ? () => (router.canGoBack() ? router.back() : router.replace("/")) : list.menu;
  // A chat that hasn't registered yet keeps the button, so the + can morph into
  // Search. Taking it away for that moment would draw a new one, with no morph.
  // There is nothing to search behind a lock.
  const id = /^\/group\/([^/]+)$/.exec(usePathname())?.[1] ?? "";
  const group = useGroupSummary(id)?.group;
  const locked = Boolean(group?.locked);
  // DestinyAI's chat has "..." there rather than search.
  const more = inChat && (chat ? !!chat.options : group?.kind === "assistant");
  const shut = !useUnlockedChats().has(id) && locked;
  // On Chats the "..." opens Apple's menu; in a chat it is Back, with no items.
  const menuItems = inChat ? [] : (list.menuActions ?? []).map(({ id, title, symbol, disabled }) => ({ id, title, symbol, disabled }));
  const rightAction = inChat ? (shut ? null : chat ? (chat.options ?? chat.search) : () => {}) : list.add;

  // Each icon fades and scales as the other takes over.
  const fade = (from: number, to: number) => p.interpolate({ inputRange: [0, 1], outputRange: [from, to] });
  const icon = (visible: 0 | 1) => ({
    opacity: fade(visible === 0 ? 1 : 0, visible === 0 ? 0 : 1),
    transform: [{ scale: fade(visible === 0 ? 1 : 0.5, visible === 0 ? 0.5 : 1) }, { rotate: p.interpolate({ inputRange: [0, 1], outputRange: visible === 0 ? ["0deg", "90deg"] : ["-90deg", "0deg"] }) }],
  });
  const layer = { position: "absolute" as const, alignItems: "center" as const, justifyContent: "center" as const, width: SIZE, height: SIZE };

  // iPhone Duo moves the status bar to the side, so the large "Chats" title starts
  // at the very top: both buttons go to the right of it instead of across it.
  const sideBar = Platform.OS === "ios" && !inChat && !split && (insets.left > 0 || insets.right > 0) && insets.top < 30;
  const bar = { position: "absolute" as const, gap: 10, top: insets.top - HEADER_LIFT, left: insets.left, right: split ? width - leftWidth : insets.right, height: 56, flexDirection: "row" as const, alignItems: "center" as const, justifyContent: sideBar ? ("flex-end" as const) : ("space-between" as const), paddingHorizontal: 16 };
  const size = { width: SIZE, height: SIZE };

  if (liquidGlass && NativeTopButton) {
    return (
      <View pointerEvents="box-none" style={bar}>
        {leftAction ? (
          <NativeTopButton
            size={SIZE}
            symbol={inChat ? "chevron.left" : "ellipsis"}
            tint={null}
            dark={t.dark}
            label={inChat ? "Back" : "More"}
            onButtonPress={leftAction}
            items={menuItems}
            onItemPress={(e) => list.menuActions?.find((a) => a.id === e.nativeEvent.id)?.run()}
          />
        ) : (
          <View style={size} />
        )}
        {rightAction ? (
          <NativeTopButton size={SIZE} symbol={more ? "ellipsis" : inChat ? "magnifyingglass" : "plus"} tint={inChat ? null : ORANGE} dark={t.dark} label={more ? "Chat options" : inChat ? "Search in this chat" : "New group"} onButtonPress={rightAction} />
        ) : (
          <View style={size} />
        )}
      </View>
    );
  }

  return (
    <View pointerEvents="box-none" style={bar}>
      {leftAction ? (
        <PressableScale accessibilityRole="button" accessibilityLabel={inChat ? "Back" : "More"} onPress={leftAction} hitSlop={4} scaleTo={0.9}>
          <GlassSurface interactive style={[{ width: SIZE, height: SIZE, borderRadius: SIZE / 2, alignItems: "center", justifyContent: "center" }, t.shadow]}>
            <Animated.View pointerEvents="none" style={[layer, icon(0)]}>
              <Icon name="more" size={24} color={t.text} strokeWidth={2.6} />
            </Animated.View>
            <Animated.View pointerEvents="none" style={[layer, icon(1)]}>
              <Icon name="back" size={22} color={t.text} strokeWidth={2.2} />
            </Animated.View>
          </GlassSurface>
        </PressableScale>
      ) : (
        <View style={{ width: SIZE }} />
      )}
      {rightAction ? (
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={more ? "Chat options" : inChat ? "Search in this chat" : "New group"}
          onPress={rightAction}
          hitSlop={4}
          scaleTo={0.9}
        >
          <GlassSurface interactive style={[{ width: SIZE, height: SIZE, borderRadius: SIZE / 2, alignItems: "center", justifyContent: "center" }, t.shadow]}>
            {/* The orange disc fills the button on Chats and shrinks away in a chat, leaving the glass. */}
            <Animated.View pointerEvents="none" style={[layer, { borderRadius: SIZE / 2, backgroundColor: ORANGE, opacity: fade(1, 0), transform: [{ scale: fade(1, 0.6) }] }]} />
            <Animated.View pointerEvents="none" style={[layer, icon(0)]}>
              <Icon name="plus" size={22} color="#FFFFFF" strokeWidth={2.6} />
            </Animated.View>
            <Animated.View pointerEvents="none" style={[layer, icon(1)]}>
              <Icon name={more ? "more" : "search"} size={more ? 24 : 22} color={t.text} strokeWidth={more ? 2.6 : 2.2} />
            </Animated.View>
          </GlassSurface>
        </PressableScale>
      ) : (
        <View style={{ width: SIZE }} />
      )}
    </View>
  );
}
