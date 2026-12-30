// Where everything goes: the rail's areas and what each one's sidebar lists.
//
// The website's admin sections are named by their address there, so a
// notification, a search result or a schedule entry that points at one opens
// it here (openSite). What draws each one is in features/site/pages.tsx. Keep
// the roles in step with the website's lib/adminRoles.ts. They only decide
// what's shown: the website checks for itself on every request.

import type { AdminAccessLevel, AdminWhoami } from "@destiny/shared";
import type { IconName } from "@/components/Icon";
import { config } from "@/lib/config";
import { openExternal } from "@/lib/native";
import { nav, type AdminPage, type Area, type HubArea } from "@/lib/nav";

export interface SiteLink {
  label: string;
  icon: IconName;
  /** On the website, e.g. "/admin/posts". */
  path: string;
  /** Who it's for: an access level, any admin ("admin"), or everyone. */
  role?: AdminAccessLevel | "admin";
}

export interface Section<T> {
  label?: string;
  items: T[];
}

export const AREA_LABELS: Record<Area, { label: string; icon: IconName }> = {
  today: { label: "Today", icon: "sun" },
  messages: { label: "Messages", icon: "chat" },
  church: { label: "Church", icon: "church" },
  website: { label: "Website", icon: "globe" },
  store: { label: "Store", icon: "bag" },
  team: { label: "Team", icon: "people" },
  admin: { label: "Admin", icon: "shield" },
};

export const HUBS: Record<HubArea, Section<SiteLink>[]> = {
  church: [
    {
      items: [
        { label: "Watch", icon: "play", path: "/sermons" },
        { label: "What's on", icon: "calendar", path: "/whats-on" },
      ],
    },
  ],
  website: [
    {
      label: "Pages",
      items: [
        { label: "Posts", icon: "page", path: "/admin/posts", role: "site_admin" },
        { label: "Sermons", icon: "play", path: "/admin/sermons", role: "sermon_admin" },
        { label: "Training", icon: "book", path: "/admin/training", role: "training_admin" },
        { label: "Courses", icon: "course", path: "/admin/alpha", role: "event_admin" },
      ],
    },
    {
      label: "Out front",
      items: [
        { label: "Announcements", icon: "megaphone", path: "/admin/popup", role: "event_admin" },
        { label: "Links pages", icon: "link", path: "/admin/links", role: "event_admin" },
        { label: "NFC page", icon: "tap", path: "/admin/nfc", role: "event_admin" },
        { label: "Redirects", icon: "redirect", path: "/admin/redirects", role: "site_admin" },
      ],
    },
    {
      label: "Events on the night",
      items: [
        { label: "Song requests", icon: "music", path: "/admin/song-requests", role: "event_admin" },
        { label: "Talent show", icon: "star", path: "/admin/talent-show", role: "event_admin" },
      ],
    },
    {
      label: "Health",
      items: [
        { label: "Analytics", icon: "chart", path: "/admin/analytics", role: "site_admin" },
        { label: "Status page", icon: "pulse", path: "/admin/status", role: "site_admin" },
        { label: "Refresh content", icon: "refresh", path: "/admin/cache", role: "super_admin" },
      ],
    },
  ],
  store: [
    {
      items: [
        { label: "Orders", icon: "truck", path: "/admin/store/orders", role: "store_admin" },
        { label: "Products", icon: "box", path: "/admin/store", role: "store_admin" },
        { label: "Store hero", icon: "image", path: "/admin/store/hero", role: "store_admin" },
      ],
    },
  ],
  team: [
    {
      label: "Design",
      items: [{ label: "Design tickets", icon: "pencil", path: "/admin/design", role: "design_admin" }],
    },
    {
      label: "People and HR",
      items: [
        { label: "Overview", icon: "idCard", path: "/admin/hr", role: "hr_admin" },
        { label: "Staff", icon: "people", path: "/admin/hr/staff", role: "hr_admin" },
        { label: "Leave", icon: "calendar", path: "/admin/hr/leave", role: "hr_admin" },
        { label: "Jobs", icon: "briefcase", path: "/admin/hr/jobs", role: "hr_admin" },
        { label: "Applications", icon: "inbox", path: "/admin/hr/applications", role: "hr_admin" },
        { label: "Documents", icon: "folder", path: "/admin/hr/documents", role: "hr_admin" },
        { label: "Reviews", icon: "chat", path: "/admin/hr/reviews", role: "hr_admin" },
        { label: "Checklists", icon: "checklist", path: "/admin/hr/checklists", role: "hr_admin" },
      ],
    },
  ],
};

