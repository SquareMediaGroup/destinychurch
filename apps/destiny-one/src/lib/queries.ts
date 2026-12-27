// What the app keeps in its cache, and how database events update it.
//
//   ["me"]                 D1Me
//   ["communities"]        the chat list (every group I'm in, by community)
//   ["assistant"]          my one-to-one chat with DestinyAI (a group in no community)
//   ["community", id]      only when it isn't already in the chat list
//   ["group", id]          group details (members, rules, what I can do)
//   ["messages", groupId]  { messages, nextBefore }, oldest first
//   ["media", groupId]     Group info → Photos and files: the same shape, only messages with a file
//   ["appConfig"]          minimum builds, maintenance switch, latest version (src/lib/appGate.ts, updatePrompt.ts)
//   ["deletionsSeen"]      up to when deletions missed while offline have been applied (syncDeletions)
//   ["events"]             upcoming church events (the one entry that goes stale on a timer: the calendar changes)
//
// applyEvent() is the "database told us something changed" path. Where the
// event carries enough, it patches the cache directly (no request at all);
// otherwise it marks the affected entry stale, and that entry re-fetches in
// the background, only if something on screen is using it.

import { useQuery } from "@tanstack/react-query";
import { DESTINY_AI_ID, contentPreview, type D1EventRsvp, type D1EventSummary, type D1RsvpStatus, type D1CommunitySummary, type D1Episode, type D1GroupDetail, type D1GroupSummary, type D1Library, type D1Me, type D1Message, type D1MessagePage, type D1ReadMark, type D1RealtimeEvent } from "@destiny/shared";
import { activeSlot } from "@/lib/accounts";
import { api } from "@/lib/api";
import { forgetDownloads } from "@/lib/downloads";
import { queryClient } from "@/lib/queryClient";
import { laterMark } from "@/lib/sendStatus";
import { clearAssistantStream, setAssistantStatus, setAssistantText } from "@/state/assistantStream";
import { typing } from "@/state/typing";

export type LocalMessage = D1Message & { status?: "sending" | "failed"; localAttachment?: { name: string; mimeType: string; sizeBytes: number | null; durationMs?: number } };
export interface MessagesData {
  messages: LocalMessage[];
  nextBefore: number | null;
  /** How far everyone has read my messages (orange ticks). */
  readMark?: D1ReadMark | null;
}

export const keys = {
  me: ["me"] as const,
  communities: ["communities"] as const,
  assistant: ["assistant"] as const,
  community: (id: string) => ["community", id] as const,
  group: (id: string) => ["group", id] as const,
  messages: (groupId: string) => ["messages", groupId] as const,
  media: (groupId: string) => ["media", groupId] as const,
  scheduled: (groupId: string) => ["scheduled", groupId] as const,
  prayers: (groupId: string) => ["prayers", groupId] as const,
  appConfig: ["appConfig"] as const,
  deletionsSeen: ["deletionsSeen"] as const,
  events: ["events"] as const,
  composedLayoutPrefs: ["composedLayoutPrefs"] as const,
  church: ["church"] as const,
  serving: ["serving"] as const,
  servicePlan: (id: number) => ["servicePlan", id] as const,
  recentSongs: ["recentSongs"] as const,
  library: ["library"] as const,
  myServing: ["myServing"] as const,
  connectGroups: ["connectGroups"] as const,
  ministries: ["ministries"] as const,
  connectGroup: (id: number) => ["connectGroup", id] as const,
  eventTickets: (slug: string) => ["eventTickets", slug] as const,
  churchInfo: ["churchInfo"] as const,
  checklist: (slug: string, date: string) => ["checklist", slug, date] as const,
  rsvpPeople: (seriesKey: string, startsAt: string) => ["rsvpPeople", seriesKey, startsAt] as const,
};

export const PAGE = 40;
/** Must match PREVIEW_LENGTH in lib/destinyOne/chat.server.ts. */
const PREVIEW_LENGTH = 140;

// ── Message list helpers ────────────────────────────────────────────────────

