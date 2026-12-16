// The window: sign-in screens, or the three-pane app from the design
// (the rail of areas, the area's sidebar, the page, group info).

import { useEffect, type ReactElement } from "react";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { AreaSidebar } from "@/components/AreaSidebar";
import { LockGate } from "@/components/LockGate";
import { Rail } from "@/components/Rail";
import { Sidebar } from "@/components/Sidebar";
import { Empty, PageHeader } from "@/components/ui";
import { useLive } from "@/lib/live";
import { useAssistant } from "@/lib/chat";
import { useShortcuts } from "@/lib/shortcuts";
import { justLocked, removeChatLock, unlockChat, unlockSafeguarding, useChatLocks, useRelock, useSafeguardingHidden } from "@/lib/locks";
import { can, remember, roleFor } from "@/lib/areas";
import { useNav, type AdminPage, type TodayPage } from "@/lib/nav";
import { setWindowTheme } from "@/lib/native";
import { usePrefs } from "@/lib/prefs";
import { useReady, useSession } from "@/lib/session";
import { AppSettings } from "@/features/admin/AppSettings";
import { Audit } from "@/features/admin/Audit";
import { Communities } from "@/features/admin/Communities";
import { Feedback } from "@/features/admin/Feedback";
import { Invites } from "@/features/admin/Invites";
import { Paused } from "@/features/admin/Paused";
import { People } from "@/features/admin/People";
import { Reports } from "@/features/admin/Reports";
import { Requests } from "@/features/admin/Requests";
import { TwoFactor } from "@/features/auth/TwoFactor";
import { NotAllowed } from "@/features/auth/NotAllowed";
import { SignIn } from "@/features/auth/SignIn";
import { Conversation, NoChat } from "@/features/chat/Conversation";
import { Inspector } from "@/features/chat/Inspector";
import { SearchResults } from "@/features/chat/SearchResults";
import { SITE_PAGE } from "@/features/site/pages";
import { Inbox } from "@/features/today/Inbox";
import { Schedule } from "@/features/today/Schedule";
import { Today } from "@/features/today/Today";
import { Sheets } from "@/features/sheets/Sheets";

const PAGES: Record<Exclude<AdminPage, "home">, { el: () => ReactElement; role: "safeguarding" | "d1" }> = {
  reports: { el: Reports, role: "safeguarding" },
  paused: { el: Paused, role: "safeguarding" },
  audit: { el: Audit, role: "safeguarding" },
  requests: { el: Requests, role: "d1" },
  people: { el: People, role: "d1" },
  invites: { el: Invites, role: "d1" },
  communities: { el: Communities, role: "d1" },
  feedback: { el: Feedback, role: "d1" },
  settings: { el: AppSettings, role: "d1" },
};

function AdminHome() {
  return (
    <>
      <PageHeader title="Admin" sub="Keeping people safe and access right" />
      <Empty title="Choose a page" sub="Pick one from the sidebar." />
    </>
  );
}

function LockedChat({ groupId }: { groupId: string }) {
  return (
    <>
      <header className="page-header drag" data-tauri-drag-region />
      <LockGate title="This chat is locked" text="Use Touch ID or your Mac's password to open it." onUnlock={() => unlockChat(groupId)} ask={!justLocked(groupId)}>
        <button className="btn" onClick={() => void removeChatLock(groupId)}>Remove lock</button>
      </LockGate>
    </>
  );
}

const TODAY: Record<TodayPage, () => ReactElement> = { today: Today, inbox: Inbox, schedule: Schedule };

function Shell() {
  useLive();
  useRelock();
  const locks = useChatLocks();
  const safeguardingHidden = useSafeguardingHidden();
  const { roles, leader } = useReady();
  useShortcuts(leader);
  const assistant = useAssistant();
  const { view, query, infoOpen, sheet } = useNav();
  const searching = query.trim().length > 0;
  const path = view.kind === "site" ? view.path : null;
  useEffect(() => {
    if (path) remember(path);
  }, [path]);

  let main: ReactElement;
  if (searching) main = <SearchResults query={query} />;
  else if (view.kind === "admin" && view.page === "home") main = <AdminHome />;
  else if (view.kind === "admin") {
    const page = PAGES[view.page as Exclude<AdminPage, "home">];
    const allowed = page.role === "safeguarding" ? roles.safeguardingAdmin : roles.destinyOneAdmin;
    const Page = page.el;
    // Reports and the log hold reported messages and names.
    const hidden = safeguardingHidden && (view.page === "reports" || view.page === "audit");
    main = allowed && hidden ? (
      <LockGate title="Safeguarding is locked" text="Use Touch ID or your Mac's password to open it." onUnlock={unlockSafeguarding} />
    ) : allowed ? <Page /> : <Empty title="Not available" sub="Your role doesn't include this page." />;
  } else if (view.kind === "today") {
    const Page = TODAY[view.page];
    main = <Page />;
  } else if (view.kind === "site") {
    const Page = can(roles, roleFor(view.path)) ? SITE_PAGE[view.path] : undefined;
    main = Page ? <Page key={`${view.path}:${view.id ?? ""}`} id={view.id} /> : <Empty title="Not available" sub="Your role doesn't include this page." />;
  } else if (view.groupId && locks.hidden(view.groupId)) main = <LockedChat key={view.groupId} groupId={view.groupId} />;
  else if (view.groupId) main = <Conversation key={view.groupId} groupId={view.groupId} />;
  else main = <NoChat />;

  return (
    <div style={{ display: "flex", height: "100%", overflow: "hidden" }}>
      <Rail />
      {view.kind === "chat" ? <Sidebar /> : <AreaSidebar view={view} />}
      <div className="panel">
        <main style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", minHeight: 0 }}>
          <ErrorBoundary resetKey={searching ? `search:${query}` : JSON.stringify(view)}>{main}</ErrorBoundary>
        </main>
        {!searching && view.kind === "chat" && view.groupId && infoOpen && !locks.hidden(view.groupId) && view.groupId !== assistant.data?.id && <Inspector key={view.groupId} groupId={view.groupId} />}
      </div>
      <ErrorBoundary resetKey={sheet?.kind ?? ""}><Sheets /></ErrorBoundary>
    </div>
  );
}

export function App() {
  const { state } = useSession();
  const { theme } = usePrefs();
  useEffect(() => {
    if (theme === "system") document.documentElement.removeAttribute("data-theme");
    else document.documentElement.setAttribute("data-theme", theme);
    // The window's glass is drawn by macOS, so tell the window too, or a dark
    // page would sit on light glass when the Mac is in light mode.
    setWindowTheme(theme);
  }, [theme]);

  switch (state.status) {
    case "loading":
      return <div className="drag auth-bg" data-tauri-drag-region style={{ height: "100%" }} />;
    case "signedOut":
      return <SignIn />;
    case "twoFactor":
      return <TwoFactor />;
    case "notAllowed":
      return <NotAllowed message={state.message} />;
    case "unreachable":
      return <NotAllowed title="Can't reach Destiny One" message={`${state.message} D1 Admin will keep trying.`} />;
    case "ready":
      return <Shell />;
  }
}
