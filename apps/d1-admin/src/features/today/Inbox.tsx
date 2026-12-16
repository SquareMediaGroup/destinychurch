// Inbox: the website admin's notifications, for the areas this person looks after.

import { useState } from "react";
import { Empty, ErrorNote, Loading, PageHeader, Seg } from "@/components/ui";
import { errorText } from "@/lib/api";
import { inAppPage, openSite } from "@/lib/areas";
import { plural, whenTime } from "@/lib/format";
import { nav } from "@/lib/nav";
import { markAllNoticesRead, markNoticeRead, useNotices, type Notice } from "@/lib/siteData";

const SECTIONS: Record<string, string> = {
  account: "Your account",
  announcements: "Announcements",
  courses: "Courses",
  design: "Design",
  destiny_one: "Destiny One",
  hr: "People and HR",
  posts: "Posts",
  safeguarding: "Safeguarding",
  sermons: "Sermons",
  site: "Website",
  store: "Store",
  training: "Training",
  users: "Users",
};
export const sectionName = (section: string) => SECTIONS[section] ?? "Website";

export function openNotice(n: Notice) {
  // Not being able to mark it read shouldn't stop it opening; the refresh shows it unread again.
  if (!n.read) void markNoticeRead(n.id).catch(() => undefined);
  const page = inAppPage(n.href);
  if (page) nav.openAdmin(page);
  else openSite(n.href);
}

export function Inbox() {
  const notices = useNotices();
  const [tab, setTab] = useState<"unread" | "all">("unread");
  const [error, setError] = useState<string | null>(null);
  const all = notices.data ?? [];
  const unread = all.filter((n) => !n.read);
  const rows = tab === "unread" ? unread : all;

  return (
    <>
      <PageHeader title="Inbox" sub={notices.data ? (unread.length ? `${plural(unread.length, "thing")} you haven't read` : "All caught up") : undefined}>
        {unread.length > 0 && (
          <button
            className="btn"
            onClick={() => {
              setError(null);
              markAllNoticesRead().catch((err: unknown) => setError(errorText(err)));
            }}
          >
            Mark all read
          </button>
        )}
        <Seg label="Show" value={tab} options={[["unread", "Unread"], ["all", "All"]] as const} onChange={setTab} />
      </PageHeader>
      <div className="scroll" style={{ flex: 1, minHeight: 0 }}>
        <div className="page-body">
          <ErrorNote error={error ?? notices.error} />
          {notices.isLoading && <Loading />}
          {rows.length > 0 && (
            <div className="card" style={{ overflow: "hidden" }}>
              {rows.map((n, i) => (
                <button key={n.id} className="row need" onClick={() => openNotice(n)} style={{ width: "100%", borderTop: i === 0 ? 0 : undefined }}>
                  <span role="img" aria-label={n.read ? "Read" : "Unread"} style={{ width: 8, height: 8, borderRadius: 4, flex: "none", background: n.read ? "transparent" : "var(--orange)" }} />
                  <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 1 }}>
                    <span style={{ fontSize: 14, fontWeight: n.read ? 400 : 600 }}>{n.summary}</span>
                    <span className="subtle" style={{ fontSize: 12 }}>{sectionName(n.section)}</span>
                  </span>
                  <span className="subtle" style={{ fontSize: 12, flex: "none" }}>{whenTime(n.createdAt)}</span>
                </button>
              ))}
            </div>
          )}
          {notices.data && rows.length === 0 && <Empty title={tab === "unread" ? "All caught up" : "Nothing yet"} sub="New things from the areas you look after show up here." />}
        </div>
      </div>
    </>
  );
}