/** Insert or update one message. Server messages stay in id order; unsent local ones (negative ids) stay last. */
export function upsert(list: LocalMessage[], msg: LocalMessage): LocalMessage[] {
  const i = list.findIndex((m) => m.id === msg.id);
  if (i >= 0) {
    const next = list.slice();
    next[i] = { ...list[i], ...msg };
    return next;
  }
  if (msg.id < 0) return [...list, msg];
  const server = list.filter((m) => m.id > 0);
  const local = list.filter((m) => m.id < 0);
  const at = server.findIndex((m) => m.id > msg.id);
  if (at >= 0) server.splice(at, 0, msg);
  else server.push(msg);
  return [...server, ...local];
}

/**
 * Fold the newest page into what we already have. If the page doesn't reach
 * back to anything cached (lots happened while we were away), the old copy
 * is dropped rather than leaving a silent gap in the conversation.
 */
function mergeLatest(prev: MessagesData | undefined, page: D1MessagePage): MessagesData {
  const readMark = page.readMark ? laterMark(prev?.readMark, page.readMark) : page.readMark;
  const local = (prev?.messages ?? []).filter((m) => m.id < 0);
  const cached = (prev?.messages ?? []).filter((m) => m.id > 0);
  const overlaps = page.nextBefore === null || page.messages.some((m) => cached.some((c) => c.id === m.id));
  if (!prev || !overlaps) return { messages: [...page.messages, ...local], nextBefore: page.nextBefore, readMark };
  let messages = prev.messages;
  for (const m of page.messages) messages = upsert(messages, m);
  return { messages, nextBefore: prev.nextBefore, readMark };
}

export async function fetchLatestMessages(groupId: string): Promise<MessagesData> {
  const page = await api.messages(groupId, { limit: PAGE });
  return mergeLatest(queryClient.getQueryData<MessagesData>(keys.messages(groupId)), page);
}

/** Change a group's cached messages (no-op if that chat has never been opened). */
export function updateMessages(groupId: string, fn: (list: LocalMessage[]) => LocalMessage[]) {
  queryClient.setQueryData<MessagesData>(keys.messages(groupId), (old) => (old ? { ...old, messages: fn(old.messages) } : old));
}

// ── Chat list helpers ───────────────────────────────────────────────────────

/** Change one group's row in the chat list (and the community page copy, if any). */
export function updateGroupSummary(groupId: string, fn: (g: D1GroupSummary) => D1GroupSummary) {
  const patch = (c: D1CommunitySummary): D1CommunitySummary =>
    c.groups.some((g) => g.id === groupId) ? { ...c, groups: c.groups.map((g) => (g.id === groupId ? fn(g) : g)) } : c;
  queryClient.setQueryData<D1CommunitySummary[]>(keys.communities, (old) => old?.map(patch));
  queryClient.setQueryData<D1GroupSummary>(keys.assistant, (old) => (old && old.id === groupId ? fn(old) : old));
  queryClient.setQueriesData<D1CommunitySummary>({ queryKey: ["community"] }, (old) => (old ? patch(old) : old));
}

/** Archive or restore one chat for me: applies at once, rolls back if the server says no. */
export function toggleChatArchive(g: D1GroupSummary) {
  const next = !g.archived;
  // The chat list and Group info each hold a copy.
  const show = (archived: typeof g.archived) => {
    updateGroupSummary(g.id, (x) => ({ ...x, archived }));
    queryClient.setQueryData<D1GroupDetail>(keys.group(g.id), (d) => (d ? { ...d, archived } : d));
  };
  show(next);
  api
    .archive(g.id, next)
    .then(() => queryClient.invalidateQueries({ queryKey: keys.group(g.id) }))
    .catch(() => show(g.archived));
}

/** The files in a chat's cached messages (or just one message's). */
function attachmentIdsIn(groupId: string, messageId?: number): string[] {
  const ids = [keys.messages(groupId), keys.media(groupId)].flatMap((key) =>
    (queryClient.getQueryData<MessagesData>(key)?.messages ?? []).filter((m) => m.attachment && (messageId === undefined || m.id === messageId)).map((m) => m.attachment!.id),
  );
  return [...new Set(ids)];
}

/** Chats found to be gone while they were on screen: dropped as they close. */
const leftWhileOpen = new Set<string>();

