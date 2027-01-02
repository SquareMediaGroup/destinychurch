// Shared pieces for listing groups: ordering, the preview line, and the
// 1B card chat row.

import { Pressable, Text, View, type PressableProps } from "react-native";
import type { D1CommunitySummary, D1GroupSummary } from "@destiny/shared";
import { Icon } from "@/components/Icon";
import { Avatar, BetaTag, CountBadge } from "@/components/ui";
import { listTime } from "@/lib/format";
import { useChatPrefs } from "@/state/chatPrefs";
import { useChatDraft } from "@/state/drafts";
import { ORANGE, useTheme } from "@/theme/tokens";

/**
 * Announcements first, then chats I've pinned (latest pin highest, as in
 * WhatsApp), then the rest by latest activity.
 */
export function orderedGroups(c: D1CommunitySummary, pinned: string[] = []): D1GroupSummary[] {
  const at = (g: D1GroupSummary) => g.lastMessage?.createdAt ?? "";
  const pin = (g: D1GroupSummary) => pinned.indexOf(g.id);
  return [...c.groups].sort((a, b) => {
    if (a.id === c.announcementsGroupId) return -1;
    if (b.id === c.announcementsGroupId) return 1;
    if (pin(a) !== pin(b)) return pin(b) - pin(a);
    return at(b).localeCompare(at(a));
  });
}

export function previewParts(g: D1GroupSummary): { who: string; line: string; italic: boolean } {
  const m = g.lastMessage;
  if (!m) return { who: "", line: "No messages yet", italic: false };
  const who = m.senderName ? `${m.senderName}: ` : "";
  if (m.deleted) return { who, line: "Message deleted", italic: true };
  if (m.preview) return { who, line: m.preview, italic: false };
  if (m.hasAttachment) return { who, line: "Attachment", italic: false };
  return { who, line: "", italic: false };
}

/** What VoiceOver reads for a chat's row. */
export function useRowLabel(group: D1GroupSummary): string {
  const prefs = useChatPrefs();
  const pinned = prefs.pinned.includes(group.id);
  const locked = group.locked;
  const markedUnread = group.unreadCount === 0 && prefs.markedUnread.includes(group.id);
  const frozen = group.state === "frozen";
  const { who, line } = previewParts(group);
  const fullDraft = useChatDraft(group.id).trim().split("\n", 1)[0];
  const draft = locked ? "" : fullDraft;
  return [
    group.name,
    group.kind === "announcements" ? "announcements" : null,
    frozen ? "paused" : null,
    pinned ? "pinned" : null,
    group.muted ? "muted" : null,
    group.unreadCount > 0 ? `${group.unreadCount} unread` : markedUnread ? "marked unread" : null,
    locked ? "locked" : draft ? `Draft: ${draft}` : `${who}${line}`,
  ]
    .filter(Boolean)
    .join(", ");
}

/** 1B "Cards" row: rounded-square avatar, count badge, one-line preview. */
// onPress is optional: inside a <Link asChild> the link supplies it.
// `selected` (true or false) shows the Select-mode circle; leave it out otherwise.
export function CardGroupRow({
  group,
  onPress,
  onPressIn,
  selected,
  current = false,
  ...linkProps
}: { group: D1GroupSummary; /** Open beside the list (iPhone Duo unfolded). */ current?: boolean; onPress?: () => void; onPressIn?: () => void; selected?: boolean } & Omit<PressableProps, "children" | "style">) {
  const t = useTheme();
  const prefs = useChatPrefs();
  const pinned = prefs.pinned.includes(group.id);
  // Locked: no preview line or draft, just "Locked chat".
  const locked = group.locked;
  const markedUnread = group.unreadCount === 0 && prefs.markedUnread.includes(group.id);
  const unread = group.unreadCount > 0 || markedUnread;
  const frozen = group.state === "frozen";
  const { who, line, italic } = previewParts(group);
  // Something half-written here takes the preview line's place, as in WhatsApp.
  const fullDraft = useChatDraft(group.id).trim().split("\n", 1)[0];
  const draft = locked ? "" : fullDraft;
  const label = useRowLabel(group);

  return (
    <Pressable
      {...linkProps}
      onPress={onPress}
      onPressIn={onPressIn}
      accessibilityRole={selected === undefined ? "button" : "checkbox"}
      accessibilityState={selected === undefined ? { selected: current } : { checked: selected }}
      accessibilityLabel={label}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingLeft: 14, backgroundColor: pressed ? t.fill : current ? t.accentSoft : "transparent" })}
    >
      {selected === undefined ? null : (
        <View style={{ width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center", borderWidth: selected ? 0 : 1.5, borderColor: t.subtle, backgroundColor: selected ? ORANGE : "transparent" }}>
          {selected ? <Icon name="check" size={15} color={t.onAccent} strokeWidth={2.6} /> : null}
        </View>
      )}
      <Avatar name={group.name} size={44} radius={14} announcements={group.kind === "announcements"} assistant={group.kind === "assistant"} uri={group.iconUrl} />
      <View style={{ flex: 1, minWidth: 0, gap: 1, paddingVertical: 12, paddingRight: 14 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Text numberOfLines={1} style={{ flexShrink: 1, fontSize: 16, fontWeight: "600", color: t.text }}>
            {group.name}
          </Text>
          {group.kind === "assistant" ? <BetaTag /> : null}
          <View style={{ flex: 1 }} />
          {group.lastMessage ? <Text style={{ fontSize: 13, color: unread ? t.tint : t.subtle }}>{listTime(group.lastMessage.createdAt)}</Text> : null}
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Text numberOfLines={1} style={{ flex: 1, fontSize: 14, lineHeight: 19, color: t.muted }}>
            {frozen ? <Text style={{ color: t.text, fontWeight: "600" }}>Paused · </Text> : null}
            {locked ? (
              "Locked chat"
            ) : draft ? (
              <>
                <Text style={{ color: t.tint, fontWeight: "600" }}>Draft: </Text>
                {draft}
              </>
            ) : (
              <>
                {who}
                <Text style={{ fontStyle: italic ? "italic" : "normal" }}>{line}</Text>
              </>
            )}
          </Text>
          {group.muted ? <Icon name="bellOff" size={15} color={t.subtle} /> : null}
          {locked ? <Icon name="lock" size={15} color={t.subtle} /> : null}
          {pinned ? <Icon name="pin" size={15} color={t.subtle} /> : null}
          {group.unreadCount > 0 ? <CountBadge count={group.unreadCount} small /> : markedUnread ? <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: t.tint }} /> : null}
        </View>
      </View>
    </Pressable>
  );
}
