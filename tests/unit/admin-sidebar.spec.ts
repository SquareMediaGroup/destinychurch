import { test, expect } from "@playwright/test";
import { ADMIN_NAV_ITEMS } from "../../lib/adminNav";
import { NO_ROLES, type RoleFlags } from "../../lib/adminRoles";
import {
  SIDEBAR_SECTIONS,
  activeRowKey,
  clusterForPath,
  sidebarFor,
} from "../../lib/adminSidebar";

/**
 * lib/adminSidebar arranges the registry's pages into the sidebar by href.
 * The registry is the source of truth, so the risk here is drift: a page added
 * to lib/adminNav but not placed in the sidebar would be unreachable except by
 * search.
 */

const roles = (...granted: (keyof RoleFlags)[]): RoleFlags => ({
  ...NO_ROLES,
  ...Object.fromEntries(granted.map((r) => [r, true])),
});

const placedHrefs = SIDEBAR_SECTIONS.flatMap((s) =>
  s.rows.flatMap((r) => ("cluster" in r ? r.cluster.hrefs : [r.href])),
);

test("every listed page in the registry is placed in the sidebar exactly once", () => {
  for (const item of ADMIN_NAV_ITEMS.filter((i) => !i.unlisted)) {
    expect(placedHrefs.filter((h) => h === item.href), item.href).toHaveLength(1);
  }
});

test("the sidebar only places pages that exist in the registry", () => {
  const known = new Set(ADMIN_NAV_ITEMS.map((i) => i.href));
  for (const href of placedHrefs) expect(known.has(href), href).toBe(true);
});

test("a role sees only its own sections, and no empty ones", () => {
  const sections = sidebarFor(roles("store_admin"));
  const hrefs = sections.flatMap((s) => s.rows.map((r) => r.href));
  expect(hrefs).toContain("/admin/store/orders");
  expect(hrefs).not.toContain("/admin/users");
  for (const s of sections) expect(s.rows.length).toBeGreaterThan(0);
});

test("a cluster row links to the first page the viewer can open", () => {
  // The sitewide banner is Super Admin only; an Event Admin lands on Popup.
  const rows = sidebarFor(roles("event_admin")).flatMap((s) => s.rows);
  expect(rows.find((r) => r.key === "announcements")?.href).toBe("/admin/popup");
});

test("deep pages highlight the right row", () => {
  const sections = sidebarFor(roles("super_admin"));
  expect(activeRowKey(sections, "/admin/store/orders/123")).toBe("/admin/store/orders");
  expect(activeRowKey(sections, "/admin/hr/leave")).toBe("hr");
  expect(activeRowKey(sections, "/admin")).toBe("/admin");
});

test("cluster tabs show for the viewer's pages, with the current one active", () => {
  const hr = clusterForPath("/admin/hr/staff", roles("hr_admin"));
  expect(hr?.tabs.find((t) => t.active)?.href).toBe("/admin/hr/staff");
  expect(hr?.tabs.filter((t) => t.active)).toHaveLength(1);

  expect(clusterForPath("/admin/posts", roles("super_admin"))).toBeNull();
});
