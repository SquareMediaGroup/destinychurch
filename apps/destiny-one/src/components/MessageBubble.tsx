// Conversation variant 1F "Avatars": bubbles, with the sender's avatar beside
// the LAST message of each run and their name above the FIRST. Mine are in
// the person's own send colour (src/theme/appearance.ts) on the right, with
// the time and ticks underneath (SentLine).
//
// Bubbles in a run are joined: the corner facing the sender flattens between
// neighbours, and the last one in the run gets a small tail, as in Apple's
// Messages. Swipe a message right to reply; press and hold for the menu.

import { router } from "expo-router";
import { createContext, use, useEffect, useRef, useState, type ReactNode } from "react";
import { Animated, Image, Linking, Pressable, StyleSheet, Text, View, type AccessibilityActionEvent, type ViewInstance } from "react-native";
import * as WebBrowser from "expo-web-browser";
import Svg, { Path } from "react-native-svg";
import { DESTINY_AI_ID, mentionSegments, type D1EventContent, type D1LinkPreview, type D1LeaderRole, type D1Message, type D1PollContent, type D1PrayerContent, type D1SermonContent, type Mentionable } from "@destiny/shared";
import { ChurchCards } from "@/components/ChurchCards";
import { ComposedLayout } from "@/components/ComposedLayout";
import { Emoji } from "@/components/Emoji";
import { Icon } from "@/components/Icon";
import { MessageMenu, type MessageMenuActions } from "@/components/MessageMenu";
import { Appear, Pop, PressableScale, reduceMotion, springs } from "@/components/Motion";
import { SermonPlayer, sermonWatchUrl, useSermonCardWidth } from "@/components/SermonPlayer";
import { VerseCard } from "@/components/VerseCard";
import { createNote } from "@/state/notes";
import { SwipeToReply } from "@/components/Swipe";
import { VoiceNote } from "@/components/VoiceNote";
import { Avatar, MemberTag, withAlpha } from "@/components/ui";
import { clock, dayLabel, eventWhen, expiresIn, fileMeta, formatBytes, formatUkTime, messageSummary, plural, sameDay, videoLength } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { hasLink, linkParts } from "@/lib/links";
import { noteLoaded, useAutoDownload } from "@/state/dataSettings";
import type { Rect } from "@/lib/menuLayout";
import { clockDelay } from "@/lib/sendStatus";
import { refreshAttachmentUrls, type LocalMessage } from "@/lib/useConversation";
import { PHOTO_CHIP_ALPHA } from "@/theme/appearance";
import { ORANGE, useTheme, type Theme } from "@/theme/tokens";

const RADIUS = 20;
const JOINED = 6;
const TAIL_W = 12;
const TAIL_H = 19;

/**
 * Text that sits straight on a photo wallpaper (times, names, dividers) goes on
 * a near-opaque chip in the page colour, so it stays readable over any photo.
 * The tests check that chip against pure black and pure white behind it.
 */
export function photoChip(t: Theme) {
  return t.photo ? ({ overflow: "hidden", borderRadius: 10, paddingVertical: 1, paddingHorizontal: 6, backgroundColor: withAlpha(t.bg, PHOTO_CHIP_ALPHA) } as const) : null;
}

export type Row =
  | { kind: "day"; key: string; label: string }
  | { kind: "new"; key: string }
  | { kind: "msg"; key: string; m: LocalMessage; showName: boolean; showAvatar: boolean; gapTop: number; joinAbove: boolean; joinBelow: boolean }
  /** DestinyAI's answer being written (live, see state/assistantStream.ts). Always the newest row. */
  | { kind: "stream"; key: "stream"; label: string | null; text: string };

/** Messages (oldest first) → display rows (oldest first), with day and unread dividers. */
export function buildRows(messages: LocalMessage[], firstUnreadId: number | null): Row[] {
  const rows: Row[] = [];
  messages.forEach((m, i) => {
    const prev = messages[i - 1];
    const next = messages[i + 1];
    if (!prev || !sameDay(prev.createdAt, m.createdAt)) rows.push({ kind: "day", key: `d${new Date(m.createdAt).toDateString()}`, label: dayLabel(m.createdAt) });
    if (m.id === firstUnreadId) rows.push({ kind: "new", key: "new" });
    // A run is consecutive messages from one person on one day, broken by the unread divider.
    const sameSender = (o?: LocalMessage) => !!o && !o.mine && !m.mine && o.sender?.id === m.sender?.id && sameDay(o.createdAt, m.createdAt);
    const samePrev = sameSender(prev) && m.id !== firstUnreadId;
    const sameNext = sameSender(next) && next.id !== firstUnreadId;
    const mineRun = !!prev && prev.mine && m.mine && sameDay(prev.createdAt, m.createdAt);
    const mineNext = !!next && next.mine && m.mine && sameDay(next.createdAt, m.createdAt);
    rows.push({
      kind: "msg",
      key: `m${m.id}`,
      m,
      showName: !m.mine && !samePrev,
      showAvatar: !m.mine && !sameNext,
      gapTop: samePrev || mineRun ? 3 : 12,
      joinAbove: samePrev || mineRun,
      joinBelow: sameNext || mineNext,
    });
  });
  return rows;
}

export function Divider({ row }: { row: Exclude<Row, { kind: "msg" }> }) {
  const t = useTheme();
  if (row.kind === "day") {
    // A small chip, so the label stays readable over a wallpaper.
    return (
      <View style={{ alignItems: "center", paddingTop: 14, paddingBottom: 4 }}>
        <Text style={{ overflow: "hidden", borderRadius: 11, paddingVertical: 3, paddingHorizontal: 10, fontSize: 12, fontWeight: "600", color: t.muted, backgroundColor: t.photo ? withAlpha(t.bg, PHOTO_CHIP_ALPHA) : t.wall ? t.glass : "transparent" }}>{row.label}</Text>
      </View>
    );
  }
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingTop: 16, paddingHorizontal: 16 }}>
      <View style={{ flex: 1, height: 0.5, backgroundColor: ORANGE, opacity: 0.6 }} />
      <Text style={[{ fontSize: 12, fontWeight: "600", color: t.tint }, photoChip(t)]}>New messages</Text>
      <View style={{ flex: 1, height: 0.5, backgroundColor: ORANGE, opacity: 0.6 }} />
    </View>
  );
}

