// The one list of everywhere you can go inside /admin.
//
// Before this file the same navigation was written out three times — once in
// AdminSidebar (with roles), once as a title map in AdminHeader (without), and
// once as hand-written cards on the dashboard (which had drifted and was
// missing Posts, Training, Store and Users entirely). Adding a section meant
// remembering all three, and the command palette would have made it four.
//
// Everything now derives from ADMIN_GROUPS: the sidebar, the header
// breadcrumbs, the dashboard grid and the ⌘K palette. Add a section here and
// it appears in all of them, correctly role-gated.
//
// Keep the `role` values in step with ROUTE_RULES in lib/adminRoles.ts — this
// file decides what a user is *shown*, that file decides what they can
// actually reach. Middleware is the real boundary; this is only signposting.

import type { AdminRole, RoleFlags } from "@/lib/adminRoles";

export interface AdminNavItem {
  href: string;
  label: string;
  /** Material Symbols Rounded icon name. */
  icon: string;
  /** Role needed to see it; null = every authenticated admin. */
  role: AdminRole | null;
  /** One line for the dashboard card and the palette's second row. */
  description: string;
  /**
   * Extra words that should find this page in the palette — what someone
   * would actually type when they don't know our name for it.
   */
  keywords?: string[];
  /** Match the pathname exactly rather than by prefix (for /admin itself). */
  exact?: boolean;
  /**
   * Reachable and searchable, but never listed in the sidebar or dashboard —
   * for a section that's built but not ready to launch yet.
   */
  unlisted?: boolean;
}

export interface AdminNavGroup {
  /** null for the ungrouped items that sit at the top of the sidebar. */
  label: string | null;
  icon?: string;
  items: AdminNavItem[];
}

