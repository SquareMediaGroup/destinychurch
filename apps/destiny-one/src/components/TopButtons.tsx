// The round buttons along the top, drawn once above the navigator so they
// morph as you move between screens instead of sliding away with them:
//
//   Chats         "..." and an orange +
//   a chat        back, and search ("..." in DestinyAI's)
//   other pages   back, and whatever the page puts at the right
//
// Each screen says what its buttons do through state/topButtons.ts: Chats and
// a chat directly, the rest with <HeaderButtons>. A sheet leaves the buttons of
// the page under it as they were.
//
// On iOS 26 they're Apple's own glass (modules/glass-header): Back stays put,
// symbols turn into each other, and a pill splits or closes up. Elsewhere only
// Chats and a chat share theirs, cross-fading our icons; other pages draw
// their own.

import { useEffect, useState } from "react";
import { Animated, Platform, View, useWindowDimensions } from "react-native";
import { router, usePathname, useRootNavigationState } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { GlassSurface, liquidGlass } from "@/components/GlassSurface";
import { HEADER_LIFT } from "@/components/ScreenInsets";
import { GlassHeader, type GlassHeaderButton } from "@/components/GlassHeader";
import { Icon } from "@/components/Icon";
import { PressableScale, reduceMotion, springs } from "@/components/Motion";
import { useLeftWidth, useTwoPane } from "@/components/Pane";
import { useUnlockedChats } from "@/state/chatLock";
import { useGroupSummary } from "@/state/session";
import { pageUnder } from "@/lib/sheetScreens";
import { useChatButtons, useLeavingPage, useListButtons, usePageHeaders } from "@/state/topButtons";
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
  return liquidGlass && GlassHeader ? <NativeButtons /> : <DrawnButtons />;
}

interface NavRoute {
  key: string;
  name: string;
  params?: object;
  state?: NavState;
}
interface NavState {
  index?: number;
  routes: NavRoute[];
}

/** The root stack's own state: expo-router wraps it in a route or two of its own. */
function rootStack(state: NavState | undefined): NavState | undefined {
  let at = state;
  while (at?.routes.length === 1 && at.routes[0].name.startsWith("__") && at.routes[0].state) at = at.routes[0].state;
  return at;
}

function NativeButtons() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const leftWidth = useLeftWidth();
  const twoPane = useTwoPane();
  const path = usePathname();
  const stack = rootStack(useRootNavigationState() as NavState | undefined);
  const list = useListButtons();
  const chat = useChatButtons();
  const pages = usePageHeaders();

  const leaving = useLeavingPage();

  const top = stack ? (stack.index ?? stack.routes.length - 1) : 0;
  const page = stack ? pageUnder(stack.routes, top > 0 && stack.routes[top].key === leaving ? top - 1 : top) : null;
  const tab = page?.name === "(tabs)" ? page.state?.routes[page.state.index ?? 0]?.name : undefined;
  const onChats = page?.name === "(tabs)" && (tab ? tab === "chats" : path === "/chats");
  const inChat = page?.name === "group/[id]/index";
  const id = inChat ? String((page.params as { id?: string } | undefined)?.id ?? "") : "";
  const group = useGroupSummary(id)?.group;
  const unlocked = useUnlockedChats();
  const header = page ? pages.get(page.key) : undefined;
  const back = { id: "back", symbol: "chevron.left", label: "Back" };

  let leading: GlassHeaderButton | null = null;
  let trailing: GlassHeaderButton[][] = [];
  const run: Record<string, () => void> = { back: () => (router.canGoBack() ? router.back() : router.replace("/")) };
  if (onChats) {
    if (list.menu) leading = { id: "menu", symbol: "ellipsis", label: "More", items: (list.menuActions ?? []).map(({ id, title, symbol, disabled }) => ({ id, title, symbol, disabled })) };
    if (list.add) trailing = [[{ id: "add", symbol: "plus", label: "New group", prominent: true }]];
    run.menu = () => list.menu?.();
    run.add = () => list.add?.();
  } else if (inChat) {
    leading = back;
    // DestinyAI's chat has "..." there rather than search. There is nothing to search behind a lock.
    const more = chat ? !!chat.options : group?.kind === "assistant";
    const shut = Boolean(group?.locked) && !unlocked.has(id);
    // A chat that hasn't registered yet keeps the button, so the + can morph into it.
    if (!shut && (!chat || chat.options || chat.search)) trailing = [[more ? { id: "options", symbol: "ellipsis", label: "Chat options" } : { id: "search", symbol: "magnifyingglass", label: "Search in this chat" }]];
    run.options = () => chat?.options?.();
    run.search = () => chat?.search?.();
  } else if (header) {
    leading = back;
    run.back = header.back;
    trailing = header.groups.map((buttons) => buttons.map(({ id, symbol, label, prominent, disabled }) => ({ id, symbol, label, prominent, disabled })));
    for (const b of header.groups.flat()) run[b.id] = b.onPress;
  }

  // In the split view the Chats buttons belong to the left half.
  const split = twoPane && onChats;
  // iPhone Duo moves the status bar to the side, so the large "Chats" title starts at the very top: both
  // buttons go to the right of it instead of across it.
  const together = onChats && !split && (insets.left > 0 || insets.right > 0) && insets.top < 30;
  if (!GlassHeader) return null;
  return (
    <GlassHeader
      style={{ position: "absolute", top: insets.top - HEADER_LIFT, left: insets.left, right: split ? width - leftWidth : insets.right, height: 56 }}
      leading={leading}
      trailing={trailing}
      together={together}
      dark={t.dark}
      onPressButton={(e) => run[e.nativeEvent.id]?.()}
      onPressItem={(e) => list.menuActions?.find((a) => a.id === e.nativeEvent.id)?.run()}
    />
  );
}

function DrawnButtons() {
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
