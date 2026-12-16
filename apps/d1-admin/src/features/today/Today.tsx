// Today: what needs this person, from every area they look after, then the
// week, unread chats and the next church event.

import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/Icon";
import { HealthLight } from "@/components/AreaSidebar";
import { Avatar, PageHeader } from "@/components/ui";
import { openNotice, sectionName } from "@/features/today/Inbox";
import { openSite, placeFor, recent } from "@/lib/areas";
import { allGroups, useCommunities } from "@/lib/chat";
import { clockTime, dayText, londonDay, plural, shortTime, weekDays } from "@/lib/format";
import { useChatLocks } from "@/lib/locks";
import { nav } from "@/lib/nav";
import { useReady } from "@/lib/session";
import { useNotices, useWeek } from "@/lib/siteData";
import { useWaiting } from "@/lib/waiting";

interface Need {
  key: string;
  icon: IconName;
  urgent?: boolean;
  title: string;
  sub: string;
  action: string;
  open: () => void;
}

/** Unread notices listed here before "See them all". */
const MAX_NOTICES = 4;

function Heading({ children, action }: { children: ReactNode; action?: { label: string; open: () => void } }) {
  return (
    <div style={{ display: "flex", alignItems: "center", minHeight: 30 }}>
      <h3 style={{ flex: 1, fontSize: 15, fontWeight: 700 }}>{children}</h3>
      {action && <button className="btn ghost" onClick={action.open}>{action.label}</button>}
    </div>
  );
}

