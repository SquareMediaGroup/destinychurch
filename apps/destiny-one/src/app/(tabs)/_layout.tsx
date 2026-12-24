// Chats / Church / Search / Profile, on the system tab bar (UITabBarController).
//
// DestinyAI is the round button at the end, from iOS 26. One tab can be drawn apart
// from the others, and the system keeps it bottom right. On iOS 27 that's the "prominent" tab, which has to be asked
// for; on iOS 26 it's whichever has the search role. `disabled` makes it a button: the press reaches us, no tab is selected.
// Elsewhere it floats over Chats instead (components/AskDestinyAI.tsx).
//
// On iOS 26 this is Apple's real Liquid Glass tab bar: it floats and
// follows Reduce Transparency / Reduce Motion by itself. It shrinks as you scroll only while a sermon is playing. Screens
// manage their own insets (automatic content insets are off) and pad the
// bottom to clear the bar.
//
// Double pressing the Profile tab hops to the most recently used other account.
// (The old long-press on Profile is gone: the system bar has no long-press
// hook. All accounts are still reachable from the Profile screen.)

import { useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import { isDoublePress } from "@destiny/shared";
import { NativeTabs } from "expo-router/unstable-native-tabs";
import { openDestinyAI, useAskUnread } from "@/components/AskDestinyAI";
import { liquidGlass } from "@/components/GlassSurface";
import { MiniPlayer } from "@/components/MiniPlayer";
import { useTwoPane } from "@/components/Pane";
import { useTabAvatar } from "@/components/TabAvatar";
import { withAlpha } from "@/components/ui";
import { confirmOwner, nextAccountSlot } from "@/lib/accounts";
import { haptic } from "@/lib/haptics";
import { setBadge } from "@/lib/push";
import { useSegments } from "expo-router";
import { rememberTab } from "@/state/lastTab";
import { useChatPrefs } from "@/state/chatPrefs";
import { usePlayer } from "@/state/player";
import { useSession } from "@/state/session";
import { useTheme } from "@/theme/tokens";

const CHURCH_ICON = { default: require("../../../assets/tabs/church.png"), selected: require("../../../assets/tabs/church-fill.png") };
// For Android, which has no SF Symbols: the app's own line icons. iOS uses `sf` over these.
const CHATS_ICON = require("../../../assets/tabs/chats.png");
const SEARCH_ICON = require("../../../assets/tabs/search.png");
const PERSON_ICON = require("../../../assets/tabs/person.png");

// Neither is passed on by Expo Router itself yet. "ask" is the route's name.
const SEARCH_SLOT = { ios: { role: "search" as const } };
const ASK_APART = { ios: { prominentScreenKey: "ask" } };

/** The podcast playing now, in the tab bar's own accessory. Inline is when the bar has shrunk. */
function NowPlaying() {
  return <MiniPlayer compact={NativeTabs.BottomAccessory.usePlacement() === "inline"} />;
}

export default function TabsLayout() {
  const t = useTheme();
  const { switchTo, accounts, me, communities, assistant } = useSession();
  const { markedUnread } = useChatPrefs();
  const askUnread = useAskUnread(assistant);
  // How many chats have something unread, or are marked unread (muted and archived ones don't count), on the Chats tab.
  const unreadChats = (communities ?? []).reduce((n, c) => n + c.groups.filter((g) => (g.unreadCount > 0 || markedUnread.includes(g.id)) && !g.muted && !g.archived).length, 0);
  // The same number on the app icon, once the list has loaded (0 before then would wipe it).
  const listed = !!communities;
  useEffect(() => {
    if (listed) void setBadge(unreadChats);
  }, [listed, unreadChats]);
  const lastProfilePress = useRef<number | null>(null);

  /** Double press on Profile: hop to the most recently used other account (Face ID only if it's been a while). */
  async function quickSwitch() {
    const slot = nextAccountSlot();
    const target = accounts.find((a) => a.slot === slot);
    if (!slot || !target) return;
    if (!(await confirmOwner(target.displayName, slot))) return;
    haptic.selection();
    await switchTo(slot, { announce: true });
  }

  // Your own picture as the Profile icon (a circle, with a tint ring when selected); the person symbol until one is set.
  const { icons: avatarIcons, renderer: avatarRenderer } = useTabAvatar(me?.avatarUrl, t.tint);

  // Launched with an iPhone Duo already unfolded, iOS never draws the side tab
  // bar until the device is folded and reopened. Hiding it for a moment and
  // showing it again makes it lay itself out.
  const wide = useTwoPane();
  const [wideAtLaunch] = useState(wide);
  const [nudge, setNudge] = useState(false);
  useEffect(() => {
    if (Platform.OS !== "ios" || !wideAtLaunch) return;
    const hide = setTimeout(() => setNudge(true), 300);
    const show = setTimeout(() => setNudge(false), 600);
    return () => {
      clearTimeout(hide);
      clearTimeout(show);
    };
  }, [wideAtLaunch]);

  const listening = usePlayer().episode !== null;
  const askInBar = liquidGlass && !!assistant && !assistant.archived;

  // A selection tick as you move between tabs.
  const tabTick = { tabPress: () => haptic.selection() };

  const tab = (useSegments() as string[])[1];
  useEffect(() => rememberTab(tab), [tab]);

  return (
    <>
      <NativeTabs
        // Only while a sermon plays: shrunk, the bar and the mini-player share one line. With
        // nothing playing it would just hide three tabs, so changing tab took two taps.
        minimizeBehavior={listening ? "onScrollDown" : "never"}
        tintColor={t.tint}
        hidden={nudge}
        unstable_nativeProps={askInBar ? ASK_APART : undefined}
        // Before iOS 26 the system bar turns see-through whenever it thinks nothing is scrolled
        // under it. It can't tell here (the screens manage their own insets), so list text
        // showed through the labels: keep its normal blurred background instead.
        disableTransparentOnScrollEdge={Platform.OS === "ios" && !liquidGlass}
        // Android's Material bar, left alone, labels only the selected tab and takes its
        // colours from the system. iOS needs none of this.
        {...(Platform.OS === "android"
          ? {
              labelVisibilityMode: "labeled" as const,
              labelStyle: { default: { color: t.muted }, selected: { color: t.tint } },
              backgroundColor: t.bg,
              iconColor: { default: t.muted, selected: t.tint },
              indicatorColor: withAlpha(t.tint, 0.16),
              rippleColor: withAlpha(t.tint, 0.12),
            }
          : null)}
      >
        {liquidGlass && listening ? (
          <NativeTabs.BottomAccessory>
            <NowPlaying />
          </NativeTabs.BottomAccessory>
        ) : null}
        <NativeTabs.Trigger name="chats" accessibilityLabel="Chats" disableAutomaticContentInsets listeners={tabTick}>
          <NativeTabs.Trigger.Label>Chats</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf={{ default: "bubble.left.and.bubble.right", selected: "bubble.left.and.bubble.right.fill" }} src={CHATS_ICON} renderingMode="template" />
          {unreadChats > 0 && <NativeTabs.Trigger.Badge>{unreadChats > 99 ? "99+" : String(unreadChats)}</NativeTabs.Trigger.Badge>}
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="church" accessibilityLabel="Church" disableAutomaticContentInsets listeners={tabTick}>
          <NativeTabs.Trigger.Label>Church</NativeTabs.Trigger.Label>
          {/* Our own drawing: Apple has no church symbol, and building.columns reads as a bank. */}
          <NativeTabs.Trigger.Icon src={CHURCH_ICON} renderingMode="template" />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="find" accessibilityLabel="Search" disableAutomaticContentInsets listeners={tabTick}>
          <NativeTabs.Trigger.Label>Search</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf="magnifyingglass" src={SEARCH_ICON} renderingMode="template" />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger
          name="profile"
          accessibilityLabel="Profile"
          disableAutomaticContentInsets
          listeners={{
            tabPress: () => {
              haptic.selection();
              const now = Date.now();
              if (isDoublePress(lastProfilePress.current, now)) {
                lastProfilePress.current = null;
                void quickSwitch();
                return;
              }
              lastProfilePress.current = now;
            },
          }}
        >
          <NativeTabs.Trigger.Label>Profile</NativeTabs.Trigger.Label>
          {/* Android tints every tab image one colour, which turns a photo into a grey disc: the symbol there. */}
          {avatarIcons && Platform.OS === "ios" ? (
            <NativeTabs.Trigger.Icon src={avatarIcons} renderingMode="original" />
          ) : (
            <NativeTabs.Trigger.Icon sf={{ default: "person.crop.circle", selected: "person.crop.circle.fill" }} src={PERSON_ICON} renderingMode="template" />
          )}
        </NativeTabs.Trigger>
        <NativeTabs.Trigger
          name="ask"
          role="search"
          // iOS 26.1 goes by this rather than `role`.
          unstable_nativeProps={SEARCH_SLOT}
          disabled
          hidden={!askInBar}
          accessibilityLabel={askUnread ? "DestinyAI, new answer" : "DestinyAI"}
          disableAutomaticContentInsets
          listeners={{ tabPress: () => assistant && openDestinyAI(assistant.id, wide) }}
        >
          <NativeTabs.Trigger.Label>DestinyAI</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf="sparkles" src={SEARCH_ICON} renderingMode="template" />
          {askUnread ? <NativeTabs.Trigger.Badge>1</NativeTabs.Trigger.Badge> : null}
        </NativeTabs.Trigger>
      </NativeTabs>
      {avatarRenderer}
    </>
  );
}
