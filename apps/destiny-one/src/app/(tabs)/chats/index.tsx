// B1 Chats — variant 1B "Cards and filters": All / Unread / Favourites / News
// (announcements) chips, then one card per community, the one with the newest
// message first (lib/chatOrder.ts), with "See all" to the community page.
// Archived is the last row.
//
// Press and hold a chat to peek at it (as in WhatsApp): the system context
// menu shows the conversation, read-only and without marking it read, with
// Mark as read / Pin / Mute / Group info underneath. Tapping the preview opens it.
//
// Swipe a chat left for More (the chat-options sheet) and Archive; right for
// Read/Unread and Pin. The "..." button top left offers Select chats (pick
// several, then Read or Archive them together) and Read all.
//
// DestinyAI isn't a row in the list: it's the round button in the tab bar on iOS 26
// ((tabs)/_layout.tsx), and floats bottom right elsewhere (components/AskDestinyAI.tsx).
//
// The buttons along the top stay put while the list scrolls under them, over
// a progressive blur (components/ScrollEdgeBlur.tsx). On iOS 26 the title and
// blur are the system's (_layout.tsx), and select mode's Done sits in its bar.

import { useEffect, useMemo, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { ActionSheetIOS, Animated, Linking, Platform, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { Link, Stack, router, useIsFocused, usePathname } from "expo-router";
import GroupChat from "@/app/group/[id]";
import { SplitView, useTwoPane } from "@/components/Pane";
import { setPanes, usePanes } from "@/state/panes";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { HEADER_LIFT, useTabBarClearance, withTabBarInsets } from "@/components/ScreenInsets";
import { GlassSurface, liquidGlass } from "@/components/GlassSurface";
import { CardGroupRow, useRowLabel, orderedGroups } from "@/components/GroupRows";
import { SwipeActions, type SwipeAction } from "@/components/Swipe";
import { HEADER_BAR, ScrollEdgeBlur, useScrollEdge } from "@/components/ScrollEdgeBlur";
import { choose } from "@/lib/choose";
import { AskButton } from "@/components/AskDestinyAI";
import { Icon } from "@/components/Icon";
import { Appear, PressableScale, animateLayout } from "@/components/Motion";
import { SeasonalGreeting } from "@/components/EasterEggs";
import { WelcomeChecklist } from "@/components/WelcomeChecklist";
import { VerseOfTheDay } from "@/components/VerseOfTheDay";
import { Bone, Card, EmptyState, ErrorState, LargeTitle, Separator, SkeletonGroup } from "@/components/ui";
import { anyUnread, canPin, isUnread, markChatRead, markChatUnread, readAllChats, toggleChatMute, toggleChatPin, toggleChatRead } from "@/lib/chatActions";
import { newestFirst } from "@/lib/chatOrder";
import { haptic } from "@/lib/haptics";
import { currentOpenGroup, prefetchGroup, toggleChatArchive } from "@/lib/queries";
import { useSettleList } from "@/lib/useSettleList";
import { D1_STATUS_URL, type D1GroupSummary } from "@destiny/shared";
import { isDeletedChat, useChatPrefs } from "@/state/chatPrefs";
import { useSession } from "@/state/session";
import { useRegisterListButtons, type MenuAction } from "@/state/topButtons";
import { ORANGE, useTheme } from "@/theme/tokens";

type Filter = "all" | "unread" | "favourites" | "announcements";
const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "unread", label: "Unread" },
  { key: "favourites", label: "Favourites" },
  // "Announcements" in full pushed this off the side of the screen.
  { key: "announcements", label: "News" },
];

const EMPTY: Record<Filter, { title: string; body: string }> = {
  all: { title: "No chats here", body: "Chats you've deleted come back when someone sends a new message." },
  unread: { title: "All caught up", body: "You've read everything." },
  favourites: { title: "No favourites yet", body: "Swipe a chat left, tap More, then Add to Favourites." },
  announcements: { title: "No announcements", body: "None of your communities have announcements." },
};