interface BubbleProps {
  row: Extract<Row, { kind: "msg" }>;
  replyTo: D1Message | null;
  /** The sender's account role, if any. */
  senderTag: D1LeaderRole | null;
  senderIsGroupAdmin: boolean;
  /** False where posting isn't allowed (announcements, paused groups). */
  canReply: boolean;
  /** The private DestinyAI chat: no sender header, and more room around each message. */
  roomy?: boolean;
  /** Just sent or just received while the chat is open: it springs in instead of simply being there. */
  arriving?: boolean;
  /** What the press-and-hold menu does. Not shown for unsent or deleted messages. */
  menu: MessageMenuActions;
  onReply: () => void;
  onOpenAttachment: (url: string) => void;
  onToggleReaction: (emoji: string) => void;
  onVotePoll: (optionIds: string[]) => void;
  /** Prayer requests: tap "I prayed" (or take it back), see who prayed, or (my own) mark it answered. */
  onPray?: (on: boolean) => void;
  onShowPrayed?: () => void;
  onAnswerPrayer?: () => void;
  onRetry: () => void;
  /** Mine, and everyone has read it: orange ticks. */
  read?: boolean;
  /** The group's members, to draw "@Name" mentions; mentions of me are highlighted. */
  people?: Mentionable[];
  meId?: string;
}

/** True once a message has been sending long enough to say so. Counted from when it was written, so scrolling away and back (or a retry) doesn't start again. */
function useSlowToSend(m: LocalMessage): boolean {
  const sending = m.status === "sending";
  const [slowId, setSlowId] = useState<number | null>(null);
  useEffect(() => {
    if (!sending) return;
    const id = setTimeout(() => setSlowId(m.id), clockDelay(m.createdAt));
    return () => clearTimeout(id);
  }, [sending, m.id, m.createdAt]);
  return sending && slowId === m.id;
}

/**
 * Under my messages: the time, then a clock (slow to send), one grey tick
 * (our server has it) or two orange ticks (read by everyone). Only under the
 * last bubble of a run, like Messages, unless one is slow or didn't send.
 */
function SentLine({ m, last, read, onRetry }: { m: LocalMessage; last: boolean; read: boolean; onRetry: () => void }) {
  const t = useTheme();
  const slow = useSlowToSend(m);
  const line = { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 6 } as const;
  if (m.status === "failed") {
    return (
      <Pressable accessibilityRole="button" accessibilityLabel="Not sent. Tap to retry." hitSlop={8} onPress={onRetry} style={[line, photoChip(t)]}>
        <Icon name="alertCircle" size={13} color={t.tint} strokeWidth={2.4} />
        <Text style={{ fontSize: 11, color: t.tint }}>Not sent. Tap to retry.</Text>
      </Pressable>
    );
  }
  if (!last && !slow) return null;
  const time = clock(m.createdAt);
  const label = m.deleted ? time : m.status === "sending" ? `Sending, ${time}` : `${read ? "Read" : "Sent"}, ${time}`;
  return (
    <View accessible accessibilityLabel={label} style={[line, photoChip(t)]}>
      <Text style={{ fontSize: 11, color: t.muted }}>{time}</Text>
      {/* The space is kept while sending, so the time doesn't jump when the ticks arrive. */}
      {m.deleted ? null : (
        <View style={{ width: 16, height: 16, alignItems: "center", justifyContent: "center" }}>
          {m.status !== "sending" ? (
            <Icon name={read ? "checks" : "check"} size={read ? 16 : 13} color={read ? t.tint : t.muted} strokeWidth={2.4} />
          ) : slow ? (
            <Icon name="clock" size={12} color={t.muted} strokeWidth={2.4} />
          ) : null}
        </View>
      )}
    </View>
  );
}

/** The little curl at the bottom of the last bubble in a run. Same fill as the bubble, drawn outside its corner. */
export function Tail({ color, mine }: { color: string; mine: boolean }) {
  // Edge of the bubble curving out to a point, then back under: the same curl as Messages.
  const d = mine
    ? `M0 0 C0 10 3.5 15 12 17.5 C7.5 19 2.5 18.5 0 16.5 Z`
    : `M12 0 C12 10 8.5 15 0 17.5 C4.5 19 9.5 18.5 12 16.5 Z`;
  return (
    <Svg width={TAIL_W} height={TAIL_H} pointerEvents="none" style={{ position: "absolute", bottom: 0, [mine ? "right" : "left"]: -TAIL_W + 1 }}>
      <Path d={d} fill={color} />
    </Svg>
  );
}

/**
 * Text and panel colours for whichever side the bubble is on. Panels and poll
 * bars inside a sent bubble shade the fill in the direction that raises the
 * text's contrast (darker under white text, lighter under dark text), never
 * the other way.
 */
function tones(t: Theme, mine: boolean) {
  const shade = (a: number) => (t.onSend === "#FFFFFF" ? `rgba(0,0,0,${a})` : `rgba(255,255,255,${a + 0.1})`);
  return mine
    ? { text: t.onSend, soft: t.onSend, panel: t.onSendCard, track: shade(0.12), bar: shade(0.22), barMine: shade(0.42), name: t.onSend }
    : { text: t.text, soft: t.muted, panel: t.bg, track: t.fill, bar: t.accentSoft, barMine: ORANGE, name: t.tint };
}