export interface AdminItem {
  label: string;
  icon: IconName;
  /** A page in the app… */
  page?: AdminPage;
  /** …or one of the website's sections. */
  path?: string;
  role: "safeguarding" | "d1" | "admin" | "super_admin";
}

export const ADMIN_SECTIONS: Section<AdminItem>[] = [
  {
    label: "Safeguarding",
    items: [
      { page: "reports", label: "Reports", icon: "flag", role: "safeguarding" },
      { page: "paused", label: "Paused groups", icon: "pause", role: "safeguarding" },
      { page: "audit", label: "Safeguarding log", icon: "clock", role: "safeguarding" },
    ],
  },
  {
    label: "Destiny One",
    items: [
      { page: "requests", label: "Access requests", icon: "personAdd", role: "d1" },
      { page: "people", label: "People", icon: "people", role: "d1" },
      { page: "invites", label: "Invites", icon: "mail", role: "d1" },
      { page: "communities", label: "Communities", icon: "layers", role: "d1" },
      { path: "/admin/destiny-one/checklists", label: "Team checklists", icon: "checklist", role: "d1" },
      { page: "feedback", label: "Feedback", icon: "chat", role: "d1" },
      { page: "settings", label: "App settings", icon: "sliders", role: "d1" },
    ],
  },
  {
    label: "System",
    items: [
      { path: "/admin/users", label: "Users and access", icon: "lock", role: "super_admin" },
      { path: "/admin/audit", label: "Audit log", icon: "clock", role: "super_admin" },
      { path: "/admin/help", label: "Help", icon: "help", role: "admin" },
    ],
  },
];

export function isAdmin(roles: AdminWhoami): boolean {
  return roles.superAdmin || roles.destinyOneAdmin || roles.safeguardingAdmin || roles.roles.length > 0;
}

export function can(roles: AdminWhoami, role: SiteLink["role"] | AdminItem["role"]): boolean {
  if (!role || roles.superAdmin) return true;
  if (role === "admin") return isAdmin(roles);
  if (role === "d1") return roles.destinyOneAdmin;
  if (role === "safeguarding") return roles.safeguardingAdmin;
  return roles.roles.includes(role);
}

/** Only the sections, and the items in them, this person can open. */
export function visible<T extends { role?: SiteLink["role"] | AdminItem["role"] }>(sections: Section<T>[], roles: AdminWhoami): Section<T>[] {
  return sections.map((s) => ({ ...s, items: s.items.filter((i) => can(roles, i.role)) })).filter((s) => s.items.length > 0);
}

/** The rail for this person, in order. */
export function areasFor(roles: AdminWhoami, chat: boolean): Area[] {
  return (Object.keys(AREA_LABELS) as Area[]).filter((a) => {
    if (a === "today" || a === "church") return true;
    if (a === "messages") return chat;
    if (a === "admin") return visible(ADMIN_SECTIONS, roles).length > 0;
    return visible(HUBS[a], roles).length > 0;
  });
}

const DESTINY_ONE: Record<string, AdminPage> = {
  "/admin/destiny-one/requests": "requests",
  "/admin/destiny-one/safeguarding": "reports",
  "/admin/destiny-one/members": "people",
  "/admin/destiny-one/invites": "invites",
  "/admin/destiny-one/communities": "communities",
  "/admin/destiny-one/feedback": "feedback",
  "/admin/destiny-one/settings": "settings",
};