export const ADMIN_GROUPS: AdminNavGroup[] = [
  {
    label: null,
    items: [
      {
        href: "/admin",
        label: "Today",
        icon: "grid_view",
        role: null,
        description: "Overview of your site, content and tools.",
        keywords: ["home", "overview", "start", "dashboard"],
        exact: true,
      },
      {
        href: "/admin/inbox",
        label: "Inbox",
        icon: "inbox",
        role: null,
        description: "Everything waiting on you, from every section you look after, in one list.",
        keywords: ["notifications", "alerts", "unread", "waiting", "to do", "tasks"],
      },
      {
        href: "/admin/schedule",
        label: "Schedule",
        icon: "calendar_month",
        role: null,
        description: "Everything set to go live or come down at a set time, week by week.",
        keywords: ["calendar", "scheduled", "go live", "publish later", "planned", "this week"],
      },
      {
        href: "/admin/help",
        label: "Help",
        icon: "help",
        role: null,
        description: "Short videos on how the admin works, for every role.",
        keywords: ["help", "videos", "tutorial", "how to", "stuck", "guide", "youtube", "onboarding"],
      },
    ],
  },
  {
    // The Destiny One members' app (apps/destiny-one). Two roles: Destiny One
    // Admin runs it and never sees messages; Safeguarding Admin is the only
    // role that can read them, and every read is audited.
    label: "Destiny One",
    icon: "forum",
    items: [
      {
        href: "/admin/destiny-one",
        label: "Destiny One",
        icon: "forum",
        role: "destiny_one_admin",
        description: "The members' app: who's in, communities and groups.",
        keywords: ["app", "chat", "messaging", "whatsapp", "groups", "mobile"],
      },
      {
        href: "/admin/destiny-one/requests",
        label: "Access requests",
        icon: "how_to_reg",
        role: "destiny_one_admin",
        description: "Approve people who asked to join, as an adult or under 18.",
        keywords: ["approve", "pending", "verify", "sign up", "join"],
      },
      {
        href: "/admin/destiny-one/invites",
        label: "Invites",
        icon: "outgoing_mail",
        role: "destiny_one_admin",
        description: "Invite people by email so they're in as soon as they sign in.",
        keywords: ["invite", "email", "add people", "onboard"],
      },
      {
        href: "/admin/destiny-one/members",
        label: "App members",
        icon: "group",
        role: "destiny_one_admin",
        description: "Everyone with an account: names, ages, leader roles, suspensions.",
        keywords: ["users", "people", "leaders", "suspend", "age"],
      },
      {
        href: "/admin/destiny-one/communities",
        label: "Communities & groups",
        icon: "diversity_3",
        role: "destiny_one_admin",
        description: "Communities, their department groups, and who's in them.",
        keywords: ["departments", "teams", "announcements", "paused", "frozen"],
      },
      {
        href: "/admin/destiny-one/safeguarding",
        label: "Safeguarding",
        icon: "shield",
        role: "safeguarding_admin",
        description: "Reports, paused groups and audited conversation review.",
        keywords: ["reports", "review", "transcript", "freeze", "concern"],
      },
      {
        href: "/admin/destiny-one/ministries",
        label: "Ministries",
        icon: "diversity_3",
        role: "destiny_one_admin",
        description: "The ministries a Destiny One chat can be linked to, such as Production and Worship.",
        keywords: ["department", "production", "worship", "team", "link chat", "connect group"],
      },
      {
        href: "/admin/destiny-one/checklists",
        label: "Team checklists",
        icon: "checklist",
        role: "destiny_one_admin",
        description: "Serving-team checklists in the app's Church tab, team leader emails, and checklists sent.",
        keywords: ["tech team", "kids church", "host team", "stewards", "sound", "rota", "serving"],
      },
      {
        href: "/admin/destiny-one/feedback",
        label: "App feedback",
        icon: "feedback",
        role: "destiny_one_admin",
        description: "Problems and ideas people sent from the app's Profile tab.",
        keywords: ["bug", "problem", "report a problem", "suggestion", "ideas", "support"],
      },
      {
        href: "/admin/destiny-one/settings",
        label: "App settings",
        icon: "tune",
        role: "destiny_one_admin",
        description: "Invite-only or open to requests, invite expiry, retention.",
        keywords: ["invite only", "requests", "retention", "configuration"],
      },
    ],
  },
  {
    label: "Announcements",
    icon: "campaign",
    items: [
      {
        href: "/admin/banner",
        label: "Banner",
        icon: "campaign",
        role: "super_admin",
        description: "The strip across the top of every page.",
        keywords: ["notice", "alert", "sitewide", "top bar", "urgent"],
      },
      {
        href: "/admin/popup",
        label: "Popup",
        icon: "ad",
        role: "event_admin",
        description: "The pop-up shown to first-time visitors.",
        keywords: ["modal", "overlay", "dialog", "promo"],
      },
      {
        href: "/admin/featured-event",
        label: "Featured Event",
        icon: "star",
        role: "event_admin",
        description: "Promote one ChurchSuite event across the site.",
        keywords: ["promote", "churchsuite", "highlight", "whats on"],
      },
      {
        href: "/admin/event-popup",
        label: "Event Popup",
        icon: "co_present",
        role: "event_admin",
        description: "Copy for the pop-up advertising the featured event.",
        keywords: ["promote", "modal", "event"],
      },
      {
        href: "/admin/nfc",
        label: "NFC Page",
        icon: "nfc",
        role: "event_admin",
        description: "Tiles on the /nfc page — add, edit, reorder or hide.",
        keywords: ["tap", "card", "tiles", "signup", "welcome card"],
      },
      {
        href: "/admin/links",
        label: "Links Pages",
        icon: "link",
        role: "event_admin",
        description: "Linktree-style pages at /links — blocks, themes, forms and stats.",
        keywords: ["linktree", "link in bio", "next steps", "instagram", "qr", "bio"],
      },
      {
        href: "/admin/song-requests",
        label: "Song Requests",
        icon: "queue_music",
        role: "event_admin",
        description: "Let guests request songs at an event, straight into the Spotify queue.",
        keywords: ["spotify", "music", "dj", "party", "playlist", "new year"],
      },
      {
        href: "/admin/talent-show",
        label: "Talent Show Voting",
        icon: "how_to_vote",
        role: "event_admin",
        description: "Add the acts, open audience voting by QR code and show the results on screen.",
        keywords: ["vote", "votes", "acts", "audience", "qr", "results", "screen", "competition"],
      },
    ],
  },
  {
    label: "Courses",
    icon: "event",
    items: [
      {
        href: "/admin/featured-course",
        label: "Featured Course",
        icon: "stars",
        role: "event_admin",
        description: "Choose which course headlines the What's On page.",
        keywords: ["whats on", "highlight", "promote"],
      },
      {
        href: "/admin/bible-course",
        label: "The Bible Course",
        icon: "menu_book",
        role: "event_admin",
        description: "Bible Course dates, details and sign-up links.",
        keywords: ["bible", "study", "dates"],
      },
      {
        href: "/admin/cap-money",
        label: "CAP Money",
        icon: "savings",
        role: "event_admin",
        description: "CAP Money Course dates and sign-up links.",
        keywords: ["debt", "money", "finance", "budget", "cap"],
      },
      {
        href: "/admin/alpha",
        label: "Alpha",
        icon: "event",
        role: "event_admin",
        description: "Alpha and Youth Alpha dates and sign-up links.",
        keywords: ["youth alpha", "course", "dates"],
      },
      {
        href: "/admin/recovery",
        label: "Destiny 12:2",
        icon: "healing",
        role: "event_admin",
        description: "Destiny 12:2 group dates and sign-up information.",
        keywords: ["addiction", "support", "group"],
      },
    ],
  },
  {
    label: null,
    items: [
      {
        href: "/admin/posts",
        label: "Posts",
        icon: "article",
        role: "site_admin",
        description: "Standalone pages — campaigns, temporary pages and one-off content.",
        keywords: ["pages", "content", "articles", "blog", "landing page"],
      },
      {
        href: "/admin/training",
        label: "Training",
        icon: "school",
        role: "training_admin",
        description: "Team training categories, sub-groups and posts.",
        keywords: ["team", "volunteers", "courses", "sound", "production", "av"],
      },
    ],
  },
  {
    label: "Store",
    icon: "storefront",
    items: [
      {
        href: "/admin/store",
        label: "Products",
        icon: "inventory_2",
        role: "store_admin",
        description: "Products, variants, photos and stock.",
        keywords: ["shop", "merch", "stock", "tees", "clothing", "books"],
      },
      {
        href: "/admin/store/orders",
        label: "Orders",
        icon: "receipt_long",
        role: "store_admin",
        description: "Customer orders, fulfilment and refunds.",
        keywords: ["shop", "sales", "customers", "fulfil", "refund", "payments"],
      },
      {
        href: "/admin/store/hero",
        label: "Store Hero",
        icon: "view_carousel",
        role: "store_admin",
        description: "Rotating hero slides at the top of the shop.",
        keywords: ["shop", "slides", "carousel", "banner"],
      },
    ],
  },
  {
    label: "Sermons",
    icon: "mic",
    items: [
      {
        href: "/admin/sermons",
        label: "Sermons",
        icon: "mic",
        role: "sermon_admin",
        description: "Publish sermon audio to the podcast feed.",
        keywords: ["buzzsprout", "audio", "podcast", "upload", "preacher", "speaker"],
      },
    ],
  },
  {
    // The design request queue. Requests arrive from the staff-only
    // /portal/design/request page; designers claim them here and deliver the files.
    label: "Design",
    icon: "draw",
    items: [
      {
        href: "/admin/design",
        label: "Design tickets",
        icon: "draw",
        role: "design_admin",
        description: "Claim design requests, deliver files and handle revisions.",
        keywords: [
          "graphics",
          "artwork",
          "request",
          "ticket",
          "poster",
          "flyer",
          "brief",
          "queue",
        ],
      },
    ],
  },
  {
    // Launched 2026-08-25 — was unlisted (built but hidden) since it shipped.
    // Gated to hr_admin (super_admin still gets it, as with every section).
    label: "HR",
    icon: "badge",
    items: [
      {
        href: "/admin/hr",
        label: "HR",
        icon: "badge",
        role: "hr_admin",
        description: "People, leave, documents and reviews.",
      },
      {
        href: "/admin/hr/staff",
        label: "Staff directory",
        icon: "groups",
        role: "hr_admin",
        description: "Everyone on the team and their key details.",
      },
      {
        href: "/admin/hr/leave",
        label: "Leave & time-off",
        icon: "event_busy",
        role: "hr_admin",
        description: "Approve requests and track holiday balances.",
      },
      {
        href: "/admin/hr/jobs",
        label: "Jobs & internships",
        icon: "work",
        role: "hr_admin",
        description: "Roles published on the public /jobs page.",
      },
      {
        href: "/admin/hr/applications",
        label: "Applications",
        icon: "inbox",
        role: "hr_admin",
        description: "Candidates who applied through /jobs.",
      },
      {
        href: "/admin/hr/documents",
        label: "Documents",
        icon: "folder_open",
        role: "hr_admin",
        description: "Contracts, policies and staff files.",
      },
      {
        href: "/admin/hr/reviews",
        label: "Reviews & 1-to-1s",
        icon: "rate_review",
        role: "hr_admin",
        description: "Appraisals, catch-ups and what's coming up.",
      },
      {
        href: "/admin/hr/checklists",
        label: "Checklists",
        icon: "checklist",
        role: "hr_admin",
        description: "Onboarding and offboarding templates.",
      },
    ],
  },
  {
    label: "Site",
    icon: "settings",
    items: [
      {
        href: "/admin/redirects",
        label: "Redirects",
        icon: "alt_route",
        role: "site_admin",
        description: "Vanity URLs on destinytees.uk that point anywhere.",
        keywords: ["short link", "vanity", "url", "shortener", "qr"],
      },
      {
        href: "/admin/status",
        label: "Status page",
        icon: "monitor_heart",
        role: "site_admin",
        description: "Post outages and amber alerts on status.destinytees.uk, with updates as the fix goes.",
        keywords: ["outage", "incident", "amber alert", "maintenance", "downtime", "status"],
      },
      {
        href: "/admin/analytics",
        label: "Analytics",
        icon: "monitoring",
        role: "site_admin",
        description:
          "Which links, QR codes and tiles people actually use — and how the whole site is doing.",
        keywords: [
          "stats",
          "statistics",
          "traffic",
          "visitors",
          "clicks",
          "click",
          "engagement",
          "qr",
          "scans",
          "views",
          "pageviews",
          "report",
          "numbers",
          "vercel",
          "nfc",
          "short link",
        ],
      },
      {
        href: "/admin/cache",
        label: "Clear Cache",
        icon: "refresh",
        role: "super_admin",
        description: "Force the site to rebuild a page right now.",
        keywords: ["revalidate", "purge", "refresh", "stale", "isr"],
      },
      {
        href: "/admin/onboarding",
        label: "Onboarding",
        icon: "school",
        role: "super_admin",
        description: "The videos and sandbox each access level gets, and the admin seen from their side.",
        keywords: ["tour", "training", "sandbox", "videos", "welcome", "preview", "roles", "new starter"],
      },
      {
        href: "/admin/users",
        label: "Users",
        icon: "group",
        role: "super_admin",
        description: "Admin logins and which sections each person can reach.",
        keywords: ["staff", "access", "permissions", "roles", "logins", "team"],
      },
      {
        href: "/admin/audit",
        label: "Audit Log",
        icon: "history",
        role: "super_admin",
        description: "Everything anyone has done in the admin — ask it, or read the detail.",
        keywords: [
          "log",
          "history",
          "who",
          "who did",
          "who changed",
          "who added",
          "who deleted",
          "activity",
          "changes",
          "trail",
          "accountability",
          "tracking",
        ],
      },
    ],
  },
];