export function MessageBubble({ row, replyTo, senderTag, senderIsGroupAdmin, canReply, roomy, arriving, menu, onReply, onOpenAttachment, onToggleReaction, onVotePoll, onPray, onShowPrayed, onAnswerPrayer, onRetry, read, people, meId }: BubbleProps) {
  const t = useTheme();
  const { m } = row;
  // In its own chat DestinyAI's answers are plain text on the page, the width of the screen. Over a photo they keep the bubble, to stay readable.
  const plain = !!roomy && !m.mine && !t.photo;
  const base = tones(t, m.mine);
  const k = plain ? { ...base, panel: t.bubbleIn } : base;
  // Press and hold: where the bubble is on screen while its menu is open.
  const anchor = useRef<ViewInstance>(null);
  const [menuAt, setMenuAt] = useState<Rect | null>(null);
  const hasMenu = !m.deleted && m.id > 0;
  function openMenu() {
    anchor.current?.measureInWindow((x, y, w, h) => {
      haptic.press();
      setMenuAt({ x, y, w, h });
    });
  }
  const name = m.mine ? "You" : m.sender?.displayName ?? "Former member";
  const replyName = replyTo ? (replyTo.mine ? "You" : replyTo.sender?.displayName ?? "Former member") : "";
  const replyText = replyTo ? messageSummary(replyTo) : "";

  // Joined runs flatten the corner facing the sender; the last bubble gets a tail instead.
  const tail = !plain && !m.deleted && !row.joinBelow && (m.mine || row.showAvatar);
  const side = m.mine ? "Right" : "Left";
  const corners = {
    borderRadius: RADIUS,
    [`borderTop${side}Radius`]: row.joinAbove ? JOINED : RADIUS,
    [`borderBottom${side}Radius`]: tail ? 0 : row.joinBelow ? JOINED : RADIUS,
  };

  // For VoiceOver and Voice Control. A plain message is one element. One with
  // something to press in it (a poll, a photo, a link) can't be, or iOS hides
  // what's inside: then a layer behind the bubble says who and what, and opens
  // the menu, and each control is reached by itself.
  const spoken = [`${name}.`, replyTo ? `Replying to ${replyName}: ${replyText}.` : null, m.forwarded ? "Forwarded." : null, m.body || messageSummary(m), m.editedAt ? "Edited." : null, m.mine ? null : clock(m.createdAt)].filter(Boolean).join(" ");
  const linked = hasLink(m.body ?? "");
  const controls = linked || Boolean(m.attachment || m.localAttachment || m.content || m.linkPreview || m.layout || m.verse);
  const say = {
    accessible: true,
    accessibilityLabel: spoken,
    accessibilityHint: hasMenu ? "Opens reply, react, copy and report" : m.status === "failed" ? "Tries again" : undefined,
    accessibilityActions: hasMenu ? [{ name: "longpress", label: "Reply, react, copy and report" }] : undefined,
    onAccessibilityAction: (e: AccessibilityActionEvent) => {
      if (e.nativeEvent.actionName === "longpress") openMenu();
    },
    onAccessibilityTap: hasMenu ? openMenu : m.status === "failed" ? onRetry : undefined,
  };

  const body = m.deleted ? (
    <View style={{ borderRadius: 20, borderWidth: 1, borderStyle: "dashed", borderColor: t.sep, paddingVertical: 7, paddingHorizontal: 14, backgroundColor: t.photo ? withAlpha(t.bg, PHOTO_CHIP_ALPHA) : t.wall ? t.glass : "transparent" }}>
      <Text style={{ fontSize: 15, fontStyle: "italic", color: t.muted }}>This message was deleted</Text>
    </View>
  ) : (
    // Holding squeezes the bubble over the long-press delay, so it visibly
    // builds towards the menu opening; letting go springs it back.
    <HoldMenu value={hasMenu ? openMenu : undefined}>
    <PressableScale
      onPress={m.status === "failed" ? onRetry : undefined}
      onLongPress={hasMenu ? openMenu : undefined}
      delayLongPress={300}
      holdMs={hasMenu ? 320 : undefined}
      scaleTo={0.94}
      {...(controls ? { accessible: false } : say)}
      wrapStyle={plain ? { width: "100%" } : { maxWidth: "100%" }}
    >
      <View style={{ ...corners, backgroundColor: plain ? "transparent" : m.mine ? t.send : t.bubbleIn, paddingTop: 8, paddingBottom: 9, paddingHorizontal: plain ? 6 : 14, gap: plain ? 10 : 6 }}>
        {controls ? <View {...say} pointerEvents="none" style={StyleSheet.absoluteFill} /> : null}
        {m.forwarded ? (
          <View accessibilityElementsHidden={controls} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <Icon name="forward" size={12} color={k.soft} strokeWidth={2.2} />
            <Text style={{ fontSize: 12, fontStyle: "italic", color: k.soft }}>Forwarded</Text>
          </View>
        ) : null}
        {replyTo ? (
          <View accessibilityElementsHidden={controls} style={{ marginTop: 2, marginHorizontal: -6, paddingVertical: 7, paddingHorizontal: 10, borderRadius: 13, backgroundColor: k.panel, gap: 1 }}>
            <Text style={{ fontSize: 13, fontWeight: "600", color: k.name }}>{replyName}</Text>
            <Text numberOfLines={2} style={{ fontSize: 14, lineHeight: 18, color: k.soft }}>
              {replyText}
            </Text>
          </View>
        ) : null}
        <Attachment m={m} onOpen={onOpenAttachment} />
        {m.content?.kind === "event" ? <EventCard content={m.content} mine={m.mine} /> : null}
        {m.content?.kind === "sermon" ? <SermonCard content={m.content} mine={m.mine} /> : null}
        {m.content?.kind === "card" ? <ChurchCards content={m.content} tone={k} wide={plain} /> : null}
        {m.content?.kind === "poll" ? <PollCard content={m.content} mine={m.mine} sending={m.id < 0} onVote={onVotePoll} /> : null}
        {m.content?.kind === "prayer" ? <PrayerCard content={m.content} mine={m.mine} sending={m.id < 0} canAct={canReply} onPray={onPray} onShowPrayed={onShowPrayed} onAnswer={onAnswerPrayer} /> : null}
        {m.body ? (
          <Text accessible={linked} style={{ fontSize: 17, lineHeight: 22, letterSpacing: -0.2, color: k.text }}>
            <Mentions text={m.body} ids={m.mentions ?? []} people={people ?? []} meId={meId} mine={m.mine} />
          </Text>
        ) : null}
        {m.linkPreview ? <LinkCard preview={m.linkPreview} mine={m.mine} /> : null}
        {m.layout ? (
          <ComposedLayout
            layout={m.layout}
            tone={k}
            renderCard={(card) => (card.kind === "event" ? <EventCard content={card} mine={m.mine} /> : <SermonCard content={card} mine={m.mine} />)}
          />
        ) : null}
        {m.verse ? <VerseCard verse={m.verse} tones={k} style={{ marginHorizontal: -6 }} /> : null}
        {/* Edited messages say so, inside the bubble, so it shows whether or not the time does. */}
        {m.editedAt ? (
          <Text accessibilityElementsHidden accessibilityLabel="Edited" style={{ marginTop: -4, alignSelf: "flex-end", fontSize: 11, color: k.soft, opacity: 0.8 }}>
            Edited
          </Text>
        ) : null}
      </View>
      {tail ? <Tail color={m.mine ? t.send : t.bubbleIn} mine={m.mine} /> : null}
    </PressableScale>
    </HoldMenu>
  );

  // Sent messages get the press-and-hold menu; unsent and deleted ones have nothing to act on.
  // While it's open the bubble is drawn in the menu instead, lifted, so it's hidden here.
  const shown = hasMenu ? (
    <View ref={anchor} collapsable={false} style={plain ? { width: "100%" } : { maxWidth: "100%" }}>
      <View style={{ opacity: menuAt ? 0 : 1 }}>{body}</View>
      {menuAt ? (
        <MessageMenu message={m} actions={menu} anchor={menuAt} onClose={() => setMenuAt(null)}>
          {body}
        </MessageMenu>
      ) : null}
    </View>
  ) : (
    body
  );

  const reactions =
    !m.deleted && m.reactions.length ? (
      <View style={{ flexDirection: "row", gap: 4, marginTop: -8, [m.mine ? "marginRight" : "marginLeft"]: 10 }}>
        {m.reactions.map((r) => (
          <Appear key={r.emoji} from={{ scale: 0.3 }}>
            <Pop value={r.count}>
              <PressableScale
                onPress={() => {
                  haptic.selection();
                  onToggleReaction(r.emoji);
                }}
                scaleTo={0.85}
                hitSlop={{ top: 9, bottom: 9, left: 2, right: 2 }}
                accessibilityRole="button"
                accessibilityState={{ selected: r.mine }}
                accessibilityLabel={`${r.emoji} ${r.count}${r.mine ? ", including you" : ""}`}
                style={{ minHeight: 26, borderRadius: 13, flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: 8, backgroundColor: r.mine ? t.accentSoft : t.card, borderWidth: 1, borderColor: r.mine ? ORANGE : t.glassLine }}
              >
                <Emoji size={14} allowFontScaling maxFontSizeMultiplier={1.3}>{r.emoji}</Emoji>
                <Text maxFontSizeMultiplier={1.3} style={{ fontSize: 13, fontWeight: "600", color: t.text }}>{r.count}</Text>
              </PressableScale>
            </Pop>
          </Appear>
        ))}
      </View>
    ) : null;

  const swipeable = canReply && m.id > 0 && !m.deleted;

  // Sent bubbles rise from the composer; received ones slide in from their sender's side.
  const enter = (content: ReactNode) =>
    arriving ? (
      <Appear once={`msg:${m.groupId}:${m.id}`} from={m.mine ? { y: 36, x: 10, scale: 0.9 } : { x: -18, y: 10, scale: 0.92 }}>
        {content}
      </Appear>
    ) : (
      content
    );

  if (m.mine) {
    return enter(
      <SwipeToReply enabled={swipeable} onReply={onReply}>
        <View style={{ alignItems: "flex-end", gap: 3, paddingTop: roomy ? row.gapTop + 6 : row.gapTop, paddingRight: roomy ? 20 : 14, paddingLeft: 64 }}>
          {shown}
          {reactions}
          <SentLine m={m} last={!row.joinBelow} read={!!read} onRetry={onRetry} />
        </View>
      </SwipeToReply>,
    );
  }

  return enter(
    <SwipeToReply enabled={swipeable} onReply={onReply}>
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 12, paddingTop: roomy ? row.gapTop + 6 : row.gapTop, paddingRight: plain ? 14 : roomy ? 44 : 56, paddingLeft: plain ? 14 : roomy ? 18 : 12 }}>
        {plain ? null : <View style={{ width: 30, marginBottom: 2 }}>{row.showAvatar ? <Avatar name={name} size={30} assistant={m.sender?.id === DESTINY_AI_ID} /> : null}</View>}
        <View style={{ flexShrink: 1, flexGrow: plain ? 1 : 0, alignItems: "flex-start", gap: 3, minWidth: 0 }}>
          {row.showName && !roomy ? (
            <View style={[{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12 }, photoChip(t)]}>
              <Text style={{ fontSize: 12, fontWeight: "600", color: t.muted }}>{name}</Text>
              <MemberTag tag={senderTag} groupAdmin={senderIsGroupAdmin} />
              <Text style={{ fontSize: 12, color: t.muted }}>{clock(m.createdAt)}</Text>
            </View>
          ) : null}
          {shown}
          {reactions}
        </View>
      </View>
    </SwipeToReply>,
  );
}