/**
 * Drop what's saved of chats I'm no longer in. Being removed normally arrives
 * live (group_left); a phone that was offline finds out when the chat list
 * comes back without the group. Call it with a chat list fresh from the server.
 * (An archived group isn't in the list either: it's fetched again if opened.)
 */
export function dropLeftChats() {
  const list = queryClient.getQueryData<D1CommunitySummary[]>(keys.communities);
  if (!list) return;
  const mine = new Set(list.flatMap((c) => c.groups.map((g) => g.id)));
  const assistant = queryClient.getQueryData<D1GroupSummary>(keys.assistant)?.id;
  const cached = new Set(
    ["group", "messages", "media"].flatMap((key) => queryClient.getQueryCache().findAll({ queryKey: [key] }).map((q) => q.queryKey[1] as string)),
  );
  for (const id of cached) {
    if (mine.has(id)) leftWhileOpen.delete(id);
    else if (id === assistant || queryClient.getQueryData<D1GroupDetail>(keys.group(id))?.kind === "assistant") continue;
    else if (id === openGroupId) leftWhileOpen.add(id);
    else removeGroupLocally(id);
  }
}

/** Drop a group from the chat list at once (leaving it), without waiting for the server. */
export function removeGroupLocally(groupId: string) {
  forgetChatLocally(groupId);
  queryClient.setQueryData<D1CommunitySummary[]>(keys.communities, (old) => old?.map((c) => ({ ...c, groups: c.groups.filter((g) => g.id !== groupId) })));
}

/** Forget a chat's saved messages, media and downloaded files on this phone (Delete chat). It stays in the list. */
export function forgetChatLocally(groupId: string) {
  forgetDownloads(attachmentIdsIn(groupId));
  queryClient.removeQueries({ queryKey: keys.group(groupId) });
  queryClient.removeQueries({ queryKey: keys.messages(groupId) });
  queryClient.removeQueries({ queryKey: keys.media(groupId) });
}

// ── Blocking ────────────────────────────────────────────────────────────────

function isBlocked(memberId: string | undefined): boolean {
  if (!memberId) return false;
  return !!queryClient.getQueryData<D1Me>(keys.me)?.blocked?.some((b) => b.id === memberId);
}

/** Just blocked someone: take their messages out of every cached chat at once. */
export function hideSender(memberId: string) {
  for (const key of ["messages", "media"]) {
    queryClient.setQueriesData<MessagesData>({ queryKey: [key] }, (old) =>
      old ? { ...old, messages: old.messages.filter((m) => m.sender?.id !== memberId) } : old,
    );
  }
  // Their pinned messages too (the banner at the top of a chat).
  queryClient.setQueriesData<D1GroupDetail>({ queryKey: ["group"] }, (g) =>
    g?.pinned?.some((p) => p.sender?.id === memberId) ? { ...g, pinned: g.pinned.filter((p) => p.sender?.id !== memberId) } : g,
  );
  invalidateCommunities(); // previews and unread counts come back without them
}

/** Unblocked someone: start every chat afresh so their messages come back in place. */
export function showSendersAgain() {
  void queryClient.resetQueries({ queryKey: ["messages"] });
  void queryClient.resetQueries({ queryKey: ["media"] });
  void queryClient.invalidateQueries({ queryKey: ["group"] }); // their pins
  invalidateCommunities();
}

/** Refresh the chat list in the background. Never awaited by the UI. */
export function invalidateCommunities() {
  void queryClient.invalidateQueries({ queryKey: keys.communities });
  void queryClient.invalidateQueries({ queryKey: ["community"] });
  void queryClient.invalidateQueries({ queryKey: keys.assistant });
  // A Connect Group's page says whether I'm in its chat.
  void queryClient.invalidateQueries({ queryKey: ["connectGroup"] });
}

function previewOf(body: string | null): string | null {
  if (!body) return null;
  const first = body.split("\n", 1)[0].trim();
  return first.length > PREVIEW_LENGTH ? `${first.slice(0, PREVIEW_LENGTH - 1)}…` : first;
}

// ── The chat that's on screen ───────────────────────────────────────────────

