// What's on screen: a chat, a Destiny One admin page, one of the Today pages,
// or one of the website's admin sections. A tiny store rather than a
// router, because there are no URLs to keep in a desktop app; the menu bar
// popover and notifications drive it through the same functions.

import { useEffect, useSyncExternalStore } from "react";

/** "home" is Admin with nothing chosen yet. */
export type AdminPage = "home" | "reports" | "requests" | "paused" | "people" | "invites" | "communities" | "feedback" | "settings" | "audit";

/** Today's own pages. */
export type TodayPage = "today" | "inbox" | "schedule";

/** Areas made of the website's sections (src/lib/areas.ts). */
export type HubArea = "church" | "website" | "store" | "team";

/** The rail. */
export type Area = "today" | "messages" | HubArea | "admin";

export type View =
  | { kind: "chat"; groupId: string | null }
  | { kind: "admin"; page: AdminPage; id?: string | number }
  | { kind: "today"; page: TodayPage }
  /** A website section, named by its address there, and what to open in it. */
  | { kind: "site"; area: HubArea | "admin"; path: string; id?: string };

export function areaOf(view: View): Area {
  if (view.kind === "chat") return "messages";
  return view.kind === "site" ? view.area : view.kind;
}

export type Sheet =
  | { kind: "settings" }
  | { kind: "shortcuts" }
  | { kind: "palette" }
  /** Something typed hasn't been saved; `go` is what they asked for next. */
  | { kind: "unsaved"; go: () => void }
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

/** Forms with changes nobody has saved yet. */
const unsaved = new Set<symbol>();

/** Do it now, or ask first when that would throw away what's been typed. */
export function guard(go: () => void) {
  if (unsaved.size === 0) return go();
  set({
    sheet: {
      kind: "unsaved",
      go: () => {
        unsaved.clear();
        go();
      },
    },
  });
}

/** It's saved (or gone for good), so there's nothing to ask about: go. */
export function saved(go: () => void) {
  unsaved.clear();
  go();
}

/** Marks the form on screen as having changes to lose. */
export function useUnsaved(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const form = Symbol("form");
    unsaved.add(form);
    return () => void unsaved.delete(form);
  }, [dirty]);
}

/** Change what's on screen. */
function go(view: View, extra: Partial<NavState> = {}) {
  guard(() => set({ view, query: "", ...extra }));
}
/** The page last open in each area, to go back to from the rail. */
const lastSite: Partial<Record<Area, View>> = {};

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
  openGroup: (groupId: string) =>
    guard(() => {
      lastGroup = groupId;
      set({ view: { kind: "chat", groupId }, query: "" });
    }),
  openMessages: () => go({ kind: "chat", groupId: lastGroup }),
  openToday: (page: TodayPage = "today") => go({ kind: "today", page }),
  openSite: (area: HubArea | "admin", path: string, id?: string) =>
    guard(() => {
      if (area === "admin") lastAdmin = { kind: "site", area, path };
      else lastSite[area] = { kind: "site", area, path };
      set({ view: { kind: "site", area, path, id }, query: "" });
    }),
  /** An area from the rail: the page last open there, or its first one. */
  openArea: (area: HubArea, first: string) => go(lastSite[area] ?? { kind: "site", area, path: first }),
  /** Signing out: the next person starts on Today, not in the last one's chat. */
  reset: () => {
    lastGroup = null;
    lastAdmin = null;
    for (const area of Object.keys(lastSite) as Area[]) delete lastSite[area];
    unsaved.clear();
    set({ view: { kind: "today", page: "today" }, query: "", sheet: null });
  },
  openAdmin: (page: AdminPage, id?: string | number) =>
    guard(() => {
      lastAdmin = { kind: "admin", page };
      set({ view: { kind: "admin", page, id }, query: "" });
    }),
  /** Admin from the rail: the last admin page used, or a landing page that only lists them. */
  openAdminHome: () => go(lastAdmin ?? { kind: "admin", page: "home" }),
  setQuery: (query: string) => set({ query }),
  toggleInfo: () => set({ infoOpen: !state.infoOpen }),
  showInfo: () => set({ infoOpen: true }),
  openSheet: (sheet: Sheet) => set({ sheet }),
  closeSheet: () => set({ sheet: null }),
  get: () => state,
};
