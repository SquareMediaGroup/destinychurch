// The Messages sidebar: search, filters, then each community and its groups.

import { useState } from "react";
import type { D1GroupSummary } from "@destiny/shared";
import { Icon } from "@/components/Icon";
import { Avatar } from "@/components/ui";
import { sortGroups, useAssistant, useCommunities } from "@/lib/chat";
import { shortTime } from "@/lib/format";
import { useChatLocks } from "@/lib/locks";
import { nav, useNav } from "@/lib/nav";
import { useReady } from "@/lib/session";

type Filter = "All" | "Unread" | "Announcements";

function GroupRow({ g, current }: { g: D1GroupSummary; current: boolean }) {
  const frozen = g.state === "frozen";
  const unread = g.unreadCount > 0;
  const last = g.lastMessage;
  const locks = useChatLocks();
  const hidden = locks.hidden(g.id);
  const line = hidden ? "Locked" : !last ? "No messages yet" : last.deleted ? "Message deleted" : last.preview ?? (last.hasAttachment ? "File" : "");
  return (
    <button
      className="row"
      onClick={() => nav.openGroup(g.id)}
      aria-current={current ? "page" : undefined}
      style={{ width: "100%", borderRadius: 12, background: "transparent", display: "flex", alignItems: "center", gap: 11, padding: "8px 10px" }}
    >
      <Avatar name={g.name} size={36} square ann={g.kind === "announcements"} url={g.iconUrl} />
      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 6 }}>
          <span className="ellipsis" style={{ flex: 1, fontSize: 13, fontWeight: unread ? 700 : 500 }}>{g.name}</span>
          <span style={{ fontSize: 11, color: unread ? "var(--tint)" : "var(--subtle)", flex: "none" }}>{shortTime(last?.createdAt)}</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          {frozen ? (
            <span className="ellipsis" style={{ flex: 1, fontSize: 12, fontWeight: 600, color: "var(--tint)" }}>Paused · needs another adult</span>
          ) : (
            <span className="ellipsis" style={{ flex: 1, fontSize: 12, color: "var(--muted)", fontStyle: last?.deleted ? "italic" : "normal" }}>
              {last?.senderName && !hidden ? `${last.senderName.split(" ")[0]}: ` : ""}
              {line}
            </span>
          )}
          {locks.locked(g.id) && <Icon name={hidden ? "lock" : "unlock"} size={13} stroke={2} label={hidden ? "Locked" : "Unlocked for now"} color="var(--subtle)" />}
          {g.muted && <Icon name="bellOff" size={13} stroke={2} label="Muted" color="var(--subtle)" />}
          {unread && <span className="badge">{g.unreadCount}</span>}
        </div>
      </div>
    </button>
  );
}

export function Sidebar() {
  const { leader } = useReady();
  const { view, query } = useNav();
  const communities = useCommunities();
  const assistant = useAssistant();
  const [filter, setFilter] = useState<Filter>("All");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  return (
    <nav aria-label="Groups" className="side" style={{ width: 280, flex: "none", display: "flex", flexDirection: "column", minHeight: 0 }}>
      <div className="drag" data-tauri-drag-region style={{ height: 52, flex: "none", display: "flex", alignItems: "center", padding: "0 12px 0 18px" }}>
        <h2 style={{ flex: 1, fontSize: 15, fontWeight: 700 }}>Messages</h2>
        {leader && (
          <button className="ib" onClick={() => nav.openSheet({ kind: "newGroup" })} aria-label="New group">
            <Icon name="compose" size={18} />
          </button>
        )}
      </div>

      <div style={{ padding: "0 14px 12px", display: "flex", flexDirection: "column", gap: 10 }}>
        <label style={{ height: 36, borderRadius: 12, background: "var(--tfill)", boxShadow: "inset 0 0 0 0.5px var(--glass-line)", display: "flex", alignItems: "center", gap: 8, padding: "0 12px", color: "var(--subtle)" }}>
          <Icon name="search" size={15} stroke={2} />
          <input
            id="sidebar-search"
            aria-label="Search messages and groups"
            placeholder="Search"
            value={query}
            onChange={(e) => nav.setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") nav.setQuery("");
            }}
            style={{ flex: 1, minWidth: 0, border: 0, outline: 0, background: "transparent", fontSize: 14, padding: 0 }}
          />
          {query && (
            <button onClick={() => nav.setQuery("")} aria-label="Clear search" style={{ width: 18, height: 18, border: 0, borderRadius: 9, background: "var(--subtle)", color: "var(--side)", display: "flex", alignItems: "center", justifyContent: "center", padding: 0 }}>
              <Icon name="x" size={10} stroke={3.2} />
            </button>
          )}
        </label>
        <div role="group" aria-label="Filter" style={{ display: "flex", gap: 6 }}>
          {(["All", "Unread", "Announcements"] as Filter[]).map((f) => (
            <button key={f} className="chip" aria-pressed={filter === f} onClick={() => setFilter(f)}>{f}</button>
          ))}
        </div>
      </div>

      <div className="scroll" style={{ flex: 1, minHeight: 0, padding: "0 10px 12px" }}>
        {assistant.data && filter === "All" && (
          <div style={{ paddingTop: 4 }}>
            <GroupRow g={assistant.data} current={view.kind === "chat" && view.groupId === assistant.data.id && !query} />
          </div>
        )}

        {communities.isLoading && <div className="subtle" style={{ padding: "12px 10px", fontSize: 12 }}>Loading groups…</div>}
        {communities.error && <div className="error" style={{ padding: "12px 10px" }}>Couldn't load your groups.</div>}

        {(communities.data ?? []).map((c) => {
          let groups = c.groups.filter((g) => !g.archived);
          if (filter === "Unread") groups = groups.filter((g) => g.unreadCount > 0);
          if (filter === "Announcements") groups = groups.filter((g) => g.kind === "announcements");
          groups = sortGroups(groups);
          const isCollapsed = !!collapsed[c.id];
          const unreadTotal = c.groups.reduce((n, g) => n + g.unreadCount, 0);
          return (
            <div key={c.id} style={{ paddingTop: 8 }}>
              <button
                onClick={() => setCollapsed((s) => ({ ...s, [c.id]: !s[c.id] }))}
                aria-expanded={!isCollapsed}
                style={{ width: "100%", height: 28, border: 0, background: "transparent", display: "flex", alignItems: "center", gap: 4, padding: "0 8px", color: "var(--subtle)" }}
              >
                <span className="label-caps" style={{ flex: 1, textAlign: "left" }}>{c.name}</span>
                {isCollapsed && unreadTotal > 0 && <span className="badge">{unreadTotal}</span>}
                <span style={{ display: "flex", transform: isCollapsed ? "rotate(-90deg)" : "none" }}><Icon name="chevronDown" size={13} stroke={2.4} /></span>
              </button>
              {!isCollapsed && (
                <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                  {groups.map((g) => (
                    <GroupRow key={g.id} g={g} current={view.kind === "chat" && view.groupId === g.id && !query} />
                  ))}
                  {groups.length === 0 && <div className="subtle" style={{ padding: "6px 10px 8px", fontSize: 12 }}>Nothing here.</div>}
                </div>
              )}
            </div>
          );
        })}
      </div>

    </nav>
  );
}