/**
 * The body with each "@Name" it mentions in bold (a mention of me gets a
 * highlight too) and each web link underlined and tappable.
 */
function Mentions({ text, ids, people, meId, mine }: { text: string; ids: string[]; people: Mentionable[]; meId?: string; mine: boolean }) {
  const t = useTheme();
  const k = tones(t, mine);
  // "@DestinyAI" is never in `ids` (it isn't a member), but is always drawn as a mention.
  const named = people.filter((p) => ids.includes(p.id) || p.id === DESTINY_AI_ID);
  return (
    <>
      {mentionSegments(text, named).map((s, i) =>
        s.mention ? (
          <Text key={i} style={{ fontWeight: "700", color: mine ? k.text : t.tint, backgroundColor: s.mention.id === meId ? withAlpha(ORANGE, 0.2) : undefined }}>
            {s.text}
          </Text>
        ) : (
          <Links key={i} text={s.text} color={mine ? k.text : t.tint} />
        ),
      )}
    </>
  );
}

/** Opens the message's menu. A photo, file, card or link takes the touch itself, so each passes a hold on. */
const HoldMenu = createContext<(() => void) | undefined>(undefined);
const useHold = () => ({ onLongPress: use(HoldMenu), delayLongPress: 300 });

/** A web page opens in the in-app browser; an email or a number goes to Mail or Phone. */
function openLink(url: string) {
  if (/^https?:/i.test(url)) void WebBrowser.openBrowserAsync(url);
  else void Linking.openURL(url).catch(() => undefined);
}