let openGroupId: string | null = null;
/** The chat on screen right now, if any. */
export function currentOpenGroup(): string | null {
  return openGroupId;
}
/** The chat screen calls this on focus / blur, so messages there don't count as unread. */
export function setOpenGroup(groupId: string | null) {
  const closed = openGroupId;
  openGroupId = groupId;
  if (closed && closed !== groupId && leftWhileOpen.delete(closed)) removeGroupLocally(closed);
  if (groupId) updateGroupSummary(groupId, (g) => (g.unreadCount ? { ...g, unreadCount: 0 } : g));
}

// ── Realtime → cache ────────────────────────────────────────────────────────

export function applyEvent(e: D1RealtimeEvent, meId: string) {
  switch (e.event) {
    case "message": {
      const p = e.payload;
      // DestinyAI's finished answer replaces the live bubble it was writing.
      if (p.sender.id === DESTINY_AI_ID) clearAssistantStream(p.groupId);
      if (isBlocked(p.sender.id)) return; // someone I've blocked: never shown, never unread
      const mine = p.sender.id === meId;
      typing.stopped(p.groupId, p.sender.id);
      if (p.attachmentId) {
        // The event has no signed URL; the page fetch brings one.
        void queryClient.invalidateQueries({ queryKey: keys.messages(p.groupId) });
        void queryClient.invalidateQueries({ queryKey: keys.media(p.groupId) });
      } else {
        updateMessages(p.groupId, (list) =>
          upsert(list, { id: p.id, groupId: p.groupId, sender: p.sender, body: p.body, replyTo: p.replyTo, attachment: null, content: p.content ?? null, reactions: [], createdAt: p.createdAt, editedAt: null, mentions: p.mentions ?? [], linkPreview: null, forwarded: !!p.forwarded, deleted: false, mine }),
        );
      }
      updateGroupSummary(p.groupId, (g) => {
        if (g.lastMessage && g.lastMessage.id >= p.id) return g; // already have it (or newer)
        return {
          ...g,
          unreadCount: mine || openGroupId === p.groupId ? g.unreadCount : g.unreadCount + 1,
          lastMessage: { id: p.id, senderName: p.sender.displayName, preview: previewOf(p.body) ?? previewOf(contentPreview(p.content)), hasAttachment: !!p.attachmentId, deleted: false, createdAt: p.createdAt },
        };
      });
      return;
    }
    case "message_deleted": {
      const { id, groupId } = e.payload;
      forgetDownloads(attachmentIdsIn(groupId, id));
      updateMessages(groupId, (list) => list.map((m) => (m.id === id ? { ...m, deleted: true, body: null, attachment: null, content: null, reactions: [] } : m)));
      queryClient.setQueryData<D1GroupDetail>(keys.group(groupId), (g) => (g?.pinned?.some((p) => p.id === id) ? { ...g, pinned: g.pinned.filter((p) => p.id !== id) } : g));
      queryClient.setQueryData<MessagesData>(keys.media(groupId), (old) => (old ? { ...old, messages: old.messages.filter((m) => m.id !== id) } : old));
      updateGroupSummary(groupId, (g) => (g.lastMessage?.id === id ? { ...g, lastMessage: { ...g.lastMessage, deleted: true, preview: null } } : g));
      return;
    }
    case "message_edited": {
      const { id, groupId, body, editedAt, mentions } = e.payload;
      updateMessages(groupId, (list) => list.map((m) => (m.id === id ? { ...m, body, editedAt, mentions: mentions ?? m.mentions } : m)));
      queryClient.setQueryData<D1GroupDetail>(keys.group(groupId), (g) =>
        g?.pinned?.some((p) => p.id === id) ? { ...g, pinned: g.pinned.map((p) => (p.id === id ? { ...p, body, editedAt, mentions: mentions ?? p.mentions } : p)) } : g,
      );
      updateGroupSummary(groupId, (g) => (g.lastMessage?.id === id ? { ...g, lastMessage: { ...g.lastMessage, preview: previewOf(body) } } : g));
      return;
    }
    case "poll_vote": {
      const { messageId, groupId, votes, totalVoters } = e.payload;
      updateMessages(groupId, (list) =>
        list.map((m) => {
          if (m.id !== messageId || m.content?.kind !== "poll") return m;
          return { ...m, content: { kind: "poll", poll: { ...m.content.poll, votes, totalVoters } } };
        }),
      );
      return;
    }
    case "verse_card": {
      const { id, groupId, verse } = e.payload;
      updateMessages(groupId, (list) => list.map((m) => (m.id === id ? { ...m, verse } : m)));
      return;
    }
    case "prayer_tap": {
      const { messageId, groupId, count } = e.payload;
      updateMessages(groupId, (list) =>
        list.map((m) => (m.id === messageId && m.content?.kind === "prayer" ? { ...m, content: { kind: "prayer", prayer: { ...m.content.prayer, prayedCount: count } } } : m)),
      );
      return;
    }
    case "prayer_answered": {
      const { messageId, groupId, answeredAt, update } = e.payload;
      updateMessages(groupId, (list) =>
        list.map((m) => (m.id === messageId && m.content?.kind === "prayer" ? { ...m, content: { kind: "prayer", prayer: { ...m.content.prayer, answeredAt, answerUpdate: update } } } : m)),
      );
      void queryClient.invalidateQueries({ queryKey: keys.prayers(groupId) });
      return;
    }
    case "poll_closed": {
      const { messageId, groupId, closedAt } = e.payload;
      updateMessages(groupId, (list) =>
        list.map((m) => {
          if (m.id !== messageId || m.content?.kind !== "poll") return m;
          return { ...m, content: { kind: "poll", poll: { ...m.content.poll, closedAt } } };
        }),
      );
      return;
    }
    case "reaction": {
      const { messageId, groupId, memberId, emoji, added } = e.payload;
      const own = memberId === meId;
      updateMessages(groupId, (list) =>
        list.map((m) => {
          if (m.id !== messageId) return m;
          const existing = m.reactions.find((r) => r.emoji === emoji);
          // My own, echoed back: already applied if it was done on this phone, not if it was done on another.
          if (own && (existing?.mine ?? false) === added) return m;
          let reactions = m.reactions;
          if (existing) reactions = m.reactions.map((r) => (r.emoji === emoji ? { ...r, count: r.count + (added ? 1 : -1), mine: own ? added : r.mine } : r));
          else if (added) reactions = [...m.reactions, { emoji, count: 1, mine: own }];
          return { ...m, reactions: reactions.filter((r) => r.count > 0) };
        }),
      );
      return;
    }
    case "group_state": {
      const { groupId, state, reason } = e.payload;
      if (state === "archived") invalidateCommunities(); // archived groups leave the chat list
      else updateGroupSummary(groupId, (g) => ({ ...g, state, frozenReason: state === "frozen" ? reason : null }));
      void queryClient.invalidateQueries({ queryKey: keys.group(groupId) });
      return;
    }
    case "link_preview": {
      const { id, groupId, preview } = e.payload;
      updateMessages(groupId, (list) => list.map((m) => (m.id === id ? { ...m, linkPreview: preview } : m)));
      return;
    }
    case "read_mark": {
      const { groupId, from, to } = e.payload;
      queryClient.setQueryData<MessagesData>(keys.messages(groupId), (old) => (old ? { ...old, readMark: laterMark(old.readMark, { from, to }) } : old));
      return;
    }
    case "assistant_status":
      setAssistantStatus(e.payload.groupId, e.payload.label);
      return;
    case "assistant_delta":
      setAssistantText(e.payload.groupId, e.payload.text);
      return;
    case "typing": {
      const { groupId, memberId, name } = e.payload;
      if (memberId !== meId && !isBlocked(memberId)) typing.seen(groupId, memberId, name);
      return;
    }
    case "pins_changed":
    case "members_changed":
      void queryClient.invalidateQueries({ queryKey: keys.group(e.payload.groupId) });
      return;
    case "group_updated":
      // Renamed, re-described or a new icon (signed icon links only come with a fetch).
      void queryClient.invalidateQueries({ queryKey: keys.group(e.payload.groupId) });
      invalidateCommunities();
      return;
    case "group_left":
      removeGroupLocally(e.payload.groupId);
      invalidateCommunities();
      return;
    case "group_joined":
    case "community_left":
      invalidateCommunities();
      return;
    case "blocks_changed": {
      // Usually our own block from this phone (already applied); this keeps
      // other phones signed in to the same account in step.
      const { memberId, blocked } = e.payload;
      void queryClient.invalidateQueries({ queryKey: keys.me });
      if (blocked) hideSender(memberId);
      else showSendersAgain();
      return;
    }
  }
}

