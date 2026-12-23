// The open chat: header, paused banner, messages, composer.

import { useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { MAX_MESSAGE_LENGTH, findMentions, mentionQuery, mentionSuggestions, type D1Message, type Mentionable } from "@destiny/shared";
import { Icon } from "@/components/Icon";
import { ContextMenu, type MenuItem } from "@/components/ContextMenu";
import { EmojiPicker } from "@/components/EmojiPicker";
import type { Point } from "@/components/Floating";
import { Avatar, Empty, Loading } from "@/components/ui";
import { api, errorText } from "@/lib/api";
import { findGroup, flattenMessages, invalidateCommunities, setOpenGroup, castVote, toggleReaction, updateMessages, useCommunities, useGroup, useMessages } from "@/lib/chat";
import { useAssistantStream } from "@/lib/assistantStream";
import { dayLabel, plural, sameDay } from "@/lib/format";
import { lockChat, useChatLocks } from "@/lib/locks";
import { nav, useNav } from "@/lib/nav";
import { openExternal } from "@/lib/native";
import { useReady } from "@/lib/session";
import { AssistantStreaming } from "@/features/chat/AssistantStreaming";
import { MessageRow } from "@/features/chat/MessageRow";
import { ACCEPT, checkFile, uploadAttachment } from "@/features/chat/upload";

const MAX_FILES = 10;

function Composer({
  groupId,
  name,
  replyTo,
  people,
  assistant,
  onCancelReply,
  onReplyLast,
}: {
  groupId: string;
  name: string;
  replyTo: D1Message | null;
  /** The other members of the group, for "@" suggestions. */
  people: Mentionable[];
  /** The chat with DestinyAI: text only, no files, polls or mentions. */
  assistant: boolean;
  onCancelReply: () => void;
  onReplyLast: () => void;
}) {
  const [draft, setDraft] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [emojiAt, setEmojiAt] = useState<Point | null>(null);
  const [plusAt, setPlusAt] = useState<Point | null>(null);
  const [cursor, setCursor] = useState(0);
  const [suggestIndex, setSuggestIndex] = useState(0);
  const [suggestOff, setSuggestOff] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const lastTyping = useRef(0);

  useEffect(() => {
    // "Ask DestinyAI" in the search palette leaves its question here.
    const asked = assistant ? sessionStorage.getItem("d1admin.ask") : null;
    if (asked) sessionStorage.removeItem("d1admin.ask");
    setDraft(asked ?? "");
    setFiles([]);
    setError(null);
  }, [groupId, assistant]);
  useEffect(() => {
    if (replyTo) textRef.current?.focus();
  }, [replyTo]);

  const pick = (list: FileList | File[] | null | undefined) => {
    const picked = [...(list ?? [])];
    if (picked.length === 0) return;
    for (const f of picked) {
      const problem = checkFile(f);
      if (problem) return setError(`${f.name}: ${problem}`);
    }
    if (files.length + picked.length > MAX_FILES) return setError(`You can send up to ${MAX_FILES} files at once.`);
    setError(null);
    setFiles((cur) => [...cur, ...picked]);
  };

  const canSend = (draft.trim().length > 0 || files.length > 0) && !busy;

  // "@Lea" being typed just before the cursor, and who it could be.
  const query = suggestOff || assistant ? null : mentionQuery(draft, cursor);
  const suggestions = query ? mentionSuggestions(query.query, people) : [];
  const showSuggestions = suggestions.length > 0;

  const chooseMention = (p: Mentionable) => {
    if (!query) return;
    const next = `${draft.slice(0, query.start)}@${p.displayName} ${draft.slice(cursor)}`;
    if (next.length > MAX_MESSAGE_LENGTH) return;
    const at = query.start + p.displayName.length + 2;
    setDraft(next);
    setCursor(at);
    setSuggestIndex(0);
    requestAnimationFrame(() => {
      textRef.current?.focus();
      textRef.current?.setSelectionRange(at, at);
    });
  };

  async function send() {
    if (!canSend) return;
    setError(null);
    const text = draft.trim();
    const mentions = text ? findMentions(text, people) : [];
    try {
      if (files.length === 0) {
        setBusy("Sending");
        const sent = await api.send(groupId, { body: text, replyTo: replyTo?.id, mentions: mentions.length ? mentions : undefined });
        updateMessages(groupId, (list) => (list.some((m) => m.id === sent.id) ? list : [...list, sent]));
      } else {
        // One message per file, like WhatsApp: the text (and the reply) go with the first.
        const queue = [...files];
        for (let i = 0; i < queue.length; i++) {
          setBusy(queue.length > 1 ? `Sending ${i + 1} of ${queue.length}` : "Sending");
          const attachmentId = await uploadAttachment(groupId, queue[i]);
          const first = i === 0;
          const sent = await api.send(groupId, {
            body: first && text ? text : undefined,
            replyTo: first ? replyTo?.id : undefined,
            attachmentId,
            mentions: first && mentions.length ? mentions : undefined,
          });
          updateMessages(groupId, (list) => (list.some((m) => m.id === sent.id) ? list : [...list, sent]));
          // Sent files leave the tray one by one, so a failure keeps only what's left.
          setFiles((cur) => cur.slice(1));
          if (first) setDraft("");
        }
      }
      invalidateCommunities();
      setDraft("");
      setFiles([]);
      onCancelReply();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(null);
      textRef.current?.focus();
    }
  }

  /** Puts an emoji where the cursor is, and leaves the cursor after it. */
  const insertEmoji = (emoji: string) => {
    const el = textRef.current;
    const start = el?.selectionStart ?? draft.length;
    const end = el?.selectionEnd ?? draft.length;
    const next = draft.slice(0, start) + emoji + draft.slice(end);
    if (next.length > MAX_MESSAGE_LENGTH) return;
    setDraft(next);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(start + emoji.length, start + emoji.length);
    });
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    pick(e.dataTransfer.files);
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={assistant ? (e) => e.preventDefault() : onDrop}
      style={{ position: "relative" }}
    >
      {showSuggestions && (
        <div role="listbox" aria-label="People to mention" className="glass-pop" style={{ position: "absolute", left: 40, bottom: "calc(100% - 6px)", width: 260, zIndex: 5, borderRadius: 14, padding: 4 }}>
          {suggestions.map((p, i) => (
            <button
              key={p.id}
              role="option"
              aria-selected={i === suggestIndex}
              className="row"
              onMouseDown={(e) => {
                e.preventDefault();
                chooseMention(p);
              }}
              style={{ width: "100%", height: 32, border: 0, borderRadius: 6, background: i === suggestIndex ? "var(--sel)" : "transparent", display: "flex", alignItems: "center", gap: 8, padding: "0 8px", fontSize: 13 }}
            >
              <Avatar name={p.displayName} size={22} />
              <span className="ellipsis">{p.displayName}</span>
            </button>
          ))}
        </div>
      )}
      <div className="glass" style={{ borderRadius: 20, ...(dragging ? { boxShadow: "0 0 0 2px var(--orange)" } : null), display: "flex", flexDirection: "column" }}>
        {replyTo && (
          <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 8px 0 14px" }}>
            <div style={{ width: 3, alignSelf: "stretch", borderRadius: 2, background: "var(--orange)" }} />
            <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: "var(--tint)" }}>Replying to {replyTo.mine ? "yourself" : replyTo.sender?.displayName ?? "a former member"}</span>
              <span className="muted ellipsis" style={{ fontSize: 12 }}>{replyTo.body ?? "File"}</span>
            </div>
            <button className="ib sm" onClick={onCancelReply} aria-label="Cancel reply" style={{ color: "var(--subtle)" }}><Icon name="x" size={13} stroke={2.4} /></button>
          </div>
        )}
        {files.length > 0 && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, padding: "8px 8px 0 12px" }}>
            {files.map((f, i) => (
              <span key={`${f.name}-${i}`} style={{ maxWidth: 220, height: 30, display: "flex", alignItems: "center", gap: 6, padding: "0 4px 0 8px", borderRadius: 8, background: "var(--fill)" }}>
                <Icon name="file" size={14} />
                <span className="ellipsis" style={{ flex: 1, fontSize: 12, fontWeight: 600 }}>{f.name}</span>
                <button className="ib sm" disabled={!!busy} onClick={() => setFiles((cur) => cur.filter((_, j) => j !== i))} aria-label={`Remove ${f.name}`} style={{ width: 22, height: 22, color: "var(--subtle)" }}><Icon name="x" size={11} stroke={2.6} /></button>
              </span>
            ))}
          </div>
        )}
        <div style={{ display: "flex", alignItems: "flex-end", gap: 6, padding: 6 }}>
          {!assistant && (
          <button
            className="ib"
            style={{ width: 32, height: 32 }}
            aria-label="Attach"
            aria-haspopup="menu"
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              setPlusAt({ x: r.left, y: r.top - 90 });
            }}
          >
            <Icon name="plus" size={18} stroke={2} />
          </button>
          )}
          <input ref={fileInput} type="file" multiple accept={ACCEPT} hidden onChange={(e) => { pick(e.target.files); e.target.value = ""; }} />
          <textarea
            ref={textRef}
            aria-label="Message"
            placeholder={assistant ? "Ask DestinyAI" : `Message ${name}`}
            value={draft}
            rows={1}
            maxLength={MAX_MESSAGE_LENGTH}
            onChange={(e) => {
              setDraft(e.target.value);
              setCursor(e.target.selectionStart);
              setSuggestOff(false);
              setSuggestIndex(0);
              if (Date.now() - lastTyping.current > 4000) {
                lastTyping.current = Date.now();
                void api.typing(groupId).catch(() => undefined);
              }
            }}
            onSelect={(e) => setCursor(e.currentTarget.selectionStart)}
            onKeyDown={(e) => {
              if (showSuggestions) {
                if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                  e.preventDefault();
                  setSuggestIndex((i) => (i + (e.key === "ArrowDown" ? 1 : -1) + suggestions.length) % suggestions.length);
                  return;
                }
                if (e.key === "Enter" || e.key === "Tab") {
                  e.preventDefault();
                  chooseMention(suggestions[Math.min(suggestIndex, suggestions.length - 1)]);
                  return;
                }
                if (e.key === "Escape") {
                  e.preventDefault();
                  setSuggestOff(true);
                  return;
                }
              }
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void send();
              } else if (e.key === "Escape" && replyTo) {
                onCancelReply();
              } else if (e.key === "ArrowUp" && draft === "" && !replyTo) {
                // Like most chat apps: Up in an empty box replies to the latest message.
                e.preventDefault();
                onReplyLast();
              }
            }}
            onPaste={(e) => !assistant && pick(e.clipboardData.files)}
            style={{ flex: 1, minWidth: 0, minHeight: 32, maxHeight: 160, border: 0, outline: 0, background: "transparent", fontSize: 14, lineHeight: "20px", padding: "6px 4px", resize: "none", fieldSizing: "content" } as React.CSSProperties}
          />
          <button
            className="ib"
            style={{ width: 32, height: 32 }}
            aria-label="Add an emoji"
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              setEmojiAt({ x: r.right - 296, y: r.top - 240 });
            }}
          >
            <Icon name="smile" size={18} stroke={2} />
          </button>
          <button
            onClick={() => void send()}
            aria-label="Send"
            disabled={!canSend}
            style={{ width: 32, height: 32, border: 0, borderRadius: 16, background: canSend ? "var(--orange)" : "var(--fill2)", color: canSend ? "var(--on-orange)" : "var(--subtle)", display: "flex", alignItems: "center", justifyContent: "center", flex: "none", opacity: 1 }}
          >
            <Icon name="send" size={16} stroke={2.4} />
          </button>
        </div>
      </div>
      {emojiAt && <EmojiPicker at={emojiAt} onPick={insertEmoji} onClose={() => { setEmojiAt(null); textRef.current?.focus(); }} />}
      {plusAt && (
        <ContextMenu
          at={plusAt}
          items={[
            { label: "Photos or PDFs", icon: "file", onSelect: () => fileInput.current?.click() },
            { label: "Poll", icon: "people", onSelect: () => nav.openSheet({ kind: "poll", groupId }) },
          ]}
          onClose={() => setPlusAt(null)}
        />
      )}
      {error ? (
        <div className="error" role="alert" style={{ padding: "6px 4px 0" }}>{error}</div>
      ) : (
        <div className="subtle" style={{ padding: "6px 4px 0", fontSize: 11 }}>
          {busy ? `${busy}…` : assistant ? "Return to send, Shift-Return for a new line. DestinyAI is in beta and can make mistakes." : "Return to send, Shift-Return for a new line. Drop photos or PDFs to attach them, @ to mention someone. Chats aren't end-to-end encrypted, so the safeguarding team can review them if a concern is raised."}
        </div>
      )}
    </div>
  );
}

