// What you can do to a chat from the Chats list: swipe actions, the press-and-
// hold menu, the More sheet and Select mode all call these.
//
// Read and Mute go to the server, apply at once and roll back if it says no.
// Pin, Mark as unread, Favourites, Lock and Delete are kept on this phone
// (state/chatPrefs.ts, state/chatLock.ts).

import type { D1CommunitySummary, D1GroupSummary } from "@destiny/shared";
import { api } from "@/lib/api";
import { forgetChatLocally, keys, updateGroupSummary } from "@/lib/queries";
import { queryClient } from "@/lib/queryClient";
import { chatPrefs } from "@/state/chatPrefs";

/** Unread on the server, or marked unread on this phone. */
export function isUnread(g: D1GroupSummary): boolean {
  return g.unreadCount > 0 || chatPrefs.isMarkedUnread(g.id);
}

export function markChatRead(g: D1GroupSummary) {
  chatPrefs.clearUnread(g.id);
  const last = g.lastMessage;
  if (!last || g.unreadCount === 0) return;
  const was = g.unreadCount;
  updateGroupSummary(g.id, (x) => ({ ...x, unreadCount: 0 }));
  api.markRead(g.id, last.id).catch(() => updateGroupSummary(g.id, (x) => ({ ...x, unreadCount: was })));
}

export function markChatUnread(g: D1GroupSummary) {
  if (g.unreadCount === 0) chatPrefs.markUnread(g.id);
}

export function toggleChatRead(g: D1GroupSummary) {
  if (isUnread(g)) markChatRead(g);
  else markChatUnread(g);
}

export function toggleChatMute(g: D1GroupSummary) {
  const until = g.muted ? null : "2999-12-31T00:00:00Z"; // "Always"; the fixed choices live in Notifications
  updateGroupSummary(g.id, (x) => ({ ...x, muted: until !== null }));
  api
    .mute(g.id, until)
    .then(() => queryClient.invalidateQueries({ queryKey: keys.group(g.id) }))
    .catch(() => updateGroupSummary(g.id, (x) => ({ ...x, muted: g.muted })));
}

/** Announcements already sit at the top of their community, so they can't be pinned. */
export function canPin(g: D1GroupSummary): boolean {
  return g.kind !== "announcements" && g.kind !== "assistant";
}

export function toggleChatPin(g: D1GroupSummary) {
  const communities = queryClient.getQueryData<D1CommunitySummary[]>(keys.communities) ?? [];
  const siblings = communities.find((c) => c.id === g.communityId)?.groups.map((x) => x.id) ?? [];
  chatPrefs.togglePin(g.id, siblings);
}

/** Every chat in the list (archived ones too), plus DestinyAI. */
export function allChats(): D1GroupSummary[] {
  const communities = queryClient.getQueryData<D1CommunitySummary[]>(keys.communities) ?? [];
  const assistant = queryClient.getQueryData<D1GroupSummary>(keys.assistant);
  return [...communities.flatMap((c) => c.groups), ...(assistant ? [assistant] : [])];
}

/** "Read all": every unread chat, including ones only marked unread on this phone. */
export function readAllChats() {
  for (const g of allChats()) if (isUnread(g)) markChatRead(g);
}

export function anyUnread(): boolean {
  return allChats().some(isUnread);
}

export function toggleChatFavourite(g: D1GroupSummary) {
  chatPrefs.toggleFavourite(g.id);
}

/**
 * Announcements belong to the whole community, so they can't be deleted from
 * the list. Nor can DestinyAI: once hidden there'd be no way back to it (it
 * only speaks when spoken to). Archive does that job for it.
 */
export function canDelete(g: D1GroupSummary): boolean {
  return g.kind === "group";
}

/**
 * Delete chat: off the list and its saved messages and files off this phone,
 * until someone sends something new. I stay in the group; it's read, so it
 * stops counting as unread.
 */
export function deleteChat(g: D1GroupSummary) {
  markChatRead(g);
  chatPrefs.markDeleted(g.id, g.lastMessage?.createdAt ?? "");
  forgetChatLocally(g.id);
}