/**
 * Apply deletions this phone missed. Realtime doesn't replay, and catching up
 * only re-reads the newest page of a chat, so without this a message deleted
 * while the phone was offline could stay readable on it. Covers every cached
 * chat, open or not. Quiet: if it fails, the next catch-up asks from the same point.
 */
export async function syncDeletions(meId: string): Promise<void> {
  const slot = activeSlot();
  try {
    for (;;) {
      const since = queryClient.getQueryData<string>(keys.deletionsSeen);
      const page = await api.deletions(since);
      // Switched account meanwhile: this answer isn't about the chats now in memory.
      if (activeSlot() !== slot || queryClient.getQueryData<D1Me>(keys.me)?.id !== meId) return;
      for (const d of page.deleted) applyEvent({ event: "message_deleted", payload: d }, meId);
      queryClient.setQueryData(keys.deletionsSeen, page.until);
      if (!page.more) return;
    }
  } catch {
    // Offline, or a server without this route yet.
  }
}

// ── Hooks ───────────────────────────────────────────────────────────────────

export function useGroup(id: string | undefined) {
  return useQuery({ queryKey: keys.group(id ?? ""), queryFn: () => api.group(id!), enabled: !!id });
}

export function useMessages(groupId: string) {
  return useQuery({ queryKey: keys.messages(groupId), queryFn: () => fetchLatestMessages(groupId), enabled: !!groupId });
}