// White labels on these all pass 4.5:1.
const BLUE = "#0B62D6";
const SLATE = "#363F48";
const GREY = "#5B6570";
const PIN = "#9A4A0E"; // a deep brand orange

/** Swipe left: More (the chat-options sheet) and Archive. */
function trailingActions(g: D1GroupSummary): SwipeAction[] {
  const actions: SwipeAction[] = [{ key: "more", label: "More", icon: "more", bg: SLATE, onPress: () => router.push({ pathname: "/chat-options", params: { id: g.id } }) }];
  if (g.kind !== "announcements") actions.push({ key: "archive", label: g.archived ? "Unarchive" : "Archive", icon: g.archived ? "unarchive" : "archive", bg: GREY, onPress: () => toggleChatArchive(g) });
  return actions;
}

/** Swipe right: Read or Unread, and Pin. */
function leadingActions(g: D1GroupSummary, pinned: boolean): SwipeAction[] {
  const unread = isUnread(g);
  const actions: SwipeAction[] = [{ key: "read", label: unread ? "Read" : "Unread", icon: unread ? "checks" : "unread", bg: BLUE, onPress: () => toggleChatRead(g) }];
  if (canPin(g)) actions.push({ key: "pin", label: pinned ? "Unpin" : "Pin", icon: pinned ? "unpin" : "pin", bg: PIN, onPress: () => toggleChatPin(g) });
  return actions;
}

/** One chat in the list: swipe actions, or a tick circle while selecting. */
function Row({ group: g, selecting, selected, onToggle }: { group: D1GroupSummary; selecting: boolean; selected: boolean; onToggle: (id: string) => void }) {
  const t = useTheme();
  const prefs = useChatPrefs();
  if (selecting) {
    return (
      <CardGroupRow
        group={g}
        selected={selected}
        onPress={() => {
          haptic.selection();
          onToggle(g.id);
        }}
      />
    );
  }
  return (
    <SwipeActions actions={trailingActions(g)} leading={leadingActions(g, prefs.pinned.includes(g.id))} background={t.card}>
      <SpokenRow group={g}>
        <ChatRow group={g} />
      </SpokenRow>
    </SwipeActions>
  );
}

/**
 * The row as VoiceOver meets it. expo-router's press-and-hold link has no size of
 * its own, so iOS can't find the row inside it: this names it from outside, and
 * offers what's behind the swipe and the hold as actions.
 */
function SpokenRow({ group: g, children }: { group: D1GroupSummary; children: ReactNode }) {
  const prefs = useChatPrefs();
  const split = useTwoPane();
  const label = useRowLabel(g);
  if (Platform.OS !== "ios") return children;
  const actions: { name: string; label: string; run: () => void }[] = [
    { name: "read", label: g.unreadCount > 0 || prefs.markedUnread.includes(g.id) ? "Mark as read" : "Mark as unread", run: () => toggleChatRead(g) },
    ...(canPin(g) ? [{ name: "pin", label: prefs.pinned.includes(g.id) ? "Unpin" : "Pin", run: () => toggleChatPin(g) }] : []),
    { name: "mute", label: g.muted ? "Unmute" : "Mute", run: () => toggleChatMute(g) },
    { name: "more", label: "More", run: () => router.push({ pathname: "/chat-options", params: { id: g.id } }) },
  ];
  return (
    <View
      accessible
      accessibilityRole="button"
      accessibilityLabel={label}
      onAccessibilityTap={() => (split ? setPanes({ chat: g.id }) : router.push(`/group/${g.id}`))}
      accessibilityActions={actions.map(({ name, label: said }) => ({ name, label: said }))}
      onAccessibilityAction={(e) => actions.find((a) => a.name === e.nativeEvent.actionName)?.run()}
    >
      {children}
    </View>
  );
}

