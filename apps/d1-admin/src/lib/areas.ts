// Where everything goes: the rail's areas and what each one's sidebar lists.
//
// Destiny One's own pages open here. The website's sections open in the
// browser for now; as each one is built into the app, it moves from a `path`
// to a page. Keep the roles in step with the website's lib/adminNav.ts. They
// only decide what's shown: the website checks for itself when a page opens.

import type { AdminAccessLevel, AdminWhoami } from "@destiny/shared";
import type { IconName } from "@/components/Icon";
import { config } from "@/lib/config";
import { openExternal } from "@/lib/native";
import type { AdminPage, Area, HubArea } from "@/lib/nav";

export interface SiteLink {
  label: string;
  about: string;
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

export const HUB_ABOUT: Record<HubArea, string> = {
  church: "What the website offers everyone",
  website: "Everything that changes the website",
  store: "The shop, from order to door",
  team: "Staff, leave and design work",
};

export const HUBS: Record<HubArea, Section<SiteLink>[]> = {
  church: [
    {
      label: "Watch and read",
      items: [
        { label: "Sermons", about: "Watch or listen to every message", icon: "play", path: "/sermons" },
        { label: "Training", about: "Guides for teams and volunteers", icon: "book", path: "/training" },
      ],
    },
    {
      label: "Take part",
      items: [
        { label: "What's on", about: "Events and sign-ups", icon: "calendar", path: "/whats-on" },
        { label: "Alpha", about: "Explore the Christian faith", icon: "book", path: "/alpha" },
        { label: "The Bible Course", about: "See how the whole Bible fits together", icon: "book", path: "/bible-course" },
        { label: "CAP Money", about: "Help with budgeting", icon: "book", path: "/cap-money" },
        { label: "Connect", about: "Get to know people", icon: "people", path: "/connect" },
        { label: "Serve", about: "Join a team", icon: "heart", path: "/serve" },
        { label: "Give", about: "Ways to give", icon: "heart", path: "/give" },
        { label: "Shop", about: "The church shop", icon: "bag", path: "/shop" },
      ],
    },
    {
      label: "New people",
      items: [
        { label: "Connect card", about: "For someone new to fill in", icon: "page", path: "/connect-card" },
        { label: "Visit", about: "Times, place and what to expect", icon: "pin", path: "/visit" },
      ],
    },
  ],
  website: [
    {
      label: "Pages",
      items: [
        { label: "Posts", about: "Campaigns, temporary pages and one-offs", icon: "page", path: "/admin/posts", role: "site_admin" },
        { label: "Sermons", about: "Publish sermon audio to the podcast", icon: "play", path: "/admin/sermons", role: "sermon_admin" },
        { label: "Training", about: "Team training categories and posts", icon: "book", path: "/admin/training", role: "training_admin" },
        { label: "Featured course", about: "Which course leads the What's On page", icon: "calendar", path: "/admin/featured-course", role: "event_admin" },
        { label: "Alpha", about: "Alpha and Youth Alpha dates", icon: "calendar", path: "/admin/alpha", role: "event_admin" },
        { label: "The Bible Course", about: "Dates and sign-up links", icon: "calendar", path: "/admin/bible-course", role: "event_admin" },
        { label: "CAP Money", about: "Dates and sign-up links", icon: "calendar", path: "/admin/cap-money", role: "event_admin" },
        { label: "Destiny 12:2", about: "Group dates and sign-up information", icon: "calendar", path: "/admin/recovery", role: "event_admin" },
      ],
    },
    {
      label: "Out front",
      items: [
        { label: "Banner", about: "The strip across the top of every page", icon: "megaphone", path: "/admin/banner", role: "super_admin" },
        { label: "Popup", about: "The pop-up for first-time visitors", icon: "megaphone", path: "/admin/popup", role: "event_admin" },
        { label: "Featured event", about: "Promote one event across the site", icon: "calendar", path: "/admin/featured-event", role: "event_admin" },
        { label: "Event popup", about: "The pop-up for the featured event", icon: "megaphone", path: "/admin/event-popup", role: "event_admin" },
        { label: "Links pages", about: "Link pages for bios and QR codes", icon: "link", path: "/admin/links", role: "event_admin" },
        { label: "NFC page", about: "Tiles people see when they tap a card", icon: "layers", path: "/admin/nfc", role: "event_admin" },
        { label: "Redirects", about: "Short web addresses that point anywhere", icon: "arrowUpRight", path: "/admin/redirects", role: "site_admin" },
      ],
    },
    {
      label: "Events on the night",
      items: [
        { label: "Song requests", about: "Guests ask for songs", icon: "music", path: "/admin/song-requests", role: "event_admin" },
        { label: "Talent show", about: "Audience voting and results", icon: "check", path: "/admin/talent-show", role: "event_admin" },
      ],
    },
    {
      label: "Health",
      items: [
        { label: "Analytics", about: "What people use on the website", icon: "chart", path: "/admin/analytics", role: "site_admin" },
        { label: "Status page", about: "Tell people about problems", icon: "pulse", path: "/admin/status", role: "site_admin" },
        { label: "Clear cache", about: "Rebuild a page right now", icon: "refresh", path: "/admin/cache", role: "super_admin" },
      ],
    },
  ],
  store: [
    {
      items: [
        { label: "Orders", about: "Send, fulfil and refund orders", icon: "truck", path: "/admin/store/orders", role: "store_admin" },
        { label: "Products", about: "Products, photos and stock", icon: "box", path: "/admin/store", role: "store_admin" },
        { label: "Store hero", about: "Slides at the top of the shop", icon: "image", path: "/admin/store/hero", role: "store_admin" },
      ],
    },
  ],
  team: [
    {
      label: "Design",
      items: [{ label: "Design tickets", about: "Claim requests and deliver files", icon: "pencil", path: "/admin/design", role: "design_admin" }],
    },
    {
      label: "People and HR",
      items: [
        { label: "Overview", about: "People, leave, documents and reviews", icon: "briefcase", path: "/admin/hr", role: "hr_admin" },
        { label: "Staff", about: "Everyone on the team", icon: "people", path: "/admin/hr/staff", role: "hr_admin" },
        { label: "Leave", about: "Requests and holiday balances", icon: "calendar", path: "/admin/hr/leave", role: "hr_admin" },
        { label: "Jobs", about: "Roles on the public jobs page", icon: "briefcase", path: "/admin/hr/jobs", role: "hr_admin" },
        { label: "Applications", about: "People who applied", icon: "inbox", path: "/admin/hr/applications", role: "hr_admin" },
        { label: "Documents", about: "Contracts, policies and files", icon: "folder", path: "/admin/hr/documents", role: "hr_admin" },
        { label: "Reviews", about: "Appraisals and one-to-ones", icon: "chat", path: "/admin/hr/reviews", role: "hr_admin" },
        { label: "Checklists", about: "Starting and leaving", icon: "list", path: "/admin/hr/checklists", role: "hr_admin" },
      ],
    },
  ],
};

export interface AdminItem {
  label: string;
  icon: IconName;
  /** A page in the app… */
  page?: AdminPage;
  /** …or one on the website. */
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
      { page: "feedback", label: "Feedback", icon: "inbox", role: "d1" },
      { page: "settings", label: "App settings", icon: "sliders", role: "d1" },
    ],
  },
  {
    label: "System",
    items: [
      { path: "/admin/users", label: "Users and access", icon: "lock", role: "super_admin" },
      { path: "/admin/audit", label: "Website audit log", icon: "clock", role: "super_admin" },
      { path: "/admin/onboarding", label: "Onboarding", icon: "book", role: "super_admin" },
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

export function openSite(path: string) {
  void openExternal(new URL(path, config.apiBaseUrl).toString());
}

const IN_APP: Record<string, AdminPage> = {
  "/admin/destiny-one/requests": "requests",
  "/admin/destiny-one/safeguarding": "reports",
  "/admin/destiny-one/members": "people",
  "/admin/destiny-one/invites": "invites",
  "/admin/destiny-one/communities": "communities",
  "/admin/destiny-one/feedback": "feedback",
  "/admin/destiny-one/settings": "settings",
};

/** The app's own page for a website admin address, when there is one. */
export function inAppPage(href: string): AdminPage | null {
  return IN_APP[href.split(/[?#]/)[0]] ?? null;
}
