// B3 Group chat — variant 1F "Avatars". Inverted list (newest at the bottom),
// floating glass header, and one of three footers: the composer, "Only admins
// can post here" (announcements), or the paused card (frozen group).

import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { ActivityIndicator, Alert, AppState, FlatList, KeyboardAvoidingView, Platform, Pressable, Text, View, type TextInputInstance } from "react-native";
import { HEADER_LIFT } from "@/components/ScreenInsets";
import { GroupPeek } from "@/components/GroupPeek";
import { router, useFocusEffect, useIsPreview } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";
import * as WebBrowser from "expo-web-browser";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AskChips, AskWelcome } from "@/components/AskDestinyAI";
import { AssistantStreaming } from "@/components/AssistantStreaming";
import { Composer } from "@/components/Composer";
import { Backdrop } from "@/components/Wallpaper";
import { GlassSurface } from "@/components/GlassSurface";
import { usePane, useScreenParams } from "@/components/Pane";
import { useRegisterChatButtons } from "@/state/topButtons";
import { Icon } from "@/components/Icon";
import { Appear, PressableScale } from "@/components/Motion";
import type { MessageMenuActions } from "@/components/MessageMenu";
import { Divider, MessageBubble, buildRows, type Row } from "@/components/MessageBubble";
import { NotificationPrompt } from "@/components/NotificationPrompt";
import { Avatar, Bone, ConfirmDialog, EmptyState, ErrorState, PrimaryButton, withAlpha } from "@/components/ui";
import { DESTINY_AI, canEditMessage, canSendAs, findMentions } from "@destiny/shared";
import type { D1GroupDetail } from "@destiny/shared";
import type { Account } from "@/lib/accounts";
import { chatPurpose, messageSummary, plural } from "@/lib/format";
import { api } from "@/lib/api";
import { downloadAttachment, isPhoto, shareFile } from "@/lib/media";
import { choose } from "@/lib/choose";
import { haptic } from "@/lib/haptics";
import { clearChatNotifications } from "@/lib/push";
import { hideSender, keys, setOpenGroup, updateMessages } from "@/lib/queries";
import { answeredMark, isReadByAll } from "@/lib/sendStatus";
import { uploadAttachment } from "@/lib/upload";
import { useConversation, type LocalMessage } from "@/lib/useConversation";
import { useKeyboardOverlap } from "@/lib/useKeyboardOverlap";
import { useKeyboardShown } from "@/lib/useKeyboardShown";
import { chatDrafts } from "@/state/drafts";
import { chatPrefs } from "@/state/chatPrefs";
import { ChatLockGate, LockedPeek } from "@/components/ChatLockGate";
import { askAI, useAskWaiting } from "@/state/askAI";
import { useAssistantStream } from "@/state/assistantStream";
import { useDestinyAIEnabled } from "@/lib/appGate";
import { eventPick, useEventPick } from "@/state/eventPick";
import { jumpTo, useJumpTarget } from "@/state/jump";
import { typingLabel, typingPing, useTyping } from "@/state/typing";
import { scheduleDraft, useScheduleDone } from "@/state/scheduleDraft";
import { markGroupOpened } from "@/state/welcomeChecklist";
import { pollDraft, usePollDraft } from "@/state/pollDraft";
import { prayerDraft, usePrayerDraft } from "@/state/prayerDraft";
import { useVerseDraft, verseDraft } from "@/state/verseDraft";
import { errorMessage, useGroupSummary, useSession } from "@/state/session";
import { PHOTO_CHIP_ALPHA } from "@/theme/appearance";
import { ORANGE, useTheme } from "@/theme/tokens";

/** How far back (pages of 40) a search result will go to find its message. */
const MAX_JUMP_PAGES = 10;

/** A peek from the chats list draws a light read-only view; only a real open builds the chat. */
// A locked chat asks for Face ID first, and shows nothing in a peek.
export default function GroupChat() {
  const [{ id }] = useScreenParams<{ id: string }>();
  const locked = Boolean(useGroupSummary(id)?.group.locked);
  if (useIsPreview()) return locked ? <LockedPeek /> : <GroupPeek id={id} />;
  return (
    <ChatLockGate id={id} edgeToEdge>
      <GroupChatScreen />
    </ChatLockGate>
  );
}