/** Whether DestinyAI composes layouts for me, and my choice (Profile > DestinyAI layouts). */
export function useComposedLayoutPrefs() {
  return useQuery({ queryKey: keys.composedLayoutPrefs, queryFn: () => api.composedLayoutPrefs(), staleTime: 60_000 });
}

/** Group info → Photos and files (newest page; older pages are added by the screen). `fetch: false` only reads the cache. */
export function useGroupMedia(groupId: string, opts: { fetch?: boolean } = {}) {
  return useQuery({ queryKey: keys.media(groupId), queryFn: () => api.groupMedia(groupId, { limit: 60 }), enabled: !!groupId && opts.fetch !== false });
}

/** Upcoming church events, refreshed after half an hour (the calendar isn't on Realtime). */
export function useEvents() {
  // Carries RSVP counts too, so it goes stale sooner than the calendar itself would.
  return useQuery({ queryKey: keys.events, queryFn: () => api.events(), staleTime: 5 * 60_000 });
}

/** The Church tab: live, next service, sermons, giving (events come from useEvents). */
export function useChurch() {
  return useQuery({ queryKey: keys.church, queryFn: () => api.church(), staleTime: 5 * 60_000 });
}

/** Serving-team checklists: my rota slots this week (null when ChurchSuite is down) and the team list. */
export function useServing() {
  return useQuery({ queryKey: keys.serving, queryFn: () => api.serving(), staleTime: 5 * 60_000 });
}

/** One checklist, with who's on the rota with me that day. */
export function useChecklist(slug: string, date: string) {
  return useQuery({ queryKey: keys.checklist(slug, date), queryFn: () => api.checklist(slug, date), enabled: !!slug, staleTime: 10 * 60_000 });
}

/** A service's running order, for people on the rota that day. Refreshes while it's open: plans change up to the last minute. */
export function useServicePlan(id: number) {
  return useQuery({ queryKey: keys.servicePlan(id), queryFn: () => api.servicePlan(id), enabled: id > 0, staleTime: 60_000, refetchInterval: 2 * 60_000 });
}

/** The songs from the last service. */
export function useRecentSongs() {
  return useQuery({ queryKey: keys.recentSongs, queryFn: () => api.recentSongs(), staleTime: 30 * 60_000 });
}

/** Sermon videos and podcast episodes. */
const libraryQuery = { queryKey: keys.library, queryFn: () => api.library(), staleTime: 30 * 60_000 };
export function useLibrary() {
  return useQuery(libraryQuery);
}

