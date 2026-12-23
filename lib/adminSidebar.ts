// How the admin sidebar arranges the pages in lib/adminNav.
//
// adminNav is the registry: every page, its role, its words for the palette.
// This file only decides *where* each page sits in the desktop sidebar, so the
// whole admin fits on one screen without dropdowns:
//
//   - Pages are grouped into a handful of sections (Destiny One, Website,
//     Store, Team, Admin), each a plain heading with its rows always visible.
//   - A few families of pages (the announcements, the courses, HR) are one
//     sidebar row each. Their pages become tabs across the top of the page
//     instead (see clusterForPath and AdminHeader).
//
// It refers to pages by href rather than copying them, and
// tests/unit/admin-sidebar.spec.ts checks every listed page in the registry
// appears here exactly once, so a new page can't silently go missing from the
// sidebar.

import type { RoleFlags } from "@/lib/adminRoles";
import { ADMIN_NAV_ITEMS, canSee, isActive, type AdminNavItem } from "@/lib/adminNav";

/** A family of pages shown as one sidebar row and as tabs on the page. */
export interface SidebarCluster {
  key: string;
  label: string;
  icon: string;
  /** Page hrefs, in tab order. */
  hrefs: string[];
  /** Shorter tab names, where the registry label is long. Keyed by href. */
  tabLabels?: Record<string, string>;
}

/** A row is either one page (by href, optionally renamed) or a cluster. */
export type SidebarRowSpec = { href: string; label?: string } | { cluster: SidebarCluster };

export interface SidebarSectionSpec {
  /** null for the rows at the very top, above the first heading. */
  label: string | null;
  rows: SidebarRowSpec[];
}

export const ANNOUNCEMENTS_CLUSTER: SidebarCluster = {
  key: "announcements",
  label: "Announcements",
  icon: "campaign",
  hrefs: ["/admin/banner", "/admin/popup", "/admin/featured-event", "/admin/event-popup"],
};

export const COURSES_CLUSTER: SidebarCluster = {
  key: "courses",
  label: "Courses",
  icon: "event",
  hrefs: [
    "/admin/featured-course",
    "/admin/alpha",
    "/admin/bible-course",
    "/admin/cap-money",
    "/admin/recovery",
  ],
  tabLabels: { "/admin/featured-course": "Featured", "/admin/bible-course": "Bible Course" },
};

export const HR_CLUSTER: SidebarCluster = {
  key: "hr",
  label: "People and HR",
  icon: "badge",
  hrefs: [
    "/admin/hr",
    "/admin/hr/staff",
    "/admin/hr/leave",
    "/admin/hr/jobs",
    "/admin/hr/applications",
    "/admin/hr/documents",
    "/admin/hr/reviews",
    "/admin/hr/checklists",
  ],
  tabLabels: {
    "/admin/hr": "Overview",
    "/admin/hr/staff": "Staff",
    "/admin/hr/leave": "Leave",
    "/admin/hr/jobs": "Jobs",
    "/admin/hr/reviews": "Reviews",
  },
};

export const SIDEBAR_CLUSTERS: SidebarCluster[] = [ANNOUNCEMENTS_CLUSTER, COURSES_CLUSTER, HR_CLUSTER];

export const SIDEBAR_SECTIONS: SidebarSectionSpec[] = [
  {
    label: null,
    rows: [{ href: "/admin", label: "Today" }, { href: "/admin/inbox" }, { href: "/admin/schedule" }],
  },
  {
    label: "Destiny One",
    rows: [
      { href: "/admin/destiny-one", label: "Overview" },
      { href: "/admin/destiny-one/requests" },
      { href: "/admin/destiny-one/invites" },
      { href: "/admin/destiny-one/members" },
      { href: "/admin/destiny-one/communities" },
      { href: "/admin/destiny-one/safeguarding" },
      { href: "/admin/destiny-one/ministries" },
      { href: "/admin/destiny-one/checklists" },
      { href: "/admin/destiny-one/feedback" },
      { href: "/admin/destiny-one/settings" },
    ],
  },
  {
    label: "Website",
    rows: [
      { href: "/admin/posts" },
      { href: "/admin/sermons" },
      { cluster: ANNOUNCEMENTS_CLUSTER },
      { cluster: COURSES_CLUSTER },
      { href: "/admin/training" },
      { href: "/admin/links", label: "Links pages" },
      { href: "/admin/nfc", label: "NFC page" },
      { href: "/admin/redirects" },
      { href: "/admin/song-requests", label: "Song requests" },
      { href: "/admin/talent-show", label: "Talent show" },
    ],
  },
  {
    label: "Store",
    rows: [
      { href: "/admin/store" },
      { href: "/admin/store/orders" },
      { href: "/admin/store/hero", label: "Store hero" },
    ],
  },
  {
    label: "Team",
    rows: [{ cluster: HR_CLUSTER }, { href: "/admin/design" }],
  },
  {
    label: "Admin",
    rows: [
      { href: "/admin/users", label: "Users and access" },
      { href: "/admin/analytics" },
      { href: "/admin/audit", label: "Audit log" },
      { href: "/admin/status" },
      { href: "/admin/cache", label: "Refresh content" },
      { href: "/admin/onboarding" },
      { href: "/admin/help" },
    ],
  },
];

