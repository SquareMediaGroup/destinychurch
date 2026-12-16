"use client";

// The Inbox: everything waiting on you, from every section you look after, in
// one list. It is the full-page view of the notification bell (same data,
// lib/useNotifications), with filters by section and a fail state that says
// when the list couldn't be loaded instead of claiming you're all caught up.

import Link from "next/link";
import { useMemo, useState } from "react";
import { relativeTime } from "@/lib/audit";
import { useAdminSession } from "@/lib/useAdminSession";
import { useNotifications, type NotificationItem } from "@/lib/useNotifications";
import {
  EmptyState,
  FilterChips,
  LoadFailed,
  PageHeader,
  TableSkeleton,
  cardClass,
  ghostBtn,
} from "@/components/admin/AdminUI";

/** What each notification section is called in front of a person. */
const SECTION_LABELS: Record<string, string> = {
  destiny_one: "Destiny One",
  store: "Store",
  hr: "HR",
  posts: "Posts",
};

const SECTION_ICONS: Record<string, string> = {
  destiny_one: "forum",
  store: "storefront",
  hr: "badge",
  posts: "article",
};

function sectionLabel(section: string): string {
  return SECTION_LABELS[section] ?? section.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}

export default function InboxPage() {
  const { roles } = useAdminSession();
  const { items, unreadCount, loaded, failed, markRead, markAllRead, refresh } = useNotifications(roles);
  const [filter, setFilter] = useState("unread");

  const options = useMemo(() => {
    const sections = [...new Set(items.map((i) => i.section))];
    return [
      { value: "unread", label: "Unread", count: unreadCount },
      { value: "all", label: "All", count: items.length },
      ...sections.map((s) => ({
        value: s,
        label: sectionLabel(s),
        count: items.filter((i) => i.section === s).length,
      })),
    ];
  }, [items, unreadCount]);

  const shown = items.filter((i) =>
    filter === "unread" ? !i.read : filter === "all" ? true : i.section === filter,
  );

  return (
    <div className="mx-auto max-w-3xl px-6 py-8 md:px-8 md:py-10">
      <PageHeader
        title="Inbox"
        subtitle="Everything waiting on you, from every section you look after."
        action={
          unreadCount > 0 ? (
            <button type="button" className={ghostBtn} onClick={() => void markAllRead()}>
              Mark all as read
            </button>
          ) : undefined
        }
      />

      {!loaded ? (
        <TableSkeleton columns={2} />
      ) : failed && items.length === 0 ? (
        <LoadFailed what="your inbox" onRetry={() => void refresh()} />
      ) : items.length === 0 ? (
        <EmptyState
          icon="inbox"
          title="Nothing here yet"
          hint="New join requests, orders, leave requests and posts to review will show up here as they arrive."
        />
      ) : (
        <>
          <div className="mb-4">
            <FilterChips label="Show" options={options} value={filter} onChange={setFilter} />
          </div>
          {shown.length === 0 ? (
            <EmptyState
              icon="done_all"
              title="All caught up"
              hint="Nothing unread. Choose All to see what's already been dealt with."
            />
          ) : (
            <ul className={`overflow-hidden ${cardClass}`}>
              {shown.map((item) => (
                <InboxRow key={item.id} item={item} onOpen={() => !item.read && void markRead(item.id)} />
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

function InboxRow({ item, onOpen }: { item: NotificationItem; onOpen: () => void }) {
  return (
    <li className="border-black/[0.08] dark:border-white/8 [&+&]:border-t">
      <Link
        href={item.href}
        onClick={onOpen}
        className="flex min-h-[56px] items-center gap-3 px-4 py-2.5 transition hover:bg-black/[0.03] dark:hover:bg-white/5"
      >
        <span
          aria-label={item.read ? undefined : "Unread"}
          role={item.read ? undefined : "img"}
          className={`h-2 w-2 shrink-0 rounded-full ${item.read ? "bg-transparent" : "bg-[#007aff]"}`}
        />
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] bg-[#c2560a]/10 text-[#c2560a] dark:text-[#ff9f5a]">
          <span className="material-symbols-rounded text-[18px]" aria-hidden="true">
            {SECTION_ICONS[item.section] ?? "notifications"}
          </span>
        </span>
        <span className="min-w-0 flex-1">
          <span
            className={`block text-sm ${
              item.read ? "text-[#6e6e73] dark:text-white/60" : "font-semibold text-[#1d1d1f] dark:text-white"
            }`}
          >
            {item.summary}
          </span>
          <span className="block text-xs text-[#6e6e73] dark:text-white/45">
            {sectionLabel(item.section)} · {relativeTime(item.createdAt)}
          </span>
        </span>
        <span className="material-symbols-rounded text-base text-black/25 dark:text-white/25" aria-hidden="true">
          chevron_right
        </span>
      </Link>
    </li>
  );
}