/** Plain text with its links, emails and phone numbers underlined and tappable. */
function Links({ text, color }: { text: string; color: string }) {
  const hold = useHold();
  const parts = linkParts(text);
  return (
    <>
      {parts.map((p, i) =>
        p.url ? (
          <Text key={i} accessibilityRole="link" onLongPress={hold.onLongPress} onPress={() => openLink(p.url!)} style={{ color, textDecorationLine: "underline" }}>
            {p.text}
          </Text>
        ) : (
          p.text
        ),
      )}
    </>
  );
}

/** The preview the server made for the message's first link: picture, site, title, a line of description. */
function LinkCard({ preview, mine }: { preview: D1LinkPreview; mine: boolean }) {
  const hold = useHold();
  const t = useTheme();
  const k = tones(t, mine);
  return (
    <Pressable
      {...hold}
      onPress={() => void WebBrowser.openBrowserAsync(preview.url)}
      accessibilityRole="link"
      accessibilityLabel={`${preview.title}${preview.siteName ? `, ${preview.siteName}` : ""}. Opens the link.`}
      style={({ pressed }) => ({ marginTop: 2, marginHorizontal: -6, borderRadius: 14, overflow: "hidden", backgroundColor: k.panel, minWidth: 220, maxWidth: 280, opacity: pressed ? 0.8 : 1 })}
    >
      {preview.imageUrl ? <Image accessibilityIgnoresInvertColors source={{ uri: preview.imageUrl }} style={{ width: "100%", height: 130, backgroundColor: t.fill }} resizeMode="cover" /> : null}
      <View style={{ padding: 10, gap: 2 }}>
        {preview.siteName ? (
          <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: "600", color: k.name }}>
            {preview.siteName}
          </Text>
        ) : null}
        <Text numberOfLines={2} style={{ fontSize: 15, fontWeight: "600", color: k.text }}>
          {preview.title}
        </Text>
        {preview.description ? (
          <Text numberOfLines={2} style={{ fontSize: 13, color: k.soft }}>
            {preview.description}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

function Attachment({ m, onOpen }: { m: LocalMessage; onOpen: (url: string) => void }) {
  const hold = useHold();
  const t = useTheme();
  const k = tones(t, m.mine);
  const a = m.attachment;
  const local = m.localAttachment;
  if (!a && !local) return null;
  const mime = a?.mimeType ?? local?.mimeType ?? "";
  const url = a?.url ?? null;

  if (mime.startsWith("audio/")) {
    return (
      <VoiceNote
        url={m.status ? null : url}
        durationMs={a?.durationMs ?? local?.durationMs ?? null}
        color={k.text}
        track={k.track}
        fill={k.panel}
        attachment={a ?? undefined}
        mine={m.mine}
        freshUrl={async () => (a ? (await refreshAttachmentUrls(m.groupId, [m])).get(a.id) ?? null : null)}
      />
    );
  }

  if (mime.startsWith("video/")) {
    return <VideoAttachment attachment={a ?? undefined} localMeta={local} sending={Boolean(m.status)} mine={m.mine} onOpen={() => onOpen(url ?? "")} />;
  }

  if (mime.startsWith("image/") && url && a) {
    return <PhotoAttachment attachment={a} url={url} mine={m.mine} onOpen={onOpen} />;
  }

  const fileName = local?.name ?? (mime === "application/pdf" ? "PDF document" : mime.startsWith("image/") ? "Photo" : "File");
  return (
    <Pressable
      {...hold}
      disabled={!url}
      onPress={() => url && onOpen(url)}
      accessibilityRole="button"
      style={{ marginTop: 2, marginHorizontal: -6, padding: 8, borderRadius: 13, backgroundColor: k.panel, flexDirection: "row", alignItems: "center", gap: 10, minWidth: 210 }}
    >
      <View style={{ width: 38, height: 38, borderRadius: 10, backgroundColor: t.avatar, alignItems: "center", justifyContent: "center" }}>
        <Icon name="doc" size={18} color="#FFFFFF" strokeWidth={1.9} />
      </View>
      <View style={{ gap: 1, flexShrink: 1 }}>
        <Text numberOfLines={1} style={{ fontSize: 15, fontWeight: "600", color: k.text }}>
          {fileName}
        </Text>
        <Text style={{ fontSize: 12, color: k.soft }}>{m.status === "sending" ? "Uploading..." : fileMeta(mime, a?.sizeBytes ?? local?.sizeBytes ?? null)}</Text>
      </View>
    </Pressable>
  );
}

/**
 * A video in a bubble: a dark card with a play button, the length and size, and
 * how long it has left. Videos are deleted 28 days after they are sent; once
 * the file is gone the message stays, showing "Video expired". Tapping opens
 * the player (src/app/video.tsx), where Keep saves it to the phone.
 */
function VideoAttachment({
  attachment,
  localMeta,
  sending,
  mine,
  onOpen,
}: {
  attachment?: NonNullable<LocalMessage["attachment"]>;
  localMeta?: LocalMessage["localAttachment"];
  sending: boolean;
  mine: boolean;
  onOpen: () => void;
}) {
  const hold = useHold();
  const t = useTheme();
  const k = tones(t, mine);
  const durationMs = attachment?.durationMs ?? localMeta?.durationMs ?? null;
  const size = attachment?.sizeBytes ?? localMeta?.sizeBytes ?? null;
  if (attachment?.expired) {
    return (
      <View accessible accessibilityLabel="Video expired" style={{ width: 220, height: 96, borderRadius: 14, backgroundColor: k.panel, alignItems: "center", justifyContent: "center", gap: 3, paddingHorizontal: 14 }}>
        <Text style={{ fontSize: 15, fontWeight: "600", color: k.text }}>Video expired</Text>
        <Text style={{ fontSize: 12, color: k.soft, textAlign: "center" }}>Videos are deleted 28 days after they are sent.</Text>
      </View>
    );
  }
  const left = expiresIn(attachment?.expiresAt);
  const label = ["Video", durationMs != null ? videoLength(durationMs) : null, size != null ? formatBytes(size) : null].filter(Boolean).join(", ");
  return (
    <Pressable
      {...hold}
      disabled={sending || !attachment?.url}
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel={`${label}. Play`}
      style={{ width: 220, height: 132, borderRadius: 14, backgroundColor: "#111114", alignItems: "center", justifyContent: "center", overflow: "hidden" }}
    >
      <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: "rgba(255,255,255,0.22)", alignItems: "center", justifyContent: "center" }}>
        <Icon name="play" size={20} color="#FFFFFF" strokeWidth={1.9} />
      </View>
      <View style={{ position: "absolute", left: 10, right: 10, bottom: 8, flexDirection: "row", justifyContent: "space-between" }}>
        <Text style={{ fontSize: 12, fontWeight: "600", color: "#FFFFFF" }}>{sending ? "Uploading..." : durationMs != null ? videoLength(durationMs) : "Video"}</Text>
        <Text style={{ fontSize: 12, color: "rgba(255,255,255,0.8)" }}>{left ?? (size != null ? formatBytes(size) : "")}</Text>
      </View>
    </Pressable>
  );
}