/** Every item, flattened, in sidebar order. */
export const ADMIN_NAV_ITEMS: AdminNavItem[] = ADMIN_GROUPS.flatMap((g) => g.items);

/**
 * Things you *do* rather than places you go. Only surfaced in the palette,
 * where "new post" is what someone types when they mean /admin/posts and then
 * a click.
 */
export interface AdminQuickAction {
  id: string;
  label: string;
  icon: string;
  role: AdminRole | null;
  keywords?: string[];
  /** Navigate here; `?new=1` is honoured by the list pages that support it. */
  href: string;
  /** Opens in a new tab instead of navigating. */
  external?: boolean;
}

export const ADMIN_QUICK_ACTIONS: AdminQuickAction[] = [
  {
    id: "new-design-ticket",
    label: "New design ticket",
    icon: "draw",
    role: "design_admin",
    href: "/admin/design?new=1",
    keywords: ["create", "add", "request", "artwork", "graphics", "brief"],
  },
  {
    id: "new-post",
    label: "New post",
    icon: "post_add",
    role: "site_admin",
    href: "/admin/posts?new=1",
    keywords: ["create", "add", "page", "write"],
  },
  {
    id: "new-redirect",
    label: "New redirect",
    icon: "add_link",
    role: "site_admin",
    href: "/admin/redirects?new=1",
    keywords: ["create", "add", "short link", "vanity"],
  },
  {
    id: "new-product",
    label: "New product",
    icon: "add_shopping_cart",
    role: "store_admin",
    href: "/admin/store/products/new",
    keywords: ["create", "add", "shop", "merch"],
  },
  {
    id: "new-category",
    label: "New training category",
    icon: "create_new_folder",
    role: "training_admin",
    href: "/admin/training?new=1",
    keywords: ["create", "add", "team"],
  },
  {
    id: "new-user",
    label: "Add admin user",
    icon: "person_add",
    role: "super_admin",
    href: "/admin/users?new=1",
    keywords: ["create", "invite", "access", "login"],
  },
  {
    id: "clear-cache",
    label: "Clear the cache",
    icon: "refresh",
    role: "super_admin",
    href: "/admin/cache",
    keywords: ["revalidate", "purge", "stale", "rebuild"],
  },
  {
    // Handled by OnboardingProvider, which picks up ?onboarding=<stage> on any
    // admin page. Also the way back after pressing Finish, which hides the
    // Get Started launcher.
    id: "onboarding-restart",
    label: "Restart onboarding",
    icon: "rocket_launch",
    role: null,
    href: "/admin?onboarding=welcome",
    keywords: ["onboarding", "get started", "welcome", "help", "guide", "checklist", "tour", "new starter"],
  },
  {
    id: "onboarding-videos",
    label: "Watch the onboarding videos",
    icon: "play_circle",
    role: null,
    href: "/admin?onboarding=videos",
    keywords: ["onboarding", "video", "how to", "help", "training", "tour", "guide"],
  },
  {
    id: "onboarding-sandbox",
    label: "Open the sandbox",
    icon: "science",
    role: null,
    href: "/admin?onboarding=sandbox",
    keywords: ["onboarding", "practice", "try", "test mode", "demo", "tour", "safe", "rehearse"],
  },
  {
    id: "view-site",
    label: "View live site",
    icon: "open_in_new",
    role: null,
    href: "/",
    external: true,
    keywords: ["public", "website", "preview"],
  },
];