export function Today() {
  const { chat, roles } = useReady();
  const waiting = useWaiting();
  const locks = useChatLocks();
  const notices = useNotices();
  const communities = useCommunities();
  const days = weekDays();
  const now = new Date();
  const today = londonDay(now);
  const week = useWeek(days);

  // Reports, requests and orders have their own line below, so their notices aren't repeated.
  const counted = (href: string) => {
    const place = placeFor(href);
    if (place?.kind === "d1") return (place.page === "reports" && waiting.reports > 0) || (place.page === "requests" && waiting.requests > 0);
    return (place?.path === "/admin/store/orders" && waiting.orders > 0) || (place?.path === "/admin/design" && waiting.unclaimed > 0) || (place?.path === "/admin/hr/leave" && waiting.leave > 0);
  };
  const unreadNotices = (notices.data ?? []).filter((n) => !n.read && !counted(n.href));
  const needs: Need[] = [];
  if (waiting.reports) needs.push({ key: "reports", icon: "flag", urgent: true, title: `${plural(waiting.reports, "report")} to review`, sub: "Safeguarding", action: "Review", open: () => nav.openAdmin("reports") });
  for (const g of waiting.paused) needs.push({ key: `paused-${g.id}`, icon: "pause", title: `${g.name} is paused`, sub: "Needs another adult", action: "Review", open: () => nav.openAdmin("paused") });
  if (waiting.requests) needs.push({ key: "requests", icon: "personAdd", title: `${plural(waiting.requests, "person", "people")} asked to join Destiny One`, sub: "Access requests", action: "Answer", open: () => nav.openAdmin("requests") });
  if (waiting.orders) needs.push({ key: "orders", icon: "truck", title: `${plural(waiting.orders, "order")} to send`, sub: "Store. Paid, not sent yet", action: "Open orders", open: () => openSite("/admin/store/orders") });
  if (waiting.unclaimed) needs.push({ key: "design", icon: "pencil", title: `${plural(waiting.unclaimed, "design ticket needs", "design tickets need")} someone`, sub: "Design. Nobody has claimed them yet", action: "Open", open: () => openSite("/admin/design") });
  if (waiting.leave) needs.push({ key: "leave", icon: "calendar", title: `${plural(waiting.leave, "leave request")} to answer`, sub: "People and HR", action: "Answer", open: () => openSite("/admin/hr/leave") });
  if (waiting.lowStock.length) needs.push({ key: "stock", icon: "box", title: `${plural(waiting.lowStock.length, "product is", "products are")} running low`, sub: waiting.lowStock.map((p) => `${p.name} (${p.units})`).join(", "), action: "Open products", open: () => openSite("/admin/store") });
  for (const i of week.items) {
    if (i.kind !== "site" || i.inactive || i.day !== today || new Date(i.at) < now) continue;
    needs.push({ key: i.key, icon: "globe", title: `${i.detail} at ${clockTime(i.at)}`, sub: i.title, action: "Check it", open: () => openSite(i.href) });
  }
  for (const n of unreadNotices.slice(0, MAX_NOTICES)) needs.push({ key: `notice-${n.id}`, icon: "inbox", title: n.summary, sub: `${sectionName(n.section)}. ${shortTime(n.createdAt)}`, action: "Open", open: () => openNotice(n) });

  const unread = allGroups(communities.data)
    .filter((g) => g.unreadCount > 0 && !g.muted && !g.archived)
    .sort((a, b) => (b.lastMessage?.id ?? 0) - (a.lastMessage?.id ?? 0));
  const failed = [...new Set([...waiting.failed, ...week.failed])];
  const next = week.nextEvent;
  const lately = recent(roles);
  const moreNotices = unreadNotices.length - MAX_NOTICES;

  return (
    <>
      <PageHeader title="Today">
        <button className="search" style={{ flex: "0 1 260px" }} onClick={() => nav.openSheet({ kind: "palette" })}><Icon name="search" size={14} /><span>Search or ask</span></button>
      </PageHeader>
      <div className="scroll" style={{ flex: 1, minHeight: 0 }}>
        <div className="today">
          <div style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 24 }}>
            <div>
              <h2 style={{ fontSize: 30, lineHeight: "36px", fontWeight: 700, letterSpacing: -0.5 }}>{dayText(today, { weekday: "long", day: "numeric", month: "long" })}</h2>
              <p className="muted" style={{ fontSize: 15, marginTop: 4 }}>
                {waiting.loading ? "Checking what needs you…" : needs.length ? `${plural(needs.length, "thing needs", "things need")} you.` : failed.length ? "Some things couldn't be checked." : "Nothing needs you right now."}
              </p>
              {failed.length > 0 && <p className="error" role="alert" style={{ marginTop: 6 }}>Couldn't load {failed.join(", ")}.</p>}
            </div>

            {needs.length > 0 && (
              <section className="card" aria-label="Needs you" style={{ overflow: "hidden" }}>
                <h3 style={{ fontSize: 15, fontWeight: 700, padding: "13px 14px" }}>Needs you</h3>
                {needs.map((n) => (
                  <div key={n.key} className="need">
                    <span className={`need-icon${n.urgent ? " urgent" : ""}`}><Icon name={n.icon} /></span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 600 }}>{n.title}</div>
                      <div className="subtle ellipsis" style={{ fontSize: 12 }}>{n.sub}</div>
                    </div>
                    <button className="btn" onClick={n.open} aria-label={`${n.action}: ${n.title}`}>{n.action}</button>
                  </div>
                ))}
                {moreNotices > 0 && (
                  <div className="need"><button className="btn ghost" onClick={() => nav.openToday("inbox")}>{moreNotices} more in your inbox</button></div>
                )}
              </section>
            )}

            <section aria-label="This week" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <Heading action={{ label: "Open schedule", open: () => nav.openToday("schedule") }}>This week</Heading>
              <div className="card week">
                {days.map((day) => {
                  const items = week.items.filter((i) => i.day === day && !i.inactive);
                  return (
                    <div key={day} style={{ minHeight: 124, padding: 10, display: "flex", flexDirection: "column", gap: 6, background: day === today ? "var(--accent-soft)" : undefined }}>
                      <span style={{ fontSize: 12, fontWeight: day === today ? 700 : 500, color: day === today ? "var(--tint)" : "var(--subtle)" }}>{dayText(day, { weekday: "short", day: "numeric" })}</span>
                      {items.slice(0, 3).map((i) => (
                        <span key={i.key} style={{ fontSize: 12, lineHeight: "15px", fontWeight: 600, overflowWrap: "anywhere" }}>
                          {i.kind === "site" ? i.detail : i.title}
                          <br />
                          <span className="muted" style={{ fontWeight: 400 }}>{clockTime(i.at)}</span>
                        </span>
                      ))}
                      {items.length > 3 && <span className="subtle" style={{ fontSize: 12 }}>{items.length - 3} more</span>}
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          <aside style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 22 }}>
            {next && (
              <section aria-label="Next event" style={{ borderRadius: 16, background: "#0e1013", color: "#fff", padding: 18, display: "flex", flexDirection: "column", gap: 14, border: "0.5px solid var(--sep)" }}>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 600, color: "#f79a4e" }}>Next event</div>
                  <div style={{ fontSize: 20, lineHeight: "25px", fontWeight: 700, marginTop: 4 }}>{next.name}</div>
                  <div style={{ color: "rgba(255,255,255,0.75)", marginTop: 3 }}>
                    {dayText(londonDay(new Date(next.startsAt)), { weekday: "long", day: "numeric", month: "long" })}, {clockTime(next.startsAt)}
                    {next.location ? `. ${next.location}` : ""}
                  </div>
                </div>
                <div><button className="btn primary" onClick={() => openSite(next.webUrl)}>View event</button></div>
              </section>
            )}
            {chat && (
              <section aria-label="Unread messages">
                <Heading action={{ label: "All messages", open: nav.openMessages }}>Unread</Heading>
                {unread.slice(0, 6).map((g) => (
                  <button key={g.id} className="row" onClick={() => nav.openGroup(g.id)} style={{ width: "100%", display: "flex", alignItems: "center", gap: 10, padding: 8, borderRadius: 10, fontSize: 13 }}>
                    <Avatar name={g.name} size={34} square ann={g.kind === "announcements"} />
                    <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
                      <strong className="ellipsis" style={{ fontWeight: 600 }}>{g.name}</strong>
                      <span className="muted ellipsis" style={{ fontSize: 12 }}>
                        {locks.hidden(g.id) ? "Locked" : <>
                        {g.lastMessage?.senderName ? `${g.lastMessage.senderName.split(" ")[0]}: ` : ""}
                        {g.lastMessage?.deleted ? "Message deleted" : g.lastMessage?.preview ?? "New message"}
                        </>}
                      </span>
                    </span>
                    <span className="badge">{g.unreadCount}</span>
                  </button>
                ))}
                {communities.data && unread.length === 0 && <p className="subtle" style={{ fontSize: 13 }}>No unread messages.</p>}
              </section>
            )}
            {lately.length > 0 && (
              <section aria-label="Where you left off">
                <Heading>Where you left off</Heading>
                {lately.map((r) => (
                  <button key={r.path} className="row" onClick={() => openSite(r.path)} style={{ width: "100%", display: "flex", alignItems: "center", gap: 10, padding: 8, borderRadius: 10 }}>
                    <span className="need-icon"><Icon name={r.icon} /></span>
                    <span style={{ fontWeight: 600 }}>{r.label}</span>
                  </button>
                ))}
              </section>
            )}
            <HealthLight />
          </aside>
        </div>
      </div>
    </>
  );
}