/** A chat row that opens on tap and peeks on press and hold. */
function ChatRow({ group: g }: { group: D1GroupSummary }) {
  const prefs = useChatPrefs();
  const split = useTwoPane();
  const { chat: beside } = usePanes();
  const unread = g.unreadCount > 0 || prefs.markedUnread.includes(g.id);
  const pinned = prefs.pinned.includes(g.id);
  // A locked chat shows no peek: its messages stay behind Face ID.
  const locked = g.locked;
  return (
    <Link
      href={`/group/${g.id}`}
      asChild
      onPress={(e) => {
        if (!split) return;
        e.preventDefault();
        setPanes({ chat: g.id });
      }}
    >
      <Link.Trigger>
        <CardGroupRow group={g} current={split && beside === g.id} onPressIn={locked ? undefined : () => prefetchGroup(g.id)} />
      </Link.Trigger>
      {locked ? null : <Link.Preview />}
      <Link.Menu>
        {unread ? (
          <Link.MenuAction icon="checkmark.message" onPress={() => markChatRead(g)}>
            Mark as read
          </Link.MenuAction>
        ) : (
          <Link.MenuAction icon="message.badge" onPress={() => toggleChatRead(g)}>
            Mark as unread
          </Link.MenuAction>
        )}
        {canPin(g) ? (
          <Link.MenuAction icon={pinned ? "pin.slash" : "pin"} onPress={() => toggleChatPin(g)}>
            {pinned ? "Unpin" : "Pin"}
          </Link.MenuAction>
        ) : null}
        <Link.MenuAction icon={g.muted ? "bell" : "bell.slash"} onPress={() => toggleChatMute(g)}>
          {g.muted ? "Unmute" : "Mute"}
        </Link.MenuAction>
        {g.kind === "announcements" ? null : (
          <Link.MenuAction icon={g.archived ? "tray.and.arrow.up" : "archivebox"} onPress={() => toggleChatArchive(g)}>
            {g.archived ? "Unarchive" : "Archive"}
          </Link.MenuAction>
        )}
        {g.kind === "assistant" ? null : (
          <Link.MenuAction icon="info.circle" onPress={() => router.push(`/group/${g.id}/info`)}>
            Group info
          </Link.MenuAction>
        )}
        <Link.MenuAction icon="ellipsis" onPress={() => router.push({ pathname: "/chat-options", params: { id: g.id } })}>
          More
        </Link.MenuAction>
      </Link.Menu>
    </Link>
  );
}

export default withTabBarInsets(ChatsTab);

/** The list; on iPhone Duo unfolded, with the chat you picked beside it. */
function ChatsTab() {
  const t = useTheme();
  const split = useTwoPane();
  const { chat } = usePanes();
  const { communities, assistant } = useSession();
  // Not one of yours any more (another account, or you left it): nothing open.
  const open = chat && (assistant?.id === chat || communities?.some((c) => c.groups.some((g) => g.id === chat))) ? chat : null;
  // Folding with a chat open keeps it open, over the list; unfolding puts it back beside.
  const focused = useIsFocused();
  const path = usePathname();
  const was = useRef(split);
  useEffect(() => {
    if (was.current === split) return;
    was.current = split;
    if (!split) {
      if (focused && open) router.push(`/group/${open}`);
      return;
    }
    const full = currentOpenGroup();
    if (!full || path !== `/group/${full}` || !router.canGoBack()) return;
    setPanes({ chat: full });
    // Not back(): from Church, Search or a page, that hid the chat you were reading.
    router.dismissTo("/chats");
  }, [split, focused, open, path]);
  // Kept here, not in the list, so folding (which draws the list afresh) doesn't lose them.
  const [filter, setFilter] = useState<Filter>("all");
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const list = <Chats {...{ filter, setFilter, selecting, setSelecting, selected, setSelected }} />;
  // On its own, never inside SplitView: iOS's large title only follows a list that is the screen's first view.
  if (!split) return list;
  return (
    <SplitView
      left={list}
      params={open ? { id: open } : {}}
      background={t.bg}
      right={
        open ? (
          <GroupChat key={open} />
        ) : (
          <View style={{ flex: 1, justifyContent: "center", backgroundColor: t.bg }}>
            <EmptyState title="Pick a chat" body="It opens here, beside your list." />
          </View>
        )
      }
    />
  );
}

