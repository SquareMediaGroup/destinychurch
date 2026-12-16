// What's on screen: a chat, an admin page, one of the Today pages, or an
// area whose sections open on the website. A tiny store rather than a
// router, because there are no URLs to keep in a desktop app; the menu bar
// popover and notifications drive it through the same functions.

import { useSyncExternalStore } from "react";

/** "home" is Admin with nothing chosen yet. */
export type AdminPage = "home" | "reports" | "requests" | "paused" | "people" | "invites" | "communities" | "feedback" | "settings" | "audit";

/** Today's own pages. */
export type TodayPage = "today" | "inbox" | "schedule";

/** Areas whose sections still open on the website (src/lib/areas.ts). */
export type HubArea = "church" | "website" | "store" | "team";

/** The rail. */
export type Area = "today" | "messages" | HubArea | "admin";

export type View =
  | { kind: "chat"; groupId: string | null }
  | { kind: "admin"; page: AdminPage; id?: string | number }
  | { kind: "today"; page: TodayPage }
  | { kind: "hub"; area: HubArea };

export function areaOf(view: View): Area {
  if (view.kind === "chat") return "messages";
  return view.kind === "hub" ? view.area : view.kind;
}

export type Sheet =
  | { kind: "settings" }
  | { kind: "shortcuts" }
  | { kind: "poll"; groupId: string }
  | { kind: "forward"; messageId: number; groupId: string }
  | { kind: "newGroup"; communityId?: string }
  | { kind: "addPeople"; groupId: string }
  | { kind: "report"; messageId: number; sender: string; body: string }
  | { kind: "delete"; messageId: number; groupId: string }
  | { kind: "leave"; groupId: string; name: string };

interface NavState {
  view: View;
  query: string;
  infoOpen: boolean;
  sheet: Sheet | null;
}

let state: NavState = { view: { kind: "today", page: "today" }, query: "", infoOpen: true, sheet: null };
/** The chat to go back to when Messages is opened from the rail. */
let lastGroup: string | null = null;
let lastAdmin: View | null = null;
const listeners = new Set<() => void>();

function set(patch: Partial<NavState>) {
  state = { ...state, ...patch };
  for (const l of listeners) l();
}

export function useNav(): NavState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}

export const nav = {
  openGroup: (groupId: string) => {
    lastGroup = groupId;
    set({ view: { kind: "chat", groupId }, query: "" });
  },
  openMessages: () => set({ view: { kind: "chat", groupId: lastGroup }, query: "" }),
  openToday: (page: TodayPage = "today") => set({ view: { kind: "today", page }, query: "" }),
  openHub: (area: HubArea) => set({ view: { kind: "hub", area }, query: "" }),
  /** Signing out: the next person starts on Today, not in the last one's chat. */
  reset: () => {
    lastGroup = null;
    lastAdmin = null;
    set({ view: { kind: "today", page: "today" }, query: "", sheet: null });
  },
  openAdmin: (page: AdminPage, id?: string | number) => {
    const view: View = { kind: "admin", page, id };
    lastAdmin = { kind: "admin", page };
    set({ view, query: "" });
  },
  /** Admin from the rail: the last admin page used, or a landing page that only lists them. */
  openAdminHome: () => set({ view: lastAdmin ?? { kind: "admin", page: "home" }, query: "" }),
  setQuery: (query: string) => set({ query }),
  toggleInfo: () => set({ infoOpen: !state.infoOpen }),
  showInfo: () => set({ infoOpen: true }),
  openSheet: (sheet: Sheet) => set({ sheet }),
  closeSheet: () => set({ sheet: null }),
  get: () => state,
};