export function Conversation({ groupId }: { groupId: string }) {
  const { infoOpen } = useNav();
  const locked = useChatLocks().locked(groupId);
  const communities = useCommunities();
  const found = findGroup(communities.data, groupId);
  const group = useGroup(groupId);
  const messages = useMessages(groupId);
  const liveAnswer = useAssistantStream(groupId);
  const { me } = useReady();
  const list = useMemo(() => flattenMessages(messages.data), [messages.data]);
  const [replyTo, setReplyTo] = useState<D1Message | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ m: D1Message; at: Point } | null>(null);
  const [picker, setPicker] = useState<{ m: D1Message; at: Point } | null>(null);
  const scroller = useRef<HTMLDivElement>(null);

  const g = group.data ?? found?.group;
  const detail = group.data;
  const everyone = useMemo<Mentionable[]>(() => (detail?.members ?? []).map((m) => ({ id: m.id, displayName: m.displayName })), [detail]);
  const others = useMemo(() => everyone.filter((p) => p.id !== me.id), [everyone, me.id]);
  const admins = useMemo(() => new Set((detail?.members ?? []).filter((m) => m.role === "admin").map((m) => m.id)), [detail]);

  useEffect(() => {
    setOpenGroup(groupId);
    setReplyTo(null);
    setActionError(null);
    setMenu(null);
    setPicker(null);
    return () => setOpenGroup(null);
  }, [groupId]);

  // Read up to the newest message while it's on screen.
  const newest = list.length ? list[list.length - 1].id : null;
  useEffect(() => {
    if (newest && document.hasFocus()) void api.markRead(groupId, newest).catch(() => undefined);
  }, [groupId, newest]);

  if (!g) return group.isLoading || communities.isLoading ? <Loading /> : <Empty title="Group not found" sub="You may have left it." />;

  const isAnn = g.kind === "announcements";
  const frozen = g.state === "frozen";
  const canManage = !!detail?.canManage;
  const canPost = detail ? detail.canPost : !frozen && !isAnn;
  const isAssistant = g.kind === "assistant";
  const sub = isAssistant ? "Beta · Ask about Destiny" : [found?.community.name, g.link?.name ?? g.department, detail ? plural(detail.members.length, "member") : null].filter(Boolean).join(" · ");

  const run = async (fn: () => Promise<unknown>) => {
    setActionError(null);
    try {
      await fn();
    } catch (err) {
      setActionError(errorText(err));
    }
  };

  const menuItems = (m: D1Message): MenuItem[] => {
    const items: MenuItem[] = [{ label: "Reply", icon: "reply", onSelect: () => setReplyTo(m) }];
    if (m.body) {
      const body = m.body;
      items.push({ label: "Copy text", icon: "copy", onSelect: () => void navigator.clipboard.writeText(window.getSelection()?.toString() || body).catch(() => undefined) });
    }
    if (!m.deleted && m.content?.kind !== "poll" && (m.body || m.attachment)) {
      items.push({ label: "Forward", icon: "arrowUpRight", onSelect: () => nav.openSheet({ kind: "forward", messageId: m.id, groupId }) });
    }
    if (m.attachment?.url) {
      const url = m.attachment.url;
      items.push({ label: m.attachment.mimeType.startsWith("image/") ? "Open photo" : "Open file", icon: "arrowUpRight", onSelect: () => void openExternal(url) });
    }
    if (!m.mine) {
      items.push({ label: "Report", icon: "flag", onSelect: () => nav.openSheet({ kind: "report", messageId: m.id, sender: m.sender?.displayName ?? "Former member", body: m.body ?? "File" }) });
    }
    if (m.mine || canManage) items.push({ label: "Delete", icon: "trash", danger: true, onSelect: () => nav.openSheet({ kind: "delete", messageId: m.id, groupId }) });
    return items;
  };

  return (
    <>
      <header className="page-header drag" data-tauri-drag-region style={{ gap: 12, padding: "0 12px 0 20px" }}>
        <Avatar name={g.name} size={30} square ann={isAnn} url={g.iconUrl} />
        <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
          <h1 className="ellipsis">{isAnn && found ? `${found.community.name} Announcements` : g.name}</h1>
          <span className="sub ellipsis">{sub}</span>
        </div>
        {g.muted && <span className="subtle" style={{ fontSize: 12, padding: "0 6px" }}>Muted</span>}
        <button className="ib" onClick={() => lockChat(groupId)} aria-label={locked ? "Lock now" : "Lock this chat"} title={locked ? "Lock now" : "Lock this chat with Touch ID"}>
          <Icon name={locked ? "unlock" : "lock"} size={17} />
        </button>
        {!isAssistant && (
          <button className="ib" onClick={nav.toggleInfo} aria-label="Group info" aria-pressed={infoOpen} style={{ background: infoOpen ? "var(--fill2)" : "transparent" }}>
            <Icon name="sidebar" size={18} />
          </button>
        )}
      </header>

      {frozen && (
        <div style={{ flex: "none", display: "flex", alignItems: "center", gap: 12, padding: "10px 20px", background: "var(--accent-soft)", borderBottom: "0.5px solid var(--sep)" }}>
          <Icon name="pause" size={18} stroke={2} color="var(--tint)" />
          <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 1 }}>
            <span style={{ fontSize: 13, fontWeight: 600 }}>This group is paused</span>
            <span className="muted" style={{ fontSize: 12 }}>{g.frozenReason ?? "It needs at least 3 people including 2 adults."}</span>
          </div>
          {canManage && <button className="btn dark" onClick={() => nav.openSheet({ kind: "addPeople", groupId })}>Add an adult</button>}
        </div>
      )}

      <div
        ref={scroller}
        className="scroll"
        style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column-reverse" }}
        onScroll={(e) => {
          const el = e.currentTarget;
          // column-reverse: the top of the history is the most negative scrollTop.
          if (el.scrollHeight + el.scrollTop - el.clientHeight < 200 && messages.hasNextPage && !messages.isFetchingNextPage) void messages.fetchNextPage();
        }}
      >
        <div style={{ width: "100%", maxWidth: 820, margin: "0 auto", padding: "16px 24px 20px", display: "flex", flexDirection: "column" }}>
          {messages.isFetchingNextPage && <div className="subtle" style={{ textAlign: "center", fontSize: 12, padding: 8 }}>Loading older messages…</div>}
          {messages.isLoading && <Loading what="Loading messages" />}
          {messages.error && <div className="error" style={{ textAlign: "center" }}>Couldn't load messages. {errorText(messages.error)}</div>}
          {!messages.isLoading && list.length === 0 && !messages.error && <Empty title="No messages yet" sub={isAssistant ? "Ask DestinyAI about services, events, groups or anything at Destiny." : "Say hello."} />}
          {list.map((m, i) => {
            const prev = list[i - 1];
            const newDay = !prev || !sameDay(prev.createdAt, m.createdAt);
            const first = newDay || !prev || prev.deleted !== m.deleted || prev.mine !== m.mine || prev.sender?.id !== m.sender?.id;
            return (
              <div key={m.id}>
                {newDay && (
                  <div style={{ padding: "16px 0 6px", textAlign: "center" }}>
                    <span className="subtle" style={{ fontSize: 11, fontWeight: 600, background: "var(--fill)", padding: "3px 10px", borderRadius: 10 }}>{dayLabel(m.createdAt)}</span>
                  </div>
                )}
                <MessageRow
                  m={m}
                  first={first}
                  replyTo={m.replyTo ? list.find((x) => x.id === m.replyTo) ?? null : null}
                  senderIsAdmin={!!m.sender && admins.has(m.sender.id)}
                  canDelete={m.mine || canManage}
                  onReact={(e) => void run(() => toggleReaction(m, e))}
                  onReply={() => setReplyTo(m)}
                  onReport={() => nav.openSheet({ kind: "report", messageId: m.id, sender: m.sender?.displayName ?? "Former member", body: m.body ?? "File" })}
                  onDelete={() => nav.openSheet({ kind: "delete", messageId: m.id, groupId })}
                  people={everyone}
                  onVote={(ids) => void run(() => castVote(m, ids))}
                  onContextMenu={(at) => setMenu({ m, at })}
                  onMoreReactions={(at) => setPicker({ m, at })}
                />
              </div>
            );
          })}
          {isAssistant && liveAnswer && (liveAnswer.label || liveAnswer.text) && <AssistantStreaming label={liveAnswer.label} text={liveAnswer.text} />}
        </div>
      </div>

      <div style={{ flex: "none", padding: "0 24px 18px" }}>
        <div style={{ maxWidth: 772, margin: "0 auto" }}>
          {actionError && <div className="error" role="alert" style={{ paddingBottom: 6 }}>{actionError}</div>}
          {canPost ? (
            <Composer
              groupId={groupId}
              name={g.name}
              replyTo={replyTo}
              people={isAssistant ? [] : others}
              assistant={isAssistant}
              onCancelReply={() => setReplyTo(null)}
              onReplyLast={() => {
                const last = [...list].reverse().find((x) => !x.deleted);
                if (last) setReplyTo(last);
              }}
            />
          ) : (
            <div style={{ height: 44, borderRadius: 12, background: "var(--fill)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, color: "var(--subtle)" }}>
              {frozen ? "You can read this group, but no one can post until it reopens" : isAnn ? "Only admins can post here" : "You can't post here"}
            </div>
          )}
        </div>
      </div>

      {menu && (
        <ContextMenu
          at={menu.at}
          items={menuItems(menu.m)}
          onReact={(e) => void run(() => toggleReaction(menu.m, e))}
          onMoreReactions={(at) => {
            setPicker({ m: menu.m, at });
            setMenu(null);
          }}
          onClose={() => setMenu(null)}
        />
      )}
      {picker && <EmojiPicker at={picker.at} label="Choose a reaction" onPick={(e) => void run(() => toggleReaction(picker.m, e))} onClose={() => setPicker(null)} />}
    </>
  );
}

export function NoChat() {
  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column" }}>
      <header className="page-header drag" data-tauri-drag-region />
      <Empty title="Pick a group" sub="Choose a chat from the sidebar." />
    </div>
  );
}
