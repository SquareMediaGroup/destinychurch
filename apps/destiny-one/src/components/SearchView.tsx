// Search. The tab covers everything: your chats and groups (by name, department
// or community, from the cached chat list), groups you could ask to join, church
// events, Bible verses and messages. Opened from a chat it is messages and chats
// only. Messages (GET /search/messages: only groups you're in, since you
// joined, never deleted messages).
//
// Two homes: the Search tab ("tab") and the full-screen search opened from
// inside a chat ("modal", with Cancel and the keyboard already up). Opened
// from a chat it searches that chat first ("In <group>"), with "All chats"
// one tap away. Tapping a message opens its chat scrolled to it.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Pressable, SectionList, StyleSheet, Text, View, type TextInputInstance } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTabBarClearance } from "@/components/ScreenInsets";
import { MIN_SEARCH_CHARS, findReference, type D1CommunitySummary, type D1DiscoverGroup, type D1EventSummary, type D1GroupSummary, type D1MessageHit, type D1Passage } from "@destiny/shared";
import { liquidGlass } from "@/components/GlassSurface";
import { useTwoPane } from "@/components/Pane";
import { EventRow } from "@/components/EventRow";
import { Icon } from "@/components/Icon";
import { Avatar, EmptyState, Field, LargeTitle, TextButton } from "@/components/ui";
import { api } from "@/lib/api";
import { eventActions } from "@/lib/events";
import { listTime, plural } from "@/lib/format";
import { prefetchGroup, useEvents } from "@/lib/queries";
import { useBibleReading } from "@/state/bible";
import { useUnlockedChats } from "@/state/chatLock";
import { jumpTo } from "@/state/jump";
import { errorMessage, useSession } from "@/state/session";
import { ORANGE, useTheme } from "@/theme/tokens";

type GroupHit = { g: D1GroupSummary; c: D1CommunitySummary };
type Item = { kind: "group"; hit: GroupHit } | { kind: "join"; hit: D1DiscoverGroup } | { kind: "event"; hit: D1EventSummary } | { kind: "reference"; hit: { passageId: string; label: string } } | { kind: "message"; hit: D1MessageHit } | { kind: "verse"; hit: D1Passage };

/** A window of the body around the first matching word, split for highlighting. */
function snippet(body: string, query: string): { pre: string; hit: string; post: string } {
  const words = query.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const lower = body.toLowerCase();
  let at = -1;
  let len = 0;
  for (const w of words) {
    const i = lower.indexOf(w);
    if (i >= 0 && (at < 0 || i < at)) {
      at = i;
      len = w.length;
    }
  }
  if (at < 0) return { pre: body, hit: "", post: "" };
  const start = Math.max(0, at - 40);
  return { pre: (start > 0 ? "…" : "") + body.slice(start, at), hit: body.slice(at, at + len), post: body.slice(at + len) };
}