/* ── Resolved, role-filtered rows ─────────────────────────────────────────── */

export interface SidebarRow {
  key: string;
  label: string;
  icon: string;
  /** Where the row goes: the page, or a cluster's first page the viewer can open. */
  href: string;
  /** Every page this row stands for (one, or a cluster's visible pages). */
  items: AdminNavItem[];
  cluster?: SidebarCluster;
}

export interface SidebarSection {
  label: string | null;
  rows: SidebarRow[];
}

function itemByHref(href: string): AdminNavItem | undefined {
  return ADMIN_NAV_ITEMS.find((i) => i.href === href);
}

function resolveRow(spec: SidebarRowSpec, roles: RoleFlags): SidebarRow | null {
  if ("cluster" in spec) {
    const items = spec.cluster.hrefs
      .map(itemByHref)
      .filter((i): i is AdminNavItem => !!i && !i.unlisted && canSee(roles, i.role));
    if (items.length === 0) return null;
    return {
      key: spec.cluster.key,
      label: spec.cluster.label,
      icon: spec.cluster.icon,
      href: items[0].href,
      items,
      cluster: spec.cluster,
    };
  }
  const item = itemByHref(spec.href);
  if (!item || item.unlisted || !canSee(roles, item.role)) return null;
  return { key: item.href, label: spec.label ?? item.label, icon: item.icon, href: item.href, items: [item] };
}

/** The sidebar a given set of roles sees. Empty sections are dropped. */
export function sidebarFor(roles: RoleFlags): SidebarSection[] {
  return SIDEBAR_SECTIONS.map((section) => ({
    label: section.label,
    rows: section.rows
      .map((row) => resolveRow(row, roles))
      .filter((row): row is SidebarRow => row !== null),
  })).filter((section) => section.rows.length > 0);
}

/**
 * Which row a pathname belongs to. Longest matching href wins, so
 * /admin/store/orders/12 is Orders rather than Products.
 */
export function activeRowKey(sections: SidebarSection[], pathname: string): string | null {
  let best: string | null = null;
  let bestLength = -1;
  for (const section of sections) {
    for (const row of section.rows) {
      for (const item of row.items) {
        if (isActive(item, pathname) && item.href.length > bestLength) {
          bestLength = item.href.length;
          best = row.key;
        }
      }
    }
  }
  return best;
}

export interface ClusterTab {
  href: string;
  label: string;
  active: boolean;
}

/**
 * The tabs to show across the top of the page when it belongs to a cluster,
 * or null. Only pages the viewer can open become tabs, and a cluster the
 * viewer can see just one page of has no tabs at all.
 */
export function clusterForPath(
  pathname: string,
  roles: RoleFlags,
): { cluster: SidebarCluster; tabs: ClusterTab[] } | null {
  for (const cluster of SIDEBAR_CLUSTERS) {
    const items = cluster.hrefs
      .map(itemByHref)
      .filter((i): i is AdminNavItem => !!i && !i.unlisted && canSee(roles, i.role));
    // Longest match, so /admin/hr/staff is the Staff tab and not Overview.
    const current = items
      .filter((i) => isActive(i, pathname))
      .sort((a, b) => b.href.length - a.href.length)[0];
    if (!current) continue;
    if (items.length < 2) return null;
    return {
      cluster,
      tabs: items.map((i) => ({
        href: i.href,
        label: cluster.tabLabels?.[i.href] ?? i.label,
        active: i === current,
      })),
    };
  }
  return null;
}
