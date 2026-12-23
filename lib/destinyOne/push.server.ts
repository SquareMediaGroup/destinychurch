// Destiny One — push notifications through Expo's push service.
//
// The notification shows the group name as its title and "Sender: first line"
// as its body (decided 2026-09-27, replacing the earlier content-free "New
// message"). That means the sender's name and up to PUSH_PREVIEW_CHARS of text pass
// through Expo, APNs and FCM (US-run processors) and can show on a lock
// screen; the privacy notice and docs/destiny-one-gdpr.md must say so. Members
// can mute any group. The group id rides in `data` so a tap opens that group.
//
// @mentions: someone mentioned gets "Sender mentioned you: …" instead, and
// gets it even if they've muted the group (as in WhatsApp). Blocking still wins.
//
// Locked chats (a member's own Lock chat): their notifications still come, but
// say only "New message" under the group name, with no sender or text.
//
// Best-effort: called from `after()`, so a slow or failing push never delays
// or fails the message send.

import "server-only";
import { pushPreviewText, type PushPreview } from "@destiny/shared";
import { createServiceClient } from "@/utils/supabase/service";

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
const CHUNK = 100;

interface ExpoTicket {
  status: "ok" | "error";
  details?: { error?: string };
}

/** What a locked chat's notification says instead of the message. */
export const LOCKED_BODY = "New message";

export async function pushNewMessage(groupId: string, senderId: string, preview: PushPreview, mentions: readonly string[] = [], messageId: number | null = null): Promise<void> {
  try {
    const supabase = createServiceClient();
    const now = new Date().toISOString();

    const { data: group } = await supabase.from("d1_groups").select("name").eq("id", groupId).maybeSingle();
    const title = (group?.name as string | undefined) ?? "Destiny One";
    const body = pushPreviewText(preview);

    const { data: members } = await supabase
      .from("d1_group_members")
      .select("member_id, muted_until, archived_at, locked_at, d1_members!d1_group_members_member_id_fkey!inner(status)")
      .eq("group_id", groupId)
      .is("left_at", null)
      .neq("member_id", senderId)
      .eq("d1_members.status", "active");

    // Nobody is notified by someone they've blocked.
    const { data: blockers } = await supabase.from("d1_blocks").select("blocker_id").eq("blocked_id", senderId);
    const blockedBy = new Set((blockers ?? []).map((b) => b.blocker_id as string));

    const mentioned = new Set(mentions);
    const live = (members ?? [])
      .map((m) => ({ id: m.member_id as string, muted: (!!m.muted_until && m.muted_until >= now) || !!m.archived_at, locked: !!m.locked_at }))
      .filter((m) => !blockedBy.has(m.id));
    // Someone who locked the chat still hears about it, but not who said what.
    const everyone = live.filter((m) => !m.muted && !m.locked && !mentioned.has(m.id)).map((m) => m.id);
    const named = live.filter((m) => !m.locked && mentioned.has(m.id)).map((m) => m.id);
    const hidden = live.filter((m) => m.locked && (!m.muted || mentioned.has(m.id))).map((m) => m.id);
    if (everyone.length === 0 && named.length === 0 && hidden.length === 0) return;

    const { data: tokens } = await supabase
      .from("d1_push_tokens")
      .select("token, member_id")
      .in("member_id", [...everyone, ...named, ...hidden]);
    const badges = await unreadChats([...new Set((tokens ?? []).map((t) => t.member_id as string))]);
    const tokensFor = (ids: string[]): Recipient[] =>
      (tokens ?? []).filter((t) => ids.includes(t.member_id as string)).map((t) => ({ token: t.token as string, memberId: t.member_id as string, badge: badges.get(t.member_id as string) }));

    const batches: [Recipient[], string][] = [
      [tokensFor(everyone), body],
      [tokensFor(named), pushPreviewText({ ...preview, senderName: `${preview.senderName} mentioned you` })],
      [tokensFor(hidden), LOCKED_BODY],
    ];
    for (const [list, text] of batches) {
      for (let i = 0; i < list.length; i += CHUNK) await send(list.slice(i, i + CHUNK), groupId, messageId, title, text);
    }
  } catch (err) {
    console.error("⚠️ Destiny One push failed:", err);
  }
}