/**
 * A photo in a bubble. When the Storage and data setting says photos don't
 * load by themselves on this connection, it shows a download button (with
 * the size) instead, and loads on a tap.
 */
function PhotoAttachment({ attachment, url, mine, onOpen }: { attachment: NonNullable<LocalMessage["attachment"]>; url: string; mine: boolean; onOpen: (url: string) => void }) {
  const hold = useHold();
  const t = useTheme();
  const auto = useAutoDownload("photos", attachment.id, mine);
  const [tapped, setTapped] = useState(false);

  if (!auto && !tapped) {
    return (
      <PressableScale
        onPress={() => setTapped(true)}
        accessibilityRole="button"
        accessibilityLabel={`Photo, ${fileMeta(attachment.mimeType, attachment.sizeBytes)}. Download`}
        scaleTo={0.97}
        wrapStyle={{ marginTop: 2, marginHorizontal: -8 }}
      >
        <View style={{ width: 220, height: 220, borderRadius: 14, backgroundColor: t.fill, alignItems: "center", justifyContent: "center", gap: 8 }}>
          <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: "rgba(0,0,0,0.45)", alignItems: "center", justifyContent: "center" }}>
            <Icon name="download" size={22} color="#FFFFFF" strokeWidth={2.2} />
          </View>
          {attachment.sizeBytes != null ? <Text style={{ fontSize: 13, fontWeight: "600", color: t.muted }}>{formatBytes(attachment.sizeBytes)}</Text> : null}
        </View>
      </PressableScale>
    );
  }

  return (
    <PressableScale {...hold} onPress={() => onOpen(url)} accessibilityRole="imagebutton" accessibilityLabel="Photo. Opens full screen." scaleTo={0.97} wrapStyle={{ marginTop: 2, marginHorizontal: -8 }}>
      <Image accessibilityIgnoresInvertColors source={{ uri: url }} style={{ width: 220, height: 220, borderRadius: 14, backgroundColor: t.fill }} resizeMode="cover" onLoad={() => noteLoaded(attachment, mine)} />
    </PressableScale>
  );
}

/**
 * A sermon from the archive, playing right in the chat (YouTube's own player,
 * in a web view; nothing plays until it's tapped). "Open on YouTube" opens the
 * video in the in-app browser if the player can't load.
 */