function GroupChatScreen() {
  const t = useTheme();
  // Pressing and holding a chat in the list peeks at it here: read-only, and
  // it doesn't count as reading it (no receipts, the badge stays).
  const preview = useIsPreview();
  const pane = usePane();
  const safe = useSafeAreaInsets();
  const insets = preview ? { top: 8, bottom: 0, left: 0, right: 0 } : safe;
  // The home-indicator padding under the message box is only needed while the keyboard is down.
  const keyboard = useKeyboardShown();
  const overlap = useKeyboardOverlap();
  const [{ id }] = useScreenParams<{ id: string }>();
  // Whether there's anything in the message box: DestinyAI's suggestions make way for it.
  const [writing, setWriting] = useState(() => !!chatDrafts.get(id));
  const { me, setMe, accounts, activeSlot, isLeader } = useSession();
  // Only when there's another account on this phone, and never from a child account (then a slow tap must still just send).
  const sendAsEnabled = accounts.length > 1 && canSendAs(accounts.find((a) => a.slot === activeSlot));
  const summary = useGroupSummary(id);
  // Ticks the Welcome checklist step (a peek from the chat list never gets here).
  useEffect(() => markGroupOpened(), []);
  // Read before the chat marks itself read, for the "New messages" divider.
  const [unreadAtOpen] = useState(() => summary?.group.unreadCount ?? 0);
  const convo = useConversation(id, me, unreadAtOpen);
  const { group, messages, firstUnreadId, markRead, readMark } = convo;

  const list = useRef<FlatList<Row>>(null);
  const input = useRef<TextInputInstance>(null);
  const [deleting, setDeleting] = useState<LocalMessage | null>(null);
  const [blocking, setBlocking] = useState<{ id: string; name: string } | null>(null);
  const [replyTo, setReplyTo] = useState<LocalMessage | null>(null);
  const [editing, setEditing] = useState<LocalMessage | null>(null);
  // What was typed for an edit the server didn't take, put back in the box.
  const [unsavedEdit, setUnsavedEdit] = useState<{ id: number; text: string } | null>(null);
  const [showJump, setShowJump] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  // Good news in the same place as `toast`, which is for things that went wrong.
  const [notice, setNotice] = useState<string | null>(null);
  const message = toast ?? notice;

  const rows = useMemo(() => (messages ? buildRows(messages, firstUnreadId).reverse() : []), [messages, firstUnreadId]);
  // DestinyAI's answer while it's being written sits at the bottom (index 0 of the inverted list).
  const liveAnswer = useAssistantStream(id);
  const shownRows = useMemo<Row[]>(
    () => (liveAnswer && (liveAnswer.label || liveAnswer.text) ? [{ kind: "stream", key: "stream", label: liveAnswer.label, text: liveAnswer.text }, ...rows] : rows),
    [liveAnswer, rows],
  );

  // Messages that turn up while the chat is open (sent here, or arriving live)
  // spring in; everything already there, or loaded from further back, doesn't.
  const [openedAt] = useState(() => Date.now());
  const arriving = (m: LocalMessage) => m.id < 0 || (!m.mine && Date.parse(m.createdAt) > openedAt);

  // A light tap when someone else's message lands while you're reading.
  const newestSeen = useRef(0);
  useEffect(() => {
    const newest = messages?.[messages.length - 1];
    if (!newest || newest.id <= newestSeen.current) return;
    const fresh = newestSeen.current > 0 && !newest.mine && Date.parse(newest.createdAt) > openedAt;
    newestSeen.current = newest.id;
    if (fresh && !preview) haptic.tick();
  }, [messages, openedAt, preview]);
  const byId = useMemo(() => new Map((messages ?? []).map((m) => [m.id, m])), [messages]);
  const admins = useMemo(() => new Set((group?.members ?? []).filter((m) => m.role === "admin").map((m) => m.id)), [group]);
  const tags = useMemo(() => new Map((group?.members ?? []).map((m) => [m.id, m.tag])), [group]);
  // Everyone in the group, for drawing "@Name"; everyone but me, for the composer's suggestions.
  // DestinyAI is always among them: in a group, "@DestinyAI" asks it something.
  const isAssistant = (group?.kind ?? summary?.group.kind) === "assistant";
  // Back and search are the shared round buttons above the navigator (components/TopButtons.tsx); this chat only says what search does.
  const openSearch = useCallback(() => router.push({ pathname: "/search", params: { groupId: id } }), [id]);
  const openOptions = useCallback(() => router.push({ pathname: "/chat-options", params: { id } }), [id]);
  useRegisterChatButtons({ search: isAssistant ? undefined : openSearch, options: isAssistant ? openOptions : undefined });
  const answered = useMemo(() => (isAssistant ? answeredMark(messages ?? []) : null), [isAssistant, messages]);
  const people = useMemo(
    () => [DESTINY_AI, ...(group?.members ?? []).filter((m) => m.id !== DESTINY_AI.id).map((m) => ({ id: m.id, displayName: m.displayName }))],
    [group],
  );
  // Switched off (/admin/destiny-one/settings): old "@DestinyAI" still draws, but it isn't suggested.
  const destinyAI = useDestinyAIEnabled();
  const mentionables = useMemo(
    () => (isAssistant ? [] : people.filter((p) => p.id !== me?.id && (destinyAI || p.id !== DESTINY_AI.id))),
    [people, me?.id, isAssistant, destinyAI],
  );

  // While on screen, new messages here aren't unread.
  useFocusEffect(
    useCallback(() => {
      if (preview) return;
      setOpenGroup(id);
      return () => setOpenGroup(null);
    }, [id, preview]),
  );
  // Read receipts while the chat is on screen.
  useFocusEffect(
    useCallback(() => {
      if (preview) return;
      markRead();
      void clearChatNotifications(id);
      chatPrefs.clearUnread(id); // opening it answers "Mark as unread"
      // And again on coming back: markRead does nothing while the app is away.
      const sub = AppState.addEventListener("change", (state) => {
        if (state !== "active") return;
        markRead();
        void clearChatNotifications(id);
      });
      return () => sub.remove();
    }, [id, markRead, preview]),
  );

  // Leaving the chat: the chat list picks up its draft (or that it's gone).
  useEffect(() => () => chatDrafts.flush(), []);

  useEffect(() => {
    if (!toast) return;
    haptic.error();
    const id = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(id);
  }, [toast]);
  useEffect(() => {
    if (!notice) return;
    haptic.success();
    const id = setTimeout(() => setNotice(null), 3500);
    return () => clearTimeout(id);
  }, [notice]);

  // A search result asked to see one message: load back to it if need be,
  // scroll it into view and highlight it for a moment.
  const jumpTarget = useJumpTarget(id);
  const [highlightId, setHighlightId] = useState<number | null>(null);
  const jumpPages = useRef(0);
  const jumpReloaded = useRef(false);
  const { hasOlder, loadingOlder, loadOlder, reload } = convo;
  useEffect(() => {
    if (!jumpTarget || !messages || preview) return;
    const index = rows.findIndex((r) => r.key === `m${jumpTarget}`);
    if (index >= 0) {
      jumpTo.clear();
      jumpPages.current = 0;
      jumpReloaded.current = false;
      requestAnimationFrame(() => {
        setHighlightId(jumpTarget);
        list.current?.scrollToIndex({ index, animated: true, viewPosition: 0.5 });
      });
      return;
    }
    // Newer than anything cached: it's in the latest page, not further back.
    const newest = messages.reduce((n, m) => Math.max(n, m.id), 0);
    if (jumpTarget > newest) {
      if (!jumpReloaded.current) {
        jumpReloaded.current = true;
        void reload();
      }
      return;
    }
    if (hasOlder && jumpPages.current < MAX_JUMP_PAGES) {
      if (!loadingOlder) {
        jumpPages.current += 1;
        void loadOlder();
      }
      return;
    }
    jumpTo.clear();
    jumpPages.current = 0;
    jumpReloaded.current = false;
    requestAnimationFrame(() => setToast("Couldn't find that message. It may be too far back."));
  }, [jumpTarget, messages, rows, preview, hasOlder, loadingOlder, loadOlder, reload]);
  useEffect(() => {
    if (highlightId === null) return;
    const timer = setTimeout(() => setHighlightId(null), 2500);
    return () => clearTimeout(timer);
  }, [highlightId]);

  // A poll composed, or an event chosen, on the modal screens that opened
  // from this one's attach sheet — sent as soon as it comes back.
  const { sendPoll, sendEvent } = convo;
  const draft = usePollDraft(id);
  useEffect(() => {
    if (!draft) return;
    pollDraft.clear();
    void sendPoll(draft).catch((err) => setToast(errorMessage(err, "Couldn't send the poll. Try again.")));
  }, [draft, sendPoll]);

  const { sendPrayer } = convo;
  const prayerText = usePrayerDraft(id);
  useEffect(() => {
    if (!prayerText) return;
    prayerDraft.clear();
    void sendPrayer(prayerText).catch((err) => setToast(errorMessage(err, "Couldn't share your prayer request. Try again.")));
  }, [prayerText, sendPrayer]);

  // A passage found on the Verse screen goes out as a message ("John 3:16"), which gets a verse card.
  const { send: sendBody } = convo;
  const verseLabel = useVerseDraft(`chat:${id}`);
  useEffect(() => {
    if (!verseLabel) return;
    verseDraft.clear();
    void sendBody({ body: verseLabel }).catch((err) => setToast(errorMessage(err, "Couldn't send the verse. Try again.")));
  }, [verseLabel, sendBody]);

  // Asked from the Search tab: sent as soon as the chat has loaded.
  const askWaiting = useAskWaiting(id);
  const loaded = !!messages;
  const ask = useCallback((question: string) => {
    list.current?.scrollToOffset({ offset: 0, animated: true });
    void sendBody({ body: question }).catch((err) => setToast(errorMessage(err)));
  }, [sendBody]);
  useEffect(() => {
    if (!askWaiting || !loaded) return;
    const question = askAI.take(id);
    if (question) ask(question);
  }, [askWaiting, loaded, id, ask]);

  const chosenEvent = useEventPick(id);
  useEffect(() => {
    if (!chosenEvent) return;
    eventPick.clear();
    void sendEvent(chosenEvent).catch((err) => setToast(errorMessage(err, "Couldn't share the event. Try again.")));
  }, [chosenEvent, sendEvent]);

  const name = group?.name ?? summary?.group.name ?? "";
  const isAnnouncements = (group?.kind ?? summary?.group.kind) === "announcements";
  const frozen = group?.state === "frozen";
  const archived = group?.state === "archived";
  const purpose = chatPurpose(group ?? summary?.group);
  // "Leah is typing…" takes the place of the member count while it's true.
  const typingNow = typingLabel(useTyping(id));
  const sub = typingNow ?? (isAssistant ? "Beta · Ask about Destiny" : group ? [purpose, plural(group.members.length, "member")].filter(Boolean).join(" · ") : purpose ?? "");
  // Pinned messages (newest pin first). Older cached copies of the group may not have the field yet.
  const pinned = group?.pinned ?? [];
  const [pinIndex, setPinIndex] = useState(0);
  const shownPin = pinned.length ? pinned[pinIndex % pinned.length] : null;

  // Scheduled messages (leaders and group admins): the row at the top shows how many are waiting.
  const canScheduleHere = !!group?.canPost && !frozen && !archived && !isAssistant && (group.myRole === "admin" || isLeader);
  const waiting = useQuery({ queryKey: keys.scheduled(id), queryFn: () => api.scheduledMessages(id), enabled: canScheduleHere && !preview, staleTime: 15_000 });
  const scheduledCount = canScheduleHere && !preview ? waiting.data?.length ?? 0 : 0;
  // Scheduling clears the message box (its text is scheduled now, not sent): a new key remounts it.
  const scheduledDone = useScheduleDone(id);

  async function togglePin(m: LocalMessage, on: boolean) {
    try {
      await (on ? api.pin(m.id) : api.unpin(m.id));
      haptic.success();
      void convo.reloadGroup();
    } catch (err) {
      setToast(errorMessage(err));
    }
  }

  /** Downloads the file (links are private and short-lived) and opens the share sheet on it. */
  async function shareAttachment(m: LocalMessage) {
    const url = await convo.attachmentUrl(m);
    if (!url || !m.attachment) {
      setToast("Couldn't get that file. Try again.");
      return;
    }
    try {
      await shareFile(await downloadAttachment(url, m.attachment.id, m.attachment.mimeType), m.attachment.mimeType);
    } catch (err) {
      setToast(errorMessage(err, "Couldn't share that file. Try again."));
    }
  }

  function startEdit(m: LocalMessage) {
    setReplyTo(null);
    setUnsavedEdit(null);
    setEditing(m);
    // The composer remounts holding the message's text; focus it once it has.
    requestAnimationFrame(() => input.current?.focus());
  }

  async function sendText(text: string) {
    if (editing) {
      const target = editing;
      setEditing(null);
      await convo.edit(target.id, text, findMentions(text, mentionables)).catch((err) => {
        setToast(errorMessage(err, "Couldn't save the edit. Try again."));
        // Back into editing with the new text, unless another edit has started.
        setUnsavedEdit({ id: target.id, text });
        setEditing((current) => current ?? target);
      });
      return;
    }
    const reply = replyTo;
    setReplyTo(null);
    list.current?.scrollToOffset({ offset: 0, animated: true });
    await convo.send({ body: text, replyTo: reply?.id, mentions: findMentions(text, mentionables) }).catch((err) => setToast(errorMessage(err)));
  }

  /** Holding Send, then Schedule: the Schedule screen takes it from here. */
  function scheduleText(text: string) {
    scheduleDraft.set({ groupId: id, body: text, mentions: findMentions(text, mentionables), poll: null });
    router.push(`/group/${id}/schedule`);
  }

  /** Holding Send: the other signed-in account sends this text (replies included). */
  async function sendTextAs(account: Account, text: string) {
    const reply = replyTo;
    // The other account can mention anyone but itself; the server drops anyone else not in the group.
    await convo.sendAs(account.slot, { body: text, replyTo: reply?.id, mentions: findMentions(text, people) });
    setReplyTo(null);
    list.current?.scrollToOffset({ offset: 0, animated: true });
  }

  function startReply(m: LocalMessage) {
    setReplyTo(m);
    input.current?.focus();
  }

  async function sendFile(file: Parameters<typeof uploadAttachment>[1]) {
    const reply = replyTo;
    setReplyTo(null);
    list.current?.scrollToOffset({ offset: 0, animated: true });
    try {
      await convo.send({ replyTo: reply?.id }, { file: { name: file.name, mimeType: file.mimeType, sizeBytes: file.size, durationMs: file.durationMs }, upload: () => uploadAttachment(id, file) });
    } catch (err) {
      setToast(errorMessage(err, "Couldn't send the file. Try again."));
    }
  }

  // What a message row can do, read when it's used rather than when the row
  // was drawn, so rows can skip redrawing (ChatRow is memoised) without ever
  // acting on an old copy of the chat.
  const rowActions = useRef<RowActions>(null);
  useLayoutEffect(() => {
    rowActions.current = {
      reply: startReply,
      edit: startEdit,
      share: (m) => void shareAttachment(m),
      togglePin: (m, on) => void togglePin(m, on),
      block: (who) => setBlocking(who),
      remove: (m) => setDeleting(m),
      react: (m, emoji) => void convo.toggleReaction(m.id, emoji).catch((err) => setToast(errorMessage(err))),
      vote: (m, optionIds) => void convo.vote(m.id, optionIds).catch((err) => setToast(errorMessage(err))),
      pray: (m, on) => void convo.pray(m.id, on).catch((err) => setToast(errorMessage(err))),
      removeVerse: (m) => {
        updateMessages(id, (list) => list.map((x) => (x.id === m.id ? { ...x, verse: null } : x)));
        void api.removeVerseCard(m.id).catch((err) => setToast(errorMessage(err, "Couldn't remove the verse card.")));
      },
      closePoll: (m) =>
        Alert.alert("Close this poll?", "Voting stops now and the result is posted in the chat.", [
          { text: "Cancel", style: "cancel" },
          { text: "Close poll", onPress: () => void api.closePoll(m.id).catch((err) => setToast(errorMessage(err, "Couldn't close the poll. Try again."))) },
        ]),
      retry: (m) =>
        choose("Message not sent", [
          { label: "Try again", run: () => void convo.retry(m.id) },
          { label: "Delete", destructive: true, run: () => convo.discard(m.id) },
        ]),
      openAttachment: (m, url) => {
        // An event card carries its own web address; only files need a signed link.
        if (!m.attachment) {
          if (url) void WebBrowser.openBrowserAsync(url);
          return;
        }
        // Photos open in the viewer, which pages through every photo in this chat.
        if (isPhoto(m)) {
          router.push({ pathname: "/viewer", params: { groupId: id, messageId: String(m.id) } });
          return;
        }
        // Videos open in their own player, where Keep saves them before they expire.
        if (m.attachment.mimeType.startsWith("video/")) {
          if (m.attachment.expired) setToast("That video has expired.");
          else router.push({ pathname: "/video", params: { groupId: id, messageId: String(m.id) } });
          return;
        }
        // Files (PDFs): the cached link may have expired; attachmentUrl fetches a fresh one if so.
        if (Platform.OS === "ios") {
          router.push({ pathname: "/document", params: { groupId: id, messageId: String(m.id) } });
          return;
        }
        void convo.attachmentUrl(m).then((fresh) => {
          if (fresh) void WebBrowser.openBrowserAsync(fresh);
          else setToast("Couldn't open that file. Try again.");
        });
      },
    };
  });

  // Under DestinyAI's last answer, until something is typed. The keyboard can be up: it stays up after sending.
  const lastAnswer = messages?.at(-1);
  const suggest = isAssistant && !!group?.canPost && !preview && !writing && !liveAnswer && !editing && !replyTo && lastAnswer?.mine === false ? lastAnswer.id : null;

  const footer = !group || preview ? null : frozen || archived ? (
    <View style={[{ borderRadius: 28, backgroundColor: t.card, borderWidth: 0.5, borderColor: t.glassLine, padding: 18, paddingBottom: 16, gap: 12 }, t.shadow]}>
      <View style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
        <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: t.fill, alignItems: "center", justifyContent: "center" }}>
          <Icon name={archived ? "archive" : "pause"} size={15} color={t.text} strokeWidth={archived ? 2.2 : 3.2} />
        </View>
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={{ fontSize: 17, fontWeight: "600", color: t.text }}>{archived ? "This group is archived" : "This group is paused"}</Text>
          <Text style={{ fontSize: 15, lineHeight: 20, color: t.muted }}>{archived ? "You can still read it, but no one can post." : group.frozenReason ?? "No one can post until the group meets the rules again."}</Text>
        </View>
      </View>
      {frozen && group.canManage ? <PrimaryButton label="Add an adult" onPress={() => router.push({ pathname: "/add-people", params: { groupId: id } })} /> : null}
    </View>
  ) : !group.canPost ? (
    <View style={{ alignItems: "center", paddingBottom: 6 }}>
      <GlassSurface style={{ height: 40, borderRadius: 20, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16 }}>
        <Icon name="megaphone" size={15} color={t.muted} />
        <Text style={{ fontSize: 14, color: t.muted }}>Only admins can post here</Text>
      </GlassSurface>
    </View>
  ) : (
    <Composer
      // Editing swaps the box's text for the message's; leaving it brings the draft back.
      key={editing ? `edit-${editing.id}` : `compose-${scheduledDone}`}
      ref={input}
      editing={editing?.body ? { text: editing.body } : null}
      onCancelEdit={() => {
        setUnsavedEdit(null);
        setEditing(null);
      }}
      replying={replyTo ? { name: replyTo.mine ? "yourself" : replyTo.sender?.displayName ?? "Former member", text: messageSummary(replyTo) } : null}
      onCancelReply={() => setReplyTo(null)}
      onSend={sendText}
      loadSendAsOptions={sendAsEnabled ? convo.sendAsOptions : undefined}
      onSendAs={sendAsEnabled ? sendTextAs : undefined}
      onSchedule={canScheduleHere && !editing ? scheduleText : undefined}
      onAttach={sendFile}
      onAttachPoll={() => router.push(`/group/${id}/poll`)}
      onAttachEvent={() => router.push(`/group/${id}/event-picker`)}
      onAttachPrayer={isAssistant ? undefined : () => router.push(`/group/${id}/prayer`)}
      onAttachVerse={isAssistant ? undefined : () => router.push({ pathname: "/verse", params: { groupId: id } })}
      onError={setToast}
      initialText={editing ? (unsavedEdit?.id === editing.id ? unsavedEdit.text : (editing.body ?? "")) : chatDrafts.get(id)}
      onTextChange={
        editing
          ? undefined
          : (text) => {
              chatDrafts.set(id, text);
              setWriting(!!text.trim());
              if (text.trim()) typingPing(id);
            }
      }
      mentionables={mentionables}
      textOnly={isAssistant}
      placeholder={isAssistant ? "Ask DestinyAI" : undefined}
    />
  );

  return (
    // Android is edge-to-edge now, so the window no longer shrinks for the keyboard
    // and the message box would be covered. iPhone pads the footer by `overlap`
    // instead: KeyboardAvoidingView is fooled when a Duo folds (lib/keyboardCover.ts).
    <KeyboardAvoidingView behavior="padding" enabled={Platform.OS !== "ios"} style={{ flex: 1, backgroundColor: t.bg, paddingLeft: insets.left, paddingRight: insets.right }}>
      {/* The wallpaper and header gradient run edge to edge (they're absolute,
          so the side padding doesn't move them); messages, header and composer
          stay clear of the side status bar and camera on iPhone Duo. */}
      <Backdrop />
      {!messages ? (
        convo.error ? (
          <View style={{ flex: 1, justifyContent: "center" }}>
            <ErrorState message={convo.error} onRetry={() => {
                void convo.reload();
                void convo.reloadGroup();
              }} />
          </View>
        ) : (
          // Bubble shapes where the messages will land, so opening a chat isn't a blank screen.
          <View accessible accessibilityLabel="Loading messages" style={{ flex: 1, justifyContent: "flex-end", gap: 10, paddingHorizontal: 12, paddingBottom: insets.bottom + 84 }}>
            {(["62%", "48%", "70%", "40%", "56%"] as const).map((width, i) => (
              <Bone key={width} width={width} height={i % 2 ? 38 : 58} radius={18} style={{ alignSelf: i % 2 ? "flex-end" : "flex-start" }} />
            ))}
          </View>
        )
      ) : (
        <FlatList
          ref={list}
          inverted
          data={shownRows}
          extraData={highlightId}
          keyExtractor={(r) => r.key}
          onScrollToIndexFailed={(info) => {
            // Rows aren't measured yet: get close, then try again once they are.
            list.current?.scrollToOffset({ offset: info.averageItemLength * info.index, animated: false });
            setTimeout(() => list.current?.scrollToIndex({ index: info.index, animated: true, viewPosition: 0.5 }), 120);
          }}
          contentContainerStyle={{ paddingTop: 24, paddingBottom: insets.top + 70 + (shownPin ? 58 : 0) + (scheduledCount > 0 ? 54 : 0) }}
          // Not "interactive": the message box can't follow the keyboard down, so it was left floating.
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          onEndReached={() => void convo.loadOlder()}
          onEndReachedThreshold={0.4}
          onScroll={(e) => setShowJump(e.nativeEvent.contentOffset.y > 400)}
          scrollEventThrottle={100}
          ListFooterComponent={convo.loadingOlder ? <ActivityIndicator color={ORANGE} style={{ paddingVertical: 16 }} /> : undefined}
          ListEmptyComponent={
            <View style={[{ transform: [{ scaleY: -1 }] }, t.photo ? { alignSelf: "center", marginHorizontal: 24, borderRadius: 24, backgroundColor: withAlpha(t.bg, PHOTO_CHIP_ALPHA) } : null]}>
              {isAssistant ? (
                <AskWelcome onAsk={ask} />
              ) : (
                <EmptyState title="No messages yet" body={group?.canPost ? "Say hello." : undefined} />
              )}
            </View>
          }
          renderItem={({ item }) =>
            item.kind === "stream" ? (
              <AssistantStreaming label={item.label} text={item.text} roomy={isAssistant} />
            ) : item.kind === "msg" ? (
              <ChatRow
                row={item}
                groupId={id}
                group={group}
                highlighted={item.m.id === highlightId}
                replyTo={item.m.replyTo ? byId.get(item.m.replyTo) ?? null : null}
                senderTag={(item.m.sender && tags.get(item.m.sender.id)) || null}
                senderIsGroupAdmin={!!item.m.sender && admins.has(item.m.sender.id)}
                roomy={isAssistant}
                arriving={arriving(item.m)}
                read={isReadByAll(item.m, isAssistant ? answered : readMark, isAssistant || me?.readReceipts !== false)}
                people={people}
                meId={me?.id}
                actions={rowActions}
              />
            ) : (
              <Divider row={item} />
            )
          }
        />
      )}

      {/* Header: back · group pill (opens info) · search. Back and search are drawn by TopButtons. */}
      {t.wall || t.photo || preview ? null : <LinearGradient pointerEvents="none" colors={[t.bg, withAlpha(t.bg, 0)]} locations={[0.45, 1]} style={{ position: "absolute", top: 0, left: 0, right: 0, height: insets.top + 76 }} />}
      {preview ? null : (
      <View style={{ position: "absolute", top: insets.top - HEADER_LIFT, left: insets.left, right: insets.right, height: 56, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16 }}>
        <View style={{ width: 44 }} />
        <Pressable accessibilityRole={isAssistant ? "header" : "button"} accessibilityLabel={isAssistant ? name : `${name}, group info`} disabled={isAssistant} onPress={() => router.push(`/group/${id}/info`)} style={{ flexShrink: 1, marginHorizontal: 8 }}>
          {({ pressed }) => (
            <GlassSurface interactive style={[{ height: 48, maxWidth: 240, borderRadius: 24, flexDirection: "row", alignItems: "center", gap: 10, paddingLeft: 6, paddingRight: 16, opacity: pressed ? 0.8 : 1 }, t.shadow]}>
              <Avatar name={name} size={36} announcements={isAnnouncements} assistant={isAssistant} uri={group?.iconUrl ?? summary?.group.iconUrl} />
              <View style={{ flexShrink: 1, minWidth: 0 }}>
                <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ fontSize: 15, fontWeight: "600", color: t.text }}>
                  {name}
                </Text>
                <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ fontSize: 12, color: typingNow ? t.tint : t.subtle }} accessibilityLiveRegion="polite">
                  {sub}
                </Text>
              </View>
            </GlassSurface>
          )}
        </Pressable>
        {/* Beside the list there's no shared button above, so the chat draws its own. */}
        {pane ? (
          <Pressable accessibilityRole="button" accessibilityLabel={isAssistant ? "Chat options" : "Search in this chat"} onPress={isAssistant ? openOptions : openSearch}>
            <GlassSurface interactive style={[{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" }, t.shadow]}>
              <Icon name={isAssistant ? "more" : "search"} size={22} color={t.text} strokeWidth={2.2} />
            </GlassSurface>
          </Pressable>
        ) : (
          <View style={{ width: 44 }} />
        )}
      </View>
      )}

      {/* Pinned: the newest pin; tapping shows it in the chat and moves on to the next. */}
      {shownPin && !preview ? (
        <View style={{ position: "absolute", top: insets.top + 62, left: insets.left + 16, right: insets.right + 16 }}>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={`Pinned message${pinned.length > 1 ? ` ${(pinIndex % pinned.length) + 1} of ${pinned.length}` : ""}: ${messageSummary(shownPin)}. Shows it in the chat.`}
            scaleTo={0.98}
            onPress={() => {
              jumpTo.set(id, shownPin.id);
              setPinIndex((i) => i + 1);
            }}
          >
            <GlassSurface interactive style={[{ minHeight: 48, borderRadius: 18, flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 7, paddingHorizontal: 14 }, t.shadow]}>
              {pinned.length > 1 ? (
                <View style={{ gap: 2 }}>
                  {pinned.map((p, i) => (
                    <View key={p.id} style={{ width: 3, height: Math.max(6, 30 / pinned.length - 2), borderRadius: 1.5, backgroundColor: i === pinIndex % pinned.length ? t.tint : t.sep }} />
                  ))}
                </View>
              ) : null}
              <Icon name="pin" size={16} color={t.tint} strokeWidth={2.2} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontSize: 12, fontWeight: "600", color: t.tint }}>Pinned</Text>
                <Text numberOfLines={1} style={{ fontSize: 14, color: t.text }}>
                  {messageSummary(shownPin)}
                </Text>
              </View>
            </GlassSurface>
          </PressableScale>
        </View>
      ) : null}

      {/* Scheduled: how many messages are waiting to go out; tapping opens the list. */}
      {scheduledCount > 0 ? (
        <View style={{ position: "absolute", top: insets.top + 62 + (shownPin ? 58 : 0), left: insets.left + 16, right: insets.right + 16 }}>
          <PressableScale accessibilityRole="button" accessibilityLabel={`Scheduled, ${scheduledCount} waiting`} scaleTo={0.98} onPress={() => router.push(`/group/${id}/scheduled`)}>
            <GlassSurface interactive style={[{ minHeight: 44, borderRadius: 18, flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 6, paddingHorizontal: 14 }, t.shadow]}>
              <Icon name="clock" size={16} color={t.tint} strokeWidth={2.2} />
              <Text style={{ flex: 1, fontSize: 15, fontWeight: "600", color: t.text }}>Scheduled</Text>
              <Text style={{ fontSize: 15, color: t.muted }}>{scheduledCount}</Text>
              <Icon name="chevronRight" size={13} color={t.subtle} strokeWidth={2.4} />
            </GlassSurface>
          </PressableScale>
        </View>
      ) : null}

      {/* Footer */}
      <View style={{ paddingHorizontal: 12, paddingTop: 6, paddingBottom: overlap + (keyboard ? 12 : Math.max(insets.bottom, 12)) }}>
        {message ? (
          <Appear key={message} from={{ y: 14, scale: 0.9 }} style={{ alignItems: "center", marginBottom: 8 }}>
            <GlassSurface style={{ borderRadius: 16, paddingVertical: 8, paddingHorizontal: 14 }}>
              <Text style={{ fontSize: 14, color: t.text }}>{message}</Text>
            </GlassSurface>
          </Appear>
        ) : null}
        {showJump ? (
          <Appear from={{ y: 10, scale: 0.5 }} style={{ position: "absolute", right: 16, top: -52 }}>
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel="Jump to latest"
              scaleTo={0.88}
              onPress={() => {
                haptic.tick();
                list.current?.scrollToOffset({ offset: 0, animated: true });
              }}
            >
              <GlassSurface interactive style={[{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" }, t.shadow]}>
                <Icon name="chevronDown" size={20} color={t.text} strokeWidth={2.4} />
              </GlassSurface>
            </PressableScale>
          </Appear>
        ) : null}
        {suggest !== null ? <AskChips answerId={suggest} onAsk={ask} /> : null}
        {footer}
      </View>

      <ConfirmDialog
        visible={!!blocking}
        title={`Block ${blocking?.name ?? ""}?`}
        body="You won't see their messages, and they won't be told. The safeguarding team can see that you blocked them. If you feel unsafe, report the message too."
        confirmLabel="Block"
        destructive
        onCancel={() => setBlocking(null)}
        onConfirm={async () => {
          if (!blocking) return;
          try {
            setMe(await api.block(blocking.id));
            hideSender(blocking.id);
            setNotice(`${blocking.name} is blocked. You can unblock them in Settings.`);
          } catch (err) {
            setToast(errorMessage(err));
          }
          setBlocking(null);
        }}
      />

      <ConfirmDialog
        visible={!!deleting}
        title="Delete for everyone?"
        body="It will be removed for everyone. We keep a copy for a while in case we need to look into something."
        confirmLabel="Delete"
        destructive
        onCancel={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return;
          try {
            await convo.remove(deleting.id);
          } catch (err) {
            setToast(errorMessage(err));
          }
          setDeleting(null);
        }}
      />

      <NotificationPrompt enabled={!!group && !preview} />
    </KeyboardAvoidingView>
  );
}