interface ListState {
  filter: Filter;
  setFilter: Dispatch<SetStateAction<Filter>>;
  /** Select mode, and the chats ticked so far. */
  selecting: boolean;
  setSelecting: Dispatch<SetStateAction<boolean>>;
  selected: Set<string>;
  setSelected: Dispatch<SetStateAction<Set<string>>>;
}

function Chats({ filter, setFilter, selecting, setSelecting, selected, setSelected }: ListState) {
  const t = useTheme();
  const split = useTwoPane();
  const native = liquidGlass && !split;
  // Includes the tab bar, wherever the system put it (the side, on iPhone Duo).
  const insets = useSafeAreaInsets();
  const bottomPad = useTabBarClearance(110);
  const { communities, communitiesError, refreshCommunities, isLeader, assistant, outage } = useSession();
  const [refreshing, setRefreshing] = useState(false);
  const { scrollY } = useScrollEdge();
  const settle = useSettleList<(typeof cards)[number]>(refreshing, scrollY);
  const prefs = useChatPrefs();
  const toggleSelected = (id: string) =>
    setSelected((old) => {
      const next = new Set(old);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const endSelecting = () => {
    animateLayout();
    setSelecting(false);
    setSelected(new Set());
  };

  // A community with nothing left after filtering shows no card.
  const cards = useMemo(
    () =>
      newestFirst((communities ?? [])
        .map((c) => ({
          community: c,
          groups: orderedGroups(c, prefs.pinned)
            .filter((g) => !g.archived && !isDeletedChat(prefs, g))
            .filter((g) =>
              filter === "unread"
                ? g.unreadCount > 0 || prefs.markedUnread.includes(g.id)
                : filter === "favourites"
                  ? prefs.favourites.includes(g.id)
                  : filter === "announcements"
                    ? g.kind === "announcements"
                    : true,
            ),
        }))
        .filter((x) => x.groups.length > 0)),
    [communities, filter, prefs],
  );

  const chosen = useMemo(() => {
    const all = (communities ?? []).flatMap((c) => c.groups);
    return all.filter((g) => selected.has(g.id));
  }, [communities, selected]);
  const chosenUnread = chosen.some((g) => g.unreadCount > 0 || prefs.markedUnread.includes(g.id));
  const chosenArchivable = chosen.filter((g) => g.kind !== "announcements");

  function openNewGroup() {
    router.push("/new-group");
  }

  const startSelecting = () => {
    animateLayout();
    setSelecting(true);
  };
  const canReadAll = anyUnread();

  function openMenu() {
    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions(
        { options: ["Select chats", "Read all", "Cancel"], cancelButtonIndex: 2, disabledButtonIndices: canReadAll ? [] : [1] },
        (i) => {
          if (i === 0) startSelecting();
          else if (i === 1) readAllChats();
        },
      );
    } else {
      choose("Chats", [{ label: "Select chats", run: startSelecting }, ...(canReadAll ? [{ label: "Read all", run: readAllChats }] : [])]);
    }
  }

  const archivedCount = useMemo(
    () => (communities ?? []).reduce((n, c) => n + c.groups.filter((g) => g.archived).length, 0) + (assistant?.archived ? 1 : 0),
    [communities, assistant],
  );
  const archivedUnread = useMemo(
    () => (communities ?? []).some((c) => c.groups.some((g) => g.archived && g.unreadCount > 0)) || Boolean(assistant?.archived && assistant.unreadCount > 0),
    [communities, assistant],
  );

  const onRefresh = async () => {
    haptic.tick();
    setRefreshing(true);
    await refreshCommunities();
    setRefreshing(false);
  };

  // The "..." and + are shared with the chat screen so they can morph into
  // its back and search buttons (components/TopButtons.tsx).
  const hasMenu = Boolean(communities && communities.length > 0 && !selecting);
  const menuActions = useMemo<MenuAction[] | undefined>(
    () =>
      hasMenu
        ? [
            { id: "select", title: "Select chats", symbol: "checkmark.circle", run: startSelecting },
            { id: "readAll", title: "Read all", symbol: "checkmark.message", disabled: !canReadAll, run: readAllChats },
          ]
        : undefined,
    // startSelecting only closes over setState and a layout helper.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [hasMenu, canReadAll],
  );
  useRegisterListButtons({
    menu: hasMenu ? openMenu : undefined,
    menuActions,
    add: isLeader && !selecting ? openNewGroup : undefined,
  });

  // In the system bar: select mode's Done and count. Otherwise just "Chats".
  const nativeBar = native ? (
    <Stack.Screen
      options={{
        title: !selecting ? "Chats" : selected.size === 0 ? "Select chats" : `${selected.size} selected`,
        headerRight: selecting
          ? () => (
              <Pressable accessibilityRole="button" onPress={endSelecting} hitSlop={8} style={{ paddingHorizontal: 8 }}>
                <Text style={{ fontSize: 17, fontWeight: "600", color: t.tint }}>Done</Text>
              </Pressable>
            )
          : undefined,
      }}
    />
  ) : null;

  // Stays put over the list (with the blur under it) rather than scrolling away.
  const topBar = native ? null : (
    <>
      <ScrollEdgeBlur background={t.bg} title={selecting ? undefined : "Chats"} scrollY={scrollY} />
      <View style={{ position: "absolute", top: insets.top - HEADER_LIFT, left: insets.left, right: insets.right, height: 56, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16 }}>
        <View style={{ width: selecting ? 80 : 44 }} />
        {selecting ? (
          <Text style={{ fontSize: 15, fontWeight: "600", color: t.muted }}>{selected.size === 0 ? "Select chats" : `${selected.size} selected`}</Text>
        ) : null}
        {selecting ? (
          <GlassSurface interactive style={[{ height: 44, borderRadius: 22, justifyContent: "center" }, t.shadow]}>
            <Pressable accessibilityRole="button" onPress={endSelecting} hitSlop={6} style={({ pressed }) => ({ height: 44, paddingHorizontal: 16, justifyContent: "center", opacity: pressed ? 0.6 : 1 })}>
              <Text style={{ fontSize: 17, fontWeight: "600", color: t.tint }}>Done</Text>
            </Pressable>
          </GlassSurface>
        ) : (
          // The "..." button is drawn by TopButtons, above the navigator.
          <View style={{ width: 44 }} />
        )}
      </View>
    </>
  );

  // Select mode's actions, floating above the tab bar.
  const selectBar = selecting ? (
    <View pointerEvents="box-none" style={{ position: "absolute", left: insets.left + 16, right: insets.right + 16, bottom: insets.bottom + 10, alignItems: "center" }}>
      <GlassSurface style={[{ height: 52, borderRadius: 26, flexDirection: "row", alignItems: "center", paddingHorizontal: 6, gap: 4 }, t.shadow]}>
        <SelectAction
          label={chosenUnread ? "Read" : "Unread"}
          disabled={chosen.length === 0}
          onPress={() => {
            for (const g of chosen) {
              if (chosenUnread) markChatRead(g);
              else markChatUnread(g);
            }
            haptic.success();
            endSelecting();
          }}
        />
        <SelectAction
          label="Archive"
          disabled={chosenArchivable.length === 0}
          onPress={() => {
            for (const g of chosenArchivable) if (!g.archived) toggleChatArchive(g);
            haptic.success();
            endSelecting();
          }}
        />
      </GlassSurface>
    </View>
  ) : null;

  // Where the tab bar has no place for DestinyAI. If it was archived there's no button: it's under Archived.
  const askButton =
    !liquidGlass && assistant && !assistant.archived && !selecting ? <AskButton assistant={assistant} right={insets.right + 16} bottom={insets.bottom + 14} /> : null;

  const header = (
    <View style={{ paddingTop: native ? 0 : insets.top + HEADER_BAR }}>
      {native ? null : <LargeTitle style={{ paddingHorizontal: 20, paddingTop: 2, paddingBottom: 8 }}>Chats</LargeTitle>}
      <SeasonalGreeting />
      <WelcomeChecklist />
      <VerseOfTheDay />
      {communitiesError && communities ? <OfflineBanner outage={outage} /> : null}
      {communities && communities.length > 0 ? (
        <ScrollView horizontal scrollsToTop={false} showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingTop: 10, paddingHorizontal: 16, paddingBottom: 6, gap: 8 }}>
          {FILTERS.map((f) => {
            const on = f.key === filter;
            return (
              <PressableScale
                key={f.key}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                scaleTo={0.92}
                onPress={() => {
                  if (on) return;
                  haptic.selection();
                  animateLayout();
                  setFilter(f.key);
                }}
                style={{ minHeight: 34, borderRadius: 17, paddingHorizontal: 15, justifyContent: "center", backgroundColor: on ? t.text : t.fill }}
              >
                <Text maxFontSizeMultiplier={1.4} style={{ fontSize: 15, fontWeight: "600", color: on ? t.bg : t.text }}>{f.label}</Text>
              </PressableScale>
            );
          })}
        </ScrollView>
      ) : null}
    </View>
  );

  // Below the last community, out of the way of the chats people come for.
  const archived =
    archivedCount > 0 && filter === "all" && !selecting ? (
      <Pressable accessibilityRole="button" accessibilityLabel={`Archived, ${archivedCount} chats`} onPress={() => router.push("/archived")} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, marginTop: 10, marginHorizontal: 20, paddingVertical: 14, opacity: pressed ? 0.6 : 1 })}>
        <Icon name="archive" size={20} color={t.muted} />
        <Text style={{ flex: 1, fontSize: 16, fontWeight: "600", color: t.text }}>Archived</Text>
        {archivedUnread ? <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: t.tint }} /> : null}
        <Text style={{ fontSize: 15, color: t.muted }}>{archivedCount}</Text>
        <Icon name="chevronRight" size={14} color={t.subtle} strokeWidth={2.4} />
      </Pressable>
    ) : null;

  if (!communities) {
    const waiting = communitiesError ? <ErrorState message={communitiesError} onRetry={() => void refreshCommunities()} /> : <ListSkeleton />;
    if (native) {
      return (
        <ScrollView style={{ flex: 1, backgroundColor: t.bg }} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ paddingLeft: insets.left, paddingRight: insets.right }}>
          {header}
          {waiting}
        </ScrollView>
      );
    }
    return (
      <View style={{ flex: 1, backgroundColor: t.bg, paddingLeft: insets.left, paddingRight: insets.right }}>
        {header}
        {waiting}
        {topBar}
      </View>
    );
  }

  const empty =
    communities.length === 0 ? (
      <EmptyState title="No chats yet" body="You're not in any groups yet. Your team leader will add you." />
    ) : (
      <EmptyState {...EMPTY[filter]} />
    );

  const list = (
    <Animated.FlatList
      // The system bar settles the list itself, and rests it below zero.
      {...(native ? null : settle)}
      contentInsetAdjustmentBehavior={native ? "automatic" : "never"}
      style={{ flex: 1, backgroundColor: t.bg }}
      extraData={[selecting, selected, prefs]}
      contentContainerStyle={{ paddingBottom: (native ? 24 : bottomPad) + (selecting || askButton ? 64 : 0), paddingLeft: insets.left, paddingRight: insets.right }}
      data={cards}
      keyExtractor={(x) => x.community.id}
      ListHeaderComponent={header}
      ListEmptyComponent={empty}
      ListFooterComponent={archived ?? undefined}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={ORANGE} />}
      renderItem={({ item: { community: c, groups }, index }) => (
        // Cards cascade in the first time the list shows, then stay put.
        <Appear once={`chats:${c.id}`} delay={Math.min(index, 5) * 55} from={{ y: 22, scale: 0.98 }} style={{ paddingTop: 18, paddingHorizontal: 16 }}>
          <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", paddingHorizontal: 4, paddingBottom: 8 }}>
            <Text numberOfLines={1} style={{ flex: 1, fontSize: 15, fontWeight: "600", color: t.muted }}>{c.name}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={`See all in ${c.name}`} onPress={() => router.push(`/community/${c.id}`)} hitSlop={8}>
              <Text style={{ fontSize: 15, color: t.tint }}>See all</Text>
            </Pressable>
          </View>
          <Card shadow>
            {groups.map((g, i) => (
              <View key={g.id}>
                {i > 0 ? <Separator inset={70} /> : null}
                <Row group={g} selecting={selecting} selected={selected.has(g.id)} onToggle={toggleSelected} />
              </View>
            ))}
          </Card>
        </Appear>
      )}
    />
  );

  // The list has to be the screen's first view for the system bar to follow it.
  if (native) {
    return (
      <>
        {list}
        {nativeBar}
        {selectBar}
      </>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      {list}
      {topBar}
      {selectBar}
      {askButton}
    </View>
  );
}