/**
 * Whether a nav item is the one the given pathname is on.
 *
 * The prefix match has to stop at a segment boundary, or /admin/store would
 * light up for /admin/store-something and Products would light up for Orders.
 * Lives here rather than in the sidebar because the mobile tab bar needs the
 * same rule and two copies would drift.
 */
export function isActive(item: AdminNavItem, pathname: string): boolean {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

export function canSee(roles: RoleFlags, role: AdminRole | null): boolean {
  if (roles.super_admin) return true;
  if (role === null) return true;
  return roles[role];
}

/** Groups with their items filtered by role, dropping groups left empty. */
export function visibleGroups(
  roles: RoleFlags,
  { includeUnlisted = false }: { includeUnlisted?: boolean } = {},
): AdminNavGroup[] {
  return ADMIN_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter(
      (item) =>
        (includeUnlisted || !item.unlisted) &&
        canSee(roles, item.role),
    ),
  })).filter((group) => group.items.length > 0);
}

/**
 * A group's own landing page — the item named the same as the group (Destiny
 * One's and HR's overviews). The sidebar makes the group heading itself the
 * link to it instead of repeating the name as the first child, and the mobile
 * sheet calls it "Overview". Undefined when the group has none, or when the
 * viewer's roles filtered it out.
 */
export function groupLanding(group: AdminNavGroup): AdminNavItem | undefined {
  return group.label === null ? undefined : group.items.find((i) => i.label === group.label);
}