type RowActions = {
  reply: (m: LocalMessage) => void;
  edit: (m: LocalMessage) => void;
  share: (m: LocalMessage) => void;
  togglePin: (m: LocalMessage, on: boolean) => void;
  block: (who: { id: string; name: string }) => void;
  remove: (m: LocalMessage) => void;
  react: (m: LocalMessage, emoji: string) => void;
  vote: (m: LocalMessage, optionIds: string[]) => void;
  closePoll: (m: LocalMessage) => void;
  pray: (m: LocalMessage, on: boolean) => void;
  removeVerse: (m: LocalMessage) => void;
  retry: (m: LocalMessage) => void;
  openAttachment: (m: LocalMessage, url: string) => void;
};

type ChatRowProps = {
  row: Extract<Row, { kind: "msg" }>;
  groupId: string;
  group: D1GroupDetail | null;
  highlighted: boolean;
  replyTo: LocalMessage | null;
  senderTag: Parameters<typeof MessageBubble>[0]["senderTag"];
  senderIsGroupAdmin: boolean;
  roomy: boolean;
  arriving: boolean;
  read: boolean;
  people: Parameters<typeof MessageBubble>[0]["people"];
  meId: string | undefined;
  actions: RefObject<RowActions | null>;
};

/**
 * One message in the list. Memoised: DestinyAI writing an answer, someone
 * typing, the jump button or a toast all redraw the screen, and without this
 * every bubble on screen redrew with it. Everything a row shows comes in as
 * props, so it redraws exactly when one of them changes; what it does goes
 * through `actions`, which always holds the screen's latest handlers.
 */