function SermonCard({ content, mine }: { content: D1SermonContent; mine: boolean }) {
  const t = useTheme();
  const k = tones(t, mine);
  const { sermon } = content;
  const width = useSermonCardWidth();
  const when = new Date(sermon.publishedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/London" });
  return (
    <View style={{ marginTop: 2, marginHorizontal: -6, borderRadius: 14, overflow: "hidden", backgroundColor: k.panel, width }}>
      <SermonPlayer videoId={sermon.videoId} title={sermon.title} thumbnailUrl={sermon.thumbnailUrl} width={width} />
      <View style={{ padding: 10, gap: 3 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Icon name="play" size={13} color={k.name} strokeWidth={2.2} />
          <Text style={{ fontSize: 12, fontWeight: "600", color: k.name }}>Sermon</Text>
        </View>
        <Text numberOfLines={2} style={{ fontSize: 15, fontWeight: "600", color: k.text }}>
          {sermon.title}
        </Text>
        <Text style={{ fontSize: 13, color: k.soft }}>
          {[sermon.speaker, when].filter(Boolean).join(" · ")}
        </Text>
        <View style={{ flexDirection: "row", gap: 16 }}>
          <Pressable accessibilityRole="link" onPress={() => void WebBrowser.openBrowserAsync(sermonWatchUrl(sermon.videoId))} hitSlop={6}>
            <Text style={{ fontSize: 13, fontWeight: "600", color: k.name }}>Open on YouTube</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => void createNote({ videoId: sermon.videoId, title: sermon.title }).then((n) => router.push(`/notes/${n.id}`))}
            hitSlop={6}
          >
            <Text style={{ fontSize: 13, fontWeight: "600", color: k.name }}>Take notes</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

function EventCard({ content, mine }: { content: D1EventContent; mine: boolean }) {
  const hold = useHold();
  const t = useTheme();
  const k = tones(t, mine);
  const { event } = content;
  return (
    <Pressable
      {...hold}
      // Its page in the app (Going / Maybe); the page offers the website if the event has finished.
      onPress={() => router.push({ pathname: "/event/[slug]", params: { slug: event.slug, webUrl: event.webUrl ?? "" } })}
      accessibilityRole="button"
      accessibilityHint="Opens the event, where you can say if you're going"
      style={{ marginTop: 2, marginHorizontal: -6, borderRadius: 14, overflow: "hidden", backgroundColor: k.panel, minWidth: 220 }}
    >
      {event.imageUrl ? <Image accessibilityIgnoresInvertColors source={{ uri: event.imageUrl }} style={{ width: "100%", height: 120 }} resizeMode="cover" /> : null}
      <View style={{ padding: 10, gap: 3 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Icon name="calendar" size={13} color={k.name} strokeWidth={2.2} />
          <Text style={{ fontSize: 12, fontWeight: "600", color: k.name }}>Event</Text>
        </View>
        <Text numberOfLines={2} style={{ fontSize: 15, fontWeight: "600", color: k.text }}>
          {event.name}
        </Text>
        <Text style={{ fontSize: 13, color: k.soft }}>
          {eventWhen(event.startsAt)}
          {event.location ? ` · ${event.location}` : ""}
        </Text>
      </View>
    </Pressable>
  );
}

/** `sending`: not on the server yet, so there's nothing to vote on until it is. */
function PollCard({ content, mine, sending, onVote }: { content: D1PollContent; mine: boolean; sending: boolean; onVote: (optionIds: string[]) => void }) {
  const t = useTheme();
  const k = tones(t, mine);
  const { poll } = content;
  const total = poll.totalVoters;
  const closed = usePollClosed(poll.closesAt ?? null, poll.closedAt ?? null);

  function tap(optionId: string) {
    if (sending || closed) return;
    haptic.selection();
    const selected = poll.myOptionIds.includes(optionId);
    if (poll.allowMultiple) {
      onVote(selected ? poll.myOptionIds.filter((id) => id !== optionId) : [...poll.myOptionIds, optionId]);
    } else {
      onVote(selected ? [] : [optionId]);
    }
  }

  return (
    <View style={{ marginTop: 2, marginHorizontal: -6, borderRadius: 14, backgroundColor: k.panel, padding: 10, gap: 8, minWidth: 220 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Icon name="poll" size={13} color={k.name} strokeWidth={2.2} />
        <Text style={{ fontSize: 12, fontWeight: "600", color: k.name }}>{`${poll.allowMultiple ? "Poll · choose any" : "Poll"}${closed ? " · closed" : ""}`}</Text>
      </View>
      <Text style={{ fontSize: 15, fontWeight: "600", color: k.text }}>{poll.question}</Text>
      <View style={{ gap: 6 }}>
        {poll.options.map((o) => {
          const count = poll.votes.find((v) => v.optionId === o.id)?.count ?? 0;
          const pct = total > 0 ? Math.round((count / total) * 100) : 0;
          const mineVote = poll.myOptionIds.includes(o.id);
          return (
            <PressableScale
              key={o.id}
              onPress={() => tap(o.id)}
              disabled={sending || closed}
              accessibilityRole="button"
              accessibilityState={{ disabled: sending || closed, selected: mineVote }}
              accessibilityLabel={`${o.label}, ${pct}%${mineVote ? ", your choice" : ""}`}
              scaleTo={0.97}
              style={{ borderRadius: 10, overflow: "hidden", backgroundColor: k.track }}
            >
              <PollRow
                label={o.label}
                share={count > 0 ? `${pct}%` : ""}
                pct={pct}
                bold={mineVote}
                bar={mineVote ? k.barMine : k.bar}
                text={k.text}
                soft={k.soft}
                // The orange bar takes white words; the rest of the row is too pale for them.
                over={mineVote && !mine ? t.onAccent : undefined}
              />
            </PressableScale>
          );
        })}
      </View>
      <Text style={{ fontSize: 11, color: k.soft }}>
        {[total === 0 ? (closed ? "No votes" : "No votes yet") : plural(total, "vote"), closed ? "Closed" : poll.closesAt ? `Closes ${formatUkTime(poll.closesAt)}` : null].filter(Boolean).join(" · ")}
      </Text>
    </View>
  );
}

/**
 * A prayer request: the text, "I prayed" with a count (tap the count for
 * names), and Answered once the person who asked says so. `canAct` is false
 * where the group is read-only.
 */
export function PrayerCard({
  content,
  mine,
  sending,
  canAct,
  onPray,
  onShowPrayed,
  onAnswer,
}: {
  content: D1PrayerContent;
  mine: boolean;
  sending: boolean;
  canAct: boolean;
  onPray?: (on: boolean) => void;
  onShowPrayed?: () => void;
  onAnswer?: () => void;
}) {
  const t = useTheme();
  const k = tones(t, mine);
  const { prayer } = content;
  const answered = !!prayer.answeredAt;
  const count = prayer.prayedCount;
  const countText = count === 0 ? (mine ? "No one has tapped yet" : "Be the first to pray") : `${plural(count, "person", "people")} prayed`;

  return (
    <View style={{ marginTop: 2, marginHorizontal: -6, borderRadius: 14, backgroundColor: k.panel, padding: 10, gap: 8, minWidth: 220 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Icon name="heart" size={13} color={k.name} strokeWidth={2.2} />
        <Text style={{ fontSize: 12, fontWeight: "600", color: k.name }}>{answered ? "Prayer request · answered" : "Prayer request"}</Text>
      </View>
      <Text style={{ fontSize: 15, lineHeight: 20, color: k.text }}>{prayer.text}</Text>
      {answered && prayer.answerUpdate ? (
        <View style={{ borderRadius: 10, backgroundColor: k.track, paddingVertical: 8, paddingHorizontal: 10, gap: 2 }}>
          <Text style={{ fontSize: 12, fontWeight: "600", color: k.soft }}>Update</Text>
          <Text style={{ fontSize: 14, lineHeight: 19, color: k.text }}>{prayer.answerUpdate}</Text>
        </View>
      ) : null}
      <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        {!mine && onPray && canAct ? (
          <PressableScale
            onPress={() => {
              haptic.selection();
              onPray(!prayer.iPrayed);
            }}
            disabled={sending}
            accessibilityRole="button"
            accessibilityState={{ selected: prayer.iPrayed, disabled: sending }}
            accessibilityLabel={prayer.iPrayed ? "You prayed. Tap to undo." : "I prayed"}
            scaleTo={0.94}
            style={{ minHeight: 34, borderRadius: 17, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: prayer.iPrayed ? k.barMine : k.track }}
          >
            {prayer.iPrayed ? <Icon name="check" size={13} color={mine ? k.text : t.onAccent} strokeWidth={2.8} /> : null}
            <Text style={{ fontSize: 14, fontWeight: "600", color: prayer.iPrayed && !mine ? t.onAccent : k.text }}>{prayer.iPrayed ? "Prayed" : "I prayed"}</Text>
          </PressableScale>
        ) : null}
        <Pressable onPress={count > 0 ? onShowPrayed : undefined} disabled={count === 0 || !onShowPrayed} hitSlop={8} accessibilityRole={count > 0 ? "button" : undefined} accessibilityLabel={count > 0 ? `${countText}. Shows who.` : countText}>
          <Text style={{ fontSize: 12, color: k.soft }}>{countText}</Text>
        </Pressable>
      </View>
      {mine && !answered && onAnswer && canAct && !sending ? (
        <Pressable onPress={onAnswer} hitSlop={6} accessibilityRole="button">
          <Text style={{ fontSize: 14, fontWeight: "600", color: k.name }}>Mark as answered</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Whether a poll has stopped taking votes: closed by hand, or its deadline passed (flips by itself at the deadline). */
function usePollClosed(closesAt: string | null, closedAt: string | null): boolean {
  const [passed, setPassed] = useState(() => !!closesAt && Date.parse(closesAt) <= Date.now());
  useEffect(() => {
    if (!closesAt || closedAt) return;
    const wait = Date.parse(closesAt) - Date.now();
    if (wait <= 0) return;
    // setTimeout can't wait longer than about 24 days; a deadline further off is picked up when the chat next draws.
    const timer = setTimeout(() => setPassed(true), Math.min(wait, 2_000_000_000));
    return () => clearTimeout(timer);
  }, [closesAt, closedAt]);
  return !!closedAt || passed;
}

/** A poll option's words and its fill. `over`: the words' colour where the fill covers them, if not the same. */
function PollRow({ label, share, pct, bold, bar, text, soft, over }: { label: string; share: string; pct: number; bold: boolean; bar: string; text: string; soft: string; over?: string }) {
  const [width, setWidth] = useState(0);
  const words = (main: string, side: string) => (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 8, paddingHorizontal: 10 }}>
      <Text numberOfLines={2} style={{ flex: 1, fontSize: 14, fontWeight: bold ? "700" : "400", color: main }}>
        {label}
      </Text>
      <Text style={{ fontSize: 12, color: side, marginLeft: 8 }}>{share}</Text>
    </View>
  );
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {over ? null : <PollBar pct={pct} color={bar} />}
      {words(text, soft)}
      {/* On top, with its own copy of the words laid out to the same width, so they change colour at its edge. */}
      {over ? (
        <PollBar pct={pct} color={bar}>
          <View style={{ width }}>{words(over, over)}</View>
        </PollBar>
      ) : null}
    </View>
  );
}

/** A poll option's fill, springing to its new share when the votes change. */
function PollBar({ pct, color, children }: { pct: number; color: string; children?: ReactNode }) {
  const [w] = useState(() => new Animated.Value(pct));
  useEffect(() => {
    if (reduceMotion()) w.setValue(pct);
    // Width can't run on the native driver; it's one small bar, so that's fine.
    else Animated.spring(w, { toValue: pct, ...springs.enter, useNativeDriver: false }).start();
  }, [pct, w]);
  const width = w.interpolate({ inputRange: [0, 100], outputRange: ["0%", "100%"], extrapolate: "clamp" });
  return <Animated.View style={{ position: "absolute", left: 0, top: 0, bottom: 0, width, overflow: "hidden", backgroundColor: color }}>{children}</Animated.View>;
}