interface Recipient {
  token: string;
  memberId: string;
  /** For the number on the app icon; left out when it couldn't be counted, so the number stays as it is. */
  badge?: number;
}

/** How many chats each member has something unread in (muted and archived ones don't count, as on the Chats tab). */
async function unreadChats(memberIds: string[]): Promise<Map<string, number>> {
  if (memberIds.length === 0) return new Map();
  const { data, error } = await createServiceClient().rpc("d1_unread_chats", { p_members: memberIds });
  if (error) {
    // The message matters more than the number.
    console.warn("⚠️ Destiny One badge counts unavailable:", error.message);
    return new Map();
  }
  return new Map(((data ?? []) as { member_id: string; chats: number }[]).map((r) => [r.member_id, r.chats]));
}

/**
 * One batch to Expo. `threadId` stacks a group's notifications together. `categoryId: "message"` gives the notification its Reply
 * and Mark as read buttons (apps/destiny-one/src/lib/notificationActions.ts);
 * `memberId` says which account on the phone it's for, and `messageId` what
 * Mark as read marks.
 */
async function send(recipients: Recipient[], groupId: string, messageId: number | null, title: string, body: string): Promise<void> {
  const tokens = recipients.map((r) => r.token);
  const messages = recipients.map((r) => ({
    to: r.token,
    title,
    body,
    sound: "default",
    channelId: "messages",
    categoryId: "message",
    threadId: groupId,
    ...(r.badge ? { badge: r.badge } : {}),
    data: { type: "message", groupId, messageId, memberId: r.memberId },
  }));

  const res = await fetch(EXPO_PUSH_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      ...(process.env.EXPO_ACCESS_TOKEN ? { Authorization: `Bearer ${process.env.EXPO_ACCESS_TOKEN}` } : {}),
    },
    body: JSON.stringify(messages),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    console.error(`⚠️ Expo push returned ${res.status}`);
    return;
  }

  // Tickets come back in the same order as the messages. A device that has
  // uninstalled the app is DeviceNotRegistered — drop its token.
  const json = (await res.json().catch(() => null)) as { data?: ExpoTicket[] } | null;
  const dead = (json?.data ?? [])
    .map((ticket, i) => (ticket.details?.error === "DeviceNotRegistered" ? tokens[i] : null))
    .filter((t): t is string => t !== null);
  if (dead.length) {
    await createServiceClient().from("d1_push_tokens").delete().in("token", dead);
    console.log(`🧹 Removed ${dead.length} unregistered push token(s)`);
  }
}

/**
 * A notice to one person that isn't a chat message ("Your scheduled message
 * wasn't sent"). Goes to every phone they have, with no message text in it:
 * only what went wrong. Best-effort, like every push.
 */
export async function pushNotice(memberId: string, title: string, body: string, data: Record<string, unknown> = {}): Promise<void> {
  try {
    const { data: tokens } = await createServiceClient().from("d1_push_tokens").select("token").eq("member_id", memberId);
    const to = (tokens ?? []).map((t) => t.token as string);
    if (to.length === 0) return;
    const res = await fetch(EXPO_PUSH_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        ...(process.env.EXPO_ACCESS_TOKEN ? { Authorization: `Bearer ${process.env.EXPO_ACCESS_TOKEN}` } : {}),
      },
      body: JSON.stringify(to.map((token) => ({ to: token, title, body, sound: "default", channelId: "messages", categoryId: "notice", data: { type: "notice", memberId, ...data } }))),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) console.error(`⚠️ Expo push (notice) returned ${res.status}`);
  } catch (err) {
    console.error("⚠️ Destiny One notice push failed:", err);
  }
}