function SelectAction({ label, onPress, disabled }: { label: string; onPress: () => void; disabled: boolean }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({ height: 44, minWidth: 96, paddingHorizontal: 18, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? t.fill : "transparent" })}
    >
      <Text style={{ fontSize: 17, fontWeight: "600", color: disabled ? t.subtle : ORANGE }}>{label}</Text>
    </Pressable>
  );
}

/**
 * E1: shown above the list when the last refresh failed but we still have data.
 * During an outage it says so, and opens the status page.
 */
function OfflineBanner({ outage }: { outage: boolean }) {
  const t = useTheme();
  return (
    <Pressable
      disabled={!outage}
      accessibilityRole={outage ? "link" : undefined}
      onPress={() => void Linking.openURL(D1_STATUS_URL)}
      style={{ marginHorizontal: 16, marginBottom: 8, flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 12, backgroundColor: t.fill }}
    >
      <Icon name="wifiOff" size={16} color={t.muted} />
      <Text style={{ flex: 1, fontSize: 13, color: t.muted }}>
        {outage ? "Destiny One is having an outage. Showing your last update." : "Can't connect. Showing your last update."}
      </Text>
      {outage ? <Text style={{ fontSize: 13, fontWeight: "600", color: t.tint }}>Status</Text> : null}
    </Pressable>
  );
}

/** E6: chat list skeleton, shaped like the community cards. */
function ListSkeleton() {
  return (
    <SkeletonGroup label="Loading chats" style={{ paddingTop: 18, paddingHorizontal: 16, gap: 18 }}>
      {[3, 2].map((rows, c) => (
        <View key={c} style={{ gap: 8 }}>
          <Bone width={120} height={14} style={{ marginLeft: 4 }} />
          <Card>
            {Array.from({ length: rows }, (_, i) => (
              <View key={i}>
                {i > 0 ? <Separator inset={70} /> : null}
                <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingLeft: 14, paddingVertical: 12 }}>
                  <Bone width={44} height={44} radius={14} />
                  <View style={{ flex: 1, gap: 8, paddingRight: 14 }}>
                    <Bone width={`${45 + ((i * 17 + c * 9) % 30)}%`} height={14} />
                    <Bone width={`${70 + ((i * 11) % 20)}%`} height={12} />
                  </View>
                </View>
              </View>
            ))}
          </Card>
        </View>
      ))}
    </SkeletonGroup>
  );
}