const ChatRow = memo(function ChatRow({ row, groupId, group, highlighted, replyTo, senderTag, senderIsGroupAdmin, roomy, arriving, read, people, meId, actions }: ChatRowProps) {
  const { m } = row;
  const run = () => actions.current!;
  const frozen = group?.state === "frozen";
  const archived = group?.state === "archived";
  const canPost = !!group?.canPost && !frozen && !archived;
  // Older cached copies of the group may not have the field yet.
  const isPinned = (group?.pinned ?? []).some((p) => p.id === m.id);
  // What the system press-and-hold menu does for this message.
  const menu: MessageMenuActions = {
    canDelete: m.mine || group?.myRole === "admin" || !!group?.canManage,
    onReact: (emoji) => run().react(m, emoji),
    onReply: canPost ? () => run().reply(m) : null,
    onCopy: () => {
      if (m.body) void Clipboard.setStringAsync(m.body);
    },
    onSelectText: () => router.push({ pathname: "/select-text", params: { groupId, messageId: String(m.id) } }),
    onEdit: canPost && canEditMessage(m) ? () => run().edit(m) : null,
    onShare: m.attachment ? () => run().share(m) : null,
    onForward: m.content?.kind === "poll" || m.content?.kind === "prayer" ? null : () => router.push({ pathname: "/forward", params: { groupId, messageId: String(m.id) } }),
    onInfo: m.mine || group?.canManage ? () => router.push({ pathname: "/message-info", params: { groupId, messageId: String(m.id) } }) : null,
    onRemoveVerse: m.mine && m.verse && m.id > 0 ? () => run().removeVerse(m) : null,
    // An open poll (not one still sending): its author, or a leader or admin, can close it now.
    onClosePoll:
      m.content?.kind === "poll" && m.id > 0 && !m.content.poll.closedAt && canPost && (m.mine || group?.myRole === "admin" || !!group?.canManage)
        ? () => run().closePoll(m)
        : null,
    pin: group?.canManage && !frozen && !archived ? { pinned: isPinned, run: () => run().togglePin(m, !isPinned) } : null,
    onReport: () => router.push({ pathname: "/report", params: { messageId: String(m.id), name: m.sender?.displayName ?? "Former member", at: m.createdAt, body: messageSummary(m) } }),
    onBlock: () => {
      if (m.sender) run().block({ id: m.sender.id, name: m.sender.displayName });
    },
    onDelete: () => run().remove(m),
  };
  return (
    <View style={highlighted ? { backgroundColor: withAlpha(ORANGE, 0.16) } : undefined}>
      <MessageBubble
        row={row}
        replyTo={replyTo}
        senderTag={senderTag}
        senderIsGroupAdmin={senderIsGroupAdmin}
        canReply={canPost}
        roomy={roomy}
        arriving={arriving}
        read={read}
        onReply={() => run().reply(m)}
        menu={menu}
        onOpenAttachment={(url) => run().openAttachment(m, url)}
        people={people}
        meId={meId}
        onToggleReaction={(emoji) => run().react(m, emoji)}
        onVotePoll={(optionIds) => run().vote(m, optionIds)}
        onPray={(on) => run().pray(m, on)}
        onShowPrayed={() => router.push({ pathname: "/group/[id]/prayed", params: { id: groupId, messageId: String(m.id) } })}
        onAnswerPrayer={() => router.push({ pathname: "/group/[id]/prayer-answer", params: { id: groupId, messageId: String(m.id) } })}
        onRetry={() => run().retry(m)}
      />
    </View>
  );
});