/* ── Mobile tab bar ────────────────────────────────────────────────────────
 * Phones get a bottom tab bar instead of the sidebar's hamburger drawer, and
 * a tab is a *group* rather than a page: a super admin can see ~35 pages,
 * which is a scroller nobody can aim at, but only ~11 groups. Tapping a group
 * tab opens a sheet listing its pages.
 *
 * This is a projection of ADMIN_GROUPS, not a second copy of the navigation —
 * add a section to the registry and it appears in the tab bar too, correctly
 * role-gated, with no second list to remember.
 */

export interface AdminTab {
  /** Stable identity: the href for a leaf tab, the group label for a group. */
  key: string;
  label: string;
  icon: string;
  /** Set only on leaf tabs — a group tab opens a sheet instead of navigating. */
  href?: string;
  /** The one item for a leaf, every visible item for a group. */
  items: AdminNavItem[];
}

/**
 * The tabs a given set of roles should see, in sidebar order.
 *
 * Mirrors how the sidebar renders the same groups: the ungrouped items at the
 * top are each their own tab, and a group left with a single visible item
 * collapses to a leaf tab rather than a sheet holding one row.
 */
export function tabsFor(roles: RoleFlags): AdminTab[] {
  return visibleGroups(roles).flatMap((group): AdminTab[] => {
    const leaf = (item: AdminNavItem): AdminTab => ({
      key: item.href,
      label: item.label,
      icon: item.icon,
      href: item.href,
      items: [item],
    });

    if (group.label === null) return group.items.map(leaf);
    if (group.items.length === 1) return [leaf(group.items[0])];

    return [
      {
        key: group.label,
        label: group.label,
        icon: group.icon ?? "folder",
        items: group.items,
      },
    ];
  });
}