/** `groupId`: the chat this search was opened from (modal only). */
export function SearchView({ mode, groupId }: { mode: "tab" | "modal"; groupId?: string }) {
  const isTab = mode === "tab";
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const split = useTwoPane();
  // As a tab, the tab bar can be on the side (iPhone Duo), so clear it on every
  // edge. As a full-screen modal, the root stack already pads the sides.
  const tabBottom = useTabBarClearance(120);
  const side = isTab ? { paddingLeft: insets.left, paddingRight: insets.right } : null;
  const { communities } = useSession();
  const [query, setQuery] = useState("");
  const [allChats, setAllChats] = useState(false);
  const inputRef = useRef<TextInputInstance>(null);
  // The first time you land on the Search tab, the keyboard comes up (the modal does it with autoFocus).
  // Coming back from a result it doesn't: it would cover the results you came back to.
  const landed = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!isTab || landed.current) return;
      landed.current = true;
      const id = setTimeout(() => inputRef.current?.focus(), 50);
      return () => clearTimeout(id);
    }, [isTab]),
  );
  const scope = groupId && !allChats ? groupId : undefined;
  const scopeName = useMemo(() => {
    for (const c of communities ?? []) for (const g of c.groups) if (g.id === groupId) return g.name;
    return null;
  }, [communities, groupId]);
  const [result, setResult] = useState<{ q: string; scope?: string; messages: D1MessageHit[]; error: string | null } | null>(null);
  const q = query.trim();
  // The last results stay on screen while the next search runs.
  const searching = q.length >= MIN_SEARCH_CHARS;
  // Nothing said in a locked chat, unless it's open to me right now.
  const unlocked = useUnlockedChats();
  const hidden = new Set((communities ?? []).flatMap((c) => c.groups.filter((g) => g.locked && !unlocked.has(g.id)).map((g) => g.id)));
  const messages = searching ? (result?.messages ?? []).filter((m) => !hidden.has(m.groupId)) : [];
  const current = result?.q === q && result?.scope === scope;
  const loading = searching && !current;
  const error = searching && current ? result.error : null;

  // From the tab, results open on top of it. From a chat, its own messages go
  // back to it (past Group info, if that's where search was opened); other
  // chats replace the search.
  const open = (id: string) => {
    if (isTab) router.push(`/group/${id}`);
    else if (id === groupId) router.dismissTo(`/group/${id}`);
    else router.replace(`/group/${id}`);
  };
  const openMessage = (hit: D1MessageHit) => {
    jumpTo.set(hit.groupId, hit.id);
    open(hit.groupId);
  };

  const groups = useMemo(() => {
    const lq = q.toLowerCase();
    if (!lq || scope) return [];
    const out: GroupHit[] = [];
    for (const c of communities ?? [])
      for (const g of c.groups) if ([g.name, g.department ?? "", c.name].some((s) => s.toLowerCase().includes(lq))) out.push({ g, c });
    return out;
  }, [communities, q, scope]);

  // Debounced message search.
  useEffect(() => {
    if (q.length < MIN_SEARCH_CHARS) return;
    let cancelled = false;
    const id = setTimeout(() => {
      api.searchMessages(q, scope).then(
        (r) => !cancelled && setResult({ q, scope, messages: r, error: null }),
        (err) => !cancelled && setResult((prev) => ({ q, scope, messages: prev?.messages ?? [], error: errorMessage(err) })),
      );
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(id);
    };
  }, [q, scope]);

  // Verses about what was typed (YouVersion's search), on the Search tab only,
  // and only once typing has stopped.
  const [settled, setSettled] = useState("");
  useEffect(() => {
    const id = setTimeout(() => setSettled(q), 500);
    return () => clearTimeout(id);
  }, [q]);
  const verses = useQuery({ queryKey: ["bibleSearch", settled], queryFn: () => api.bibleSearch(settled), enabled: isTab && settled.length >= 3, staleTime: 3_600_000, retry: false });
  const found = isTab && settled === q ? (verses.data ?? []) : [];

  // Events and groups to join are already whole lists: filtered here as you type.
  const { data: events } = useEvents();
  const joinable = useQuery({ queryKey: ["discover"], queryFn: () => api.discoverGroups(), enabled: isTab && q.length >= MIN_SEARCH_CHARS, staleTime: 60_000, retry: false });
  const has = (...fields: (string | null)[]) => fields.some((f) => f?.toLowerCase().includes(q.toLowerCase()));
  const wanted = isTab && q.length >= MIN_SEARCH_CHARS;
  const foundEvents = wanted ? (events ?? []).filter((e) => has(e.name, e.location)).sort((a, b) => a.startsAt.localeCompare(b.startsAt)).slice(0, 5) : [];
  const toJoin = wanted ? (joinable.data ?? []).filter((g) => has(g.name, g.blurb, g.communityName, g.meetingArea)).slice(0, 5) : [];
  // "John 3" typed in full goes straight there.
  const reference = isTab ? findReference(q) : null;
  const { version } = useBibleReading();
  const read = (passageId: string, bibleId: number) => router.push({ pathname: "/passage", params: { id: passageId.split(".").slice(0, 2).join("."), bible: String(bibleId), whole: "1" } });

  // Alongside anything else, three verses are enough; on their own, show them all.
  const others = groups.length || toJoin.length || foundEvents.length || messages.length;
  const shownVerses = others ? found.slice(0, 3) : found;

  const sections = [
    ...(groups.length ? [{ title: "Groups", data: groups.map((hit): Item => ({ kind: "group", hit })) }] : []),
    ...(toJoin.length ? [{ title: "Groups you can join", data: toJoin.map((hit): Item => ({ kind: "join", hit })) }] : []),
    ...(foundEvents.length ? [{ title: "Events", data: foundEvents.map((hit): Item => ({ kind: "event", hit })) }] : []),
    ...(messages.length ? [{ title: "Messages", data: messages.map((hit): Item => ({ kind: "message", hit })) }] : []),
    // The Bible comes after your own chats, groups and events.
    ...(reference ? [{ title: "Go to", data: [{ kind: "reference", hit: reference } as Item] }] : []),
    ...(shownVerses.length ? [{ title: "Bible", data: shownVerses.map((hit): Item => ({ kind: "verse", hit })) }] : []),
  ];

  // On iOS 26 the tab's title and blur are the system's: the list is then the
  // whole screen, and the search box scrolls with it. Unfolded, there is no system bar.
  const native = isTab && liquidGlass && !split;

  const controls = (
    <>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16 }}>
        <Field
          ref={inputRef}
          value={query}
          onChangeText={setQuery}
          placeholder={scope && scopeName ? `Search in ${scopeName}` : isTab ? "Search chats, verses, events" : "Search messages and groups"}
          autoFocus={!isTab}
          autoCorrect={false}
          returnKeyType="search"
          radius={23}
          background={t.fill}
          containerStyle={{ flex: 1 }}
          inputStyle={{ minHeight: 43 }}
          leading={<Icon name="search" size={17} color={t.subtle} strokeWidth={2.2} />}
          footer={
            query ? (
              <Pressable accessibilityRole="button" onPress={() => setQuery("")} accessibilityLabel="Clear search" hitSlop={12} style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: t.subtle, alignItems: "center", justifyContent: "center" }}>
                <Icon name="close" size={9} color={t.bg} strokeWidth={4} />
              </Pressable>
            ) : null
          }
        />
        {isTab ? null : <TextButton label="Cancel" onPress={() => router.back()} />}
      </View>

      {groupId && scopeName ? (
        <View style={{ flexDirection: "row", gap: 8, paddingHorizontal: 16, paddingTop: 12 }}>
          {[
            { label: `In ${scopeName}`, on: !allChats, set: false },
            { label: "All chats", on: allChats, set: true },
          ].map((chip) => (
            <Pressable
              key={chip.label}
              accessibilityRole="button"
              accessibilityState={{ selected: chip.on }}
              onPress={() => setAllChats(chip.set)}
              style={{ maxWidth: "60%", minHeight: 32, borderRadius: 16, paddingHorizontal: 14, justifyContent: "center", backgroundColor: chip.on ? t.text : t.fill }}
            >
              <Text numberOfLines={1} maxFontSizeMultiplier={1.4} style={{ fontSize: 14, fontWeight: "600", color: chip.on ? t.bg : t.text }}>
                {chip.label}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      {isTab && !q ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Discover groups"
          onPress={() => router.push("/discover")}
          style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, marginHorizontal: 16, marginTop: 14, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 16, backgroundColor: pressed ? t.fill2 : t.fill })}
        >
          <Icon name="people" size={20} color={t.tint} strokeWidth={2} />
          <Text style={{ flex: 1, fontSize: 16, fontWeight: "600", color: t.text }}>Discover groups</Text>
          <Icon name="chevronRight" size={13} color={t.subtle} strokeWidth={2.4} />
        </Pressable>
      ) : null}
    </>
  );

  const list = (
      <SectionList
        sections={sections}
        style={native ? { flex: 1, backgroundColor: t.bg } : undefined}
        contentInsetAdjustmentBehavior={native ? "automatic" : "never"}
        ListHeaderComponent={native ? <View style={{ paddingTop: 8, paddingBottom: 18 }}>{controls}</View> : undefined}
        keyExtractor={(item) =>
          item.kind === "group" ? `g${item.hit.g.id}` : item.kind === "join" ? `j${item.hit.groupId}` : item.kind === "event" ? `e${item.hit.seriesKey}` : item.kind === "reference" ? "r" : item.kind === "verse" ? `v${item.hit.passageId}` : `m${item.hit.id}`
        }
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        stickySectionHeadersEnabled={false}
        contentContainerStyle={native ? [side, { paddingBottom: 24 }] : { paddingTop: 18, paddingBottom: isTab ? tabBottom : 40 }}
        renderSectionHeader={({ section }) => (
          <Text style={{ paddingHorizontal: 20, paddingBottom: 6, paddingTop: section.title === sections[0]?.title ? 0 : 14, fontSize: 13, fontWeight: "600", color: t.muted }}>{section.title}</Text>
        )}
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator color={ORANGE} style={{ marginTop: 40 }} />
          ) : error ? (
            <EmptyState title="Couldn't search" body={error} />
          ) : q ? (
            <EmptyState title="No results" body="Try a different word or name." />
          ) : isTab ? (
            <SearchHint />
          ) : undefined
        }
        renderItem={({ item }) => {
          if (item.kind === "group") {
            const { g, c } = item.hit;
            return (
              <Pressable accessibilityRole="button" onPressIn={() => prefetchGroup(g.id)} onPress={() => open(g.id)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8, paddingHorizontal: 20, backgroundColor: pressed ? t.fill : "transparent" })}>
                <Avatar name={g.name} size={40} announcements={g.kind === "announcements"} uri={g.iconUrl} />
                <View style={{ flex: 1, gap: 1 }}>
                  <Text style={{ fontSize: 17, fontWeight: "600", color: t.text }}>{g.name}</Text>
                  <Text style={{ fontSize: 14, color: t.muted }}>{[g.department, c.name].filter(Boolean).join(" · ")}</Text>
                </View>
              </Pressable>
            );
          }
          if (item.kind === "reference")
            return (
              <Pressable accessibilityRole="button" onPress={() => read(item.hit.passageId, version)} style={({ pressed }) => ({ paddingVertical: 12, paddingHorizontal: 20, backgroundColor: pressed ? t.fill : "transparent" })}>
                <Text style={{ fontSize: 17, fontWeight: "600", color: t.tint }}>{`Read ${item.hit.label}`}</Text>
              </Pressable>
            );
          if (item.kind === "join") {
            const g = item.hit;
            return (
              <Pressable accessibilityRole="button" onPress={() => router.push("/discover")} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8, paddingHorizontal: 20, backgroundColor: pressed ? t.fill : "transparent" })}>
                <Avatar name={g.name} size={40} />
                <View style={{ flex: 1, gap: 1 }}>
                  <Text style={{ fontSize: 17, fontWeight: "600", color: t.text }}>{g.name}</Text>
                  <Text style={{ fontSize: 14, color: t.muted }}>{[g.communityName, plural(g.memberCount, "member")].join(" · ")}</Text>
                </View>
              </Pressable>
            );
          }
          if (item.kind === "event") {
            const e = item.hit;
            return (
              <View style={{ paddingHorizontal: 16 }}>
                <EventRow event={e} onPress={() => router.push({ pathname: "/event/[slug]", params: { slug: e.slug } })} onLongPress={() => eventActions(e)} />
              </View>
            );
          }
          if (item.kind === "verse") {
            const v = item.hit;
            return (
              <Pressable
                accessibilityRole="button"
                onPress={() => read(v.passageId, v.bibleId)}
                style={({ pressed }) => ({ gap: 2, paddingVertical: 10, paddingHorizontal: 20, backgroundColor: pressed ? t.fill : "transparent" })}
              >
                <Text style={{ fontSize: 16, fontWeight: "600", color: t.text }}>{v.reference}</Text>
                <Text numberOfLines={3} style={{ fontSize: 15, lineHeight: 20, color: t.muted }}>{v.text}</Text>
              </Pressable>
            );
          }
          const m = item.hit;
          const who = m.mine ? "You" : m.sender?.displayName ?? "Former member";
          const s = snippet(m.body, q);
          return (
            <Pressable accessibilityRole="button" onPressIn={() => prefetchGroup(m.groupId)} onPress={() => openMessage(m)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "flex-start", gap: 12, paddingLeft: 20, backgroundColor: pressed ? t.fill : "transparent" })}>
              <View style={{ marginTop: 10 }}>
                <Avatar name={m.sender?.displayName ?? "Former member"} size={40} />
              </View>
              <View style={{ flex: 1, minWidth: 0, gap: 2, paddingTop: 10, paddingBottom: 12, paddingRight: 20, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.sep }}>
                <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
                  <Text numberOfLines={1} style={{ flex: 1, fontSize: 16, fontWeight: "600", color: t.text }}>
                    {who}
                    {scope ? null : <Text style={{ fontWeight: "400", color: t.muted }}> in {m.groupName}</Text>}
                  </Text>
                  <Text style={{ fontSize: 14, color: t.subtle }}>{listTime(m.createdAt)}</Text>
                </View>
                <Text numberOfLines={3} style={{ fontSize: 15, lineHeight: 20, color: t.muted }}>
                  {s.pre}
                  {s.hit ? <Text style={{ color: t.text, fontWeight: "600", backgroundColor: t.accentSoft }}>{s.hit}</Text> : null}
                  {s.post}
                </Text>
              </View>
            </Pressable>
          );
        }}
      />
  );

  // The list has to be the screen's first view for the system bar to follow it.
  if (native) return list;

  return (
    <View style={[{ flex: 1, backgroundColor: t.bg, paddingTop: insets.top + (isTab ? 52 : 6) }, side]}>
      {isTab ? <LargeTitle style={{ paddingHorizontal: 20, paddingTop: 2, paddingBottom: 10 }}>Search</LargeTitle> : null}
      {controls}
      {list}
    </View>
  );
}

/**
 * The Search tab before anything's typed: what it searches.
 */
function SearchHint() {
  const t = useTheme();
  return (
    <View style={{ paddingHorizontal: 16 }}>
      <Text style={{ paddingHorizontal: 4, fontSize: 15, color: t.muted }}>Find a chat or group by name, a message by what it said, a church event, or a Bible verse by what it&apos;s about.</Text>
    </View>
  );
}