/** Pages the website keeps apart that are one page here, and which part of it. */
const PART_OF: Record<string, [path: string, part: string]> = {
  "/admin/banner": ["/admin/popup", "banner"],
  "/admin/featured-event": ["/admin/popup", "featured"],
  "/admin/event-popup": ["/admin/popup", "event-popup"],
  "/admin/bible-course": ["/admin/alpha", "bible_course"],
  "/admin/cap-money": ["/admin/alpha", "cap"],
  "/admin/recovery": ["/admin/alpha", "recovery"],
  "/admin/featured-course": ["/admin/alpha", "featured"],
  "/admin/store/products": ["/admin/store", ""],
};

const SITE_PAGES = [
  ...(Object.keys(HUBS) as HubArea[]).flatMap((area) => HUBS[area].flatMap((s) => s.items.map((i) => ({ area, path: i.path })))),
  ...ADMIN_SECTIONS.flatMap((s) => s.items.flatMap((i) => (i.path ? [{ area: "admin" as const, path: i.path }] : []))),
].sort((a, b) => b.path.length - a.path.length);

export type Place = { kind: "d1"; page: AdminPage } | { kind: "site"; area: HubArea | "admin"; path: string; id?: string };

/** The app's own page for a website address, when there is one. */
export function placeFor(href: string): Place | null {
  const url = new URL(href, config.apiBaseUrl);
  if (url.origin !== new URL(config.apiBaseUrl).origin) return null;
  const path = url.pathname.replace(/\/$/, "");
  if (DESTINY_ONE[path]) return { kind: "d1", page: DESTINY_ONE[path] };
  const under = (base: string) => path === base || path.startsWith(`${base}/`);
  const wanted = url.searchParams.get("open") ?? url.searchParams.get("q");
  const part = Object.keys(PART_OF).find(under);
  if (part) {
    const [base, id] = PART_OF[part];
    const page = SITE_PAGES.find((p) => p.path === base)!;
    return { kind: "site", ...page, id: id || path.slice(part.length + 1) || wanted || undefined };
  }
  const page = SITE_PAGES.find((p) => under(p.path));
  return page ? { kind: "site", ...page, id: path.slice(page.path.length + 1) || wanted || undefined } : null;
}

/** Who can open a website section. */
export function roleFor(path: string): SiteLink["role"] | AdminItem["role"] {
  for (const s of Object.values(HUBS).flat()) for (const i of s.items) if (i.path === path) return i.role;
  for (const s of ADMIN_SECTIONS) for (const i of s.items) if (i.path === path) return i.role;
  return "super_admin";
}

/** A website address in the browser, for the public pages. */
export function openOnWeb(path: string) {
  void openExternal(new URL(path, config.apiBaseUrl).toString());
}

/** Open a website address: here when it's one of our pages, otherwise in the browser. */
export function openSite(href: string) {
  const place = placeFor(href);
  if (!place) openOnWeb(href);
  else if (place.kind === "d1") nav.openAdmin(place.page);
  else nav.openSite(place.area, place.path, place.id);
}

const RECENT = "d1admin.recent";
const recentPaths = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(RECENT) ?? "[]") as string[];
  } catch {
    return [];
  }
};

/** Remember a section was used, for "Where you left off" on Today. Only its address is kept. */
export function remember(path: string) {
  localStorage.setItem(RECENT, JSON.stringify([path, ...recentPaths().filter((p) => p !== path)].slice(0, 8)));
}

/** The last few website sections used on this Mac that this person can open. */
export function recent(roles: AdminWhoami): { label: string; icon: IconName; path: string }[] {
  const all = [...Object.values(HUBS).flatMap((h) => visible(h, roles)), ...visible(ADMIN_SECTIONS, roles)].flatMap((s) => s.items as (SiteLink | AdminItem)[]);
  return recentPaths()
    .flatMap((p) => all.filter((i) => i.path === p).map((i) => ({ label: i.label, icon: i.icon, path: p })))
    .slice(0, 3);
}