/**
 * Which tab a pathname belongs to, or null when nothing matches (an unlisted
 * page, say). Longest matching href wins so /admin/store/orders/123 lands on
 * Store rather than on Dashboard.
 */
export function activeTabKey(tabs: AdminTab[], pathname: string): string | null {
  let bestKey: string | null = null;
  let bestLength = -1;

  for (const tab of tabs) {
    for (const item of tab.items) {
      if (!isActive(item, pathname)) continue;
      if (item.href.length > bestLength) {
        bestLength = item.href.length;
        bestKey = tab.key;
      }
    }
  }

  return bestKey;
}

/** Flat, role-filtered list — what the palette searches over. */
export function visibleItems(
  roles: RoleFlags,
  options?: { includeUnlisted?: boolean },
): AdminNavItem[] {
  return visibleGroups(roles, options).flatMap((g) => g.items);
}

export function visibleQuickActions(roles: RoleFlags): AdminQuickAction[] {
  return ADMIN_QUICK_ACTIONS.filter((a) => canSee(roles, a.role));
}

/**
 * The registry entry a pathname belongs to — longest matching href wins, so
 * /admin/store/products/123 resolves to Products rather than Dashboard.
 */
export function itemForPath(pathname: string): AdminNavItem | null {
  const exact = ADMIN_NAV_ITEMS.find((i) => i.href === pathname);
  if (exact) return exact;
  return (
    ADMIN_NAV_ITEMS.filter((i) => !i.exact && pathname.startsWith(`${i.href}/`))
      .sort((a, b) => b.href.length - a.href.length)[0] ?? null
  );
}

export function groupForItem(item: AdminNavItem): AdminNavGroup | null {
  return ADMIN_GROUPS.find((g) => g.items.includes(item)) ?? null;
}

function prettify(segment: string): string {
  return segment.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function titleForPath(pathname: string): string {
  const item = itemForPath(pathname);
  if (item) return item.label;
  const last = pathname.split("/").filter(Boolean).pop();
  return last ? prettify(last) : "Today";
}

export interface Crumb {
  label: string;
  href?: string;
}

/**
 * Breadcrumb trail for the header. Deep routes (an order, a product, a
 * training sub-group) get a real trail instead of the single flattened title
 * the old header showed, so you can always climb back out one level.
 */
export function breadcrumbsFor(pathname: string): Crumb[] {
  if (pathname === "/admin") return [{ label: "Today" }];

  const item = itemForPath(pathname);
  const crumbs: Crumb[] = [{ label: "Today", href: "/admin" }];

  if (!item) {
    crumbs.push({ label: titleForPath(pathname) });
    return crumbs;
  }

  // Any registry entry that is a strict parent of this one, shallowest first —
  // gives Store › Products for /admin/store/products/123.
  const ancestors = ADMIN_NAV_ITEMS.filter(
    (i) =>
      i !== item &&
      !i.exact &&
      i.href !== "/admin" &&
      item.href.startsWith(`${i.href}/`),
  ).sort((a, b) => a.href.length - b.href.length);

  for (const ancestor of ancestors) {
    crumbs.push({ label: ancestor.label, href: ancestor.href });
  }

  const isItemRoot = pathname === item.href;
  crumbs.push({ label: item.label, href: isItemRoot ? undefined : item.href });

  if (!isItemRoot) {
    // Whatever is left after the matched section — an id, "new", a sub-path.
    const rest = pathname.slice(item.href.length).split("/").filter(Boolean);
    const leaf = rest[rest.length - 1];
    if (leaf) {
      const looksLikeId = /^[0-9a-f-]{8,}$/i.test(leaf) || /^\d+$/.test(leaf);
      crumbs.push({ label: looksLikeId ? "Details" : prettify(leaf) });
    }
  }

  return crumbs;
}