/** One podcast episode, outside a screen. Null when it's gone or can't be loaded. */
export async function getEpisode(id: string): Promise<D1Episode | null> {
  const library = await queryClient.fetchQuery(libraryQuery).catch(() => queryClient.getQueryData<D1Library>(keys.library));
  return library?.episodes.find((e) => e.id === id) ?? null;
}

/** My rota for the next six months, and my dates away. */
export function useMyServing() {
  return useQuery({ queryKey: keys.myServing, queryFn: () => api.myServing(), staleTime: 5 * 60_000 });
}

export function useConnectGroups() {
  return useQuery({ queryKey: keys.connectGroups, queryFn: () => api.connectGroups(), staleTime: 10 * 60_000 });
}

/** The ministries a chat can be linked to. */
export function useMinistries() {
  return useQuery({ queryKey: keys.ministries, queryFn: () => api.ministries(), staleTime: 10 * 60_000 });
}

export function useConnectGroup(id: number) {
  return useQuery({ queryKey: keys.connectGroup(id), queryFn: () => api.connectGroup(id), enabled: id > 0, staleTime: 5 * 60_000 });
}

/** Tickets on sale for an event, and whether I'm signed up. Asked again after a visit to ChurchSuite's page. */
export function useEventTickets(slug: string, enabled = true) {
  return useQuery({ queryKey: keys.eventTickets(slug), queryFn: () => api.eventTickets(slug), enabled: enabled && !!slug, staleTime: 5 * 60_000 });
}

export function useChurchInfo() {
  return useQuery({ queryKey: keys.churchInfo, queryFn: () => api.churchInfo(), staleTime: 60 * 60_000 });
}

/** Who's going to an event: adult leaders only (the server refuses anyone else). */
export function useRsvpPeople(seriesKey: string, startsAt: string, enabled: boolean) {
  return useQuery({ queryKey: keys.rsvpPeople(seriesKey, startsAt), queryFn: () => api.rsvpPeople(seriesKey, startsAt), enabled });
}

/**
 * Answer an event, showing it straight away. The counts are put back if the
 * server refuses, and replaced by the server's own when it answers.
 */
export async function answerEvent(event: D1EventSummary, status: D1RsvpStatus | null): Promise<void> {
  const before = queryClient.getQueryData<D1EventSummary[]>(keys.events);
  const patch = (rsvp: D1EventRsvp) =>
    queryClient.setQueryData<D1EventSummary[]>(keys.events, (list) => list?.map((e) => (e.seriesKey === event.seriesKey ? { ...e, rsvp } : e)));
  const old = event.rsvp ?? { going: 0, maybe: 0, mine: null };
  const guess = { ...old, mine: status };
  if (old.mine) guess[old.mine] = Math.max(0, guess[old.mine] - 1);
  if (status) guess[status] += 1;
  patch(guess);
  try {
    patch(await api.rsvp({ seriesKey: event.seriesKey, slug: event.slug, startsAt: event.startsAt, status }));
    void queryClient.invalidateQueries({ queryKey: ["rsvpPeople", event.seriesKey] });
  } catch (err) {
    queryClient.setQueryData(keys.events, before);
    throw err;
  }
}

/** A community page: straight from the chat list when it's there (it's the same data), otherwise fetched. */
export function useCommunity(id: string) {
  const fromList = useQuery({
    queryKey: keys.communities,
    queryFn: () => api.communities(),
    enabled: false,
    select: (list) => list.find((c) => c.id === id) ?? null,
  }).data;
  const fetched = useQuery({ queryKey: keys.community(id), queryFn: () => api.community(id), enabled: !!id && !fromList });
  return { data: fromList ?? fetched.data ?? null, error: fromList ? null : fetched.error, refetch: fetched.refetch };
}

/** Start loading a chat the moment a finger touches its row. Free if it's already cached. */
export function prefetchGroup(groupId: string) {
  void queryClient.prefetchQuery({ queryKey: keys.group(groupId), queryFn: () => api.group(groupId) });
  void queryClient.prefetchQuery({ queryKey: keys.messages(groupId), queryFn: () => fetchLatestMessages(groupId) });
}

/** Seed the group cache after an edit so the next screen shows the new copy without a fetch. */
export function setGroup(group: D1GroupDetail) {
  queryClient.setQueryData(keys.group(group.id), group);
}
