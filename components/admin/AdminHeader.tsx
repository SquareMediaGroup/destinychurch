"use client";

// The desktop admin toolbar: where you are, the tabs for a family of pages
// (announcements, courses, HR; see lib/adminSidebar), and the account tools.
//
// It used to render a single flattened title from a hand-maintained map, so a
// product editor said only "Admin › Store" with no way back up to Products. The
// trail now comes from lib/adminNav (one registry, shared with the sidebar,
// dashboard and palette) and every level above the current page is a link.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { breadcrumbsFor } from "@/lib/adminNav";
import { clusterForPath } from "@/lib/adminSidebar";
import { CommandTrigger, useAdminCommand } from "@/components/admin/AdminCommandPalette";
import { AdminThemeToggle } from "@/components/admin/AdminThemeToggle";
import { AdminNotificationBell } from "@/components/admin/AdminNotificationBell";
import { useAdminSession } from "@/lib/useAdminSession";

function initials(name: string | null, email: string | null): string {
  if (name) {
    const parts = name.trim().split(/\s+/);
    return `${parts[0]?.[0] ?? ""}${parts[1]?.[0] ?? ""}`.toUpperCase();
  }
  return (email?.[0] ?? "?").toUpperCase();
}

export default function AdminHeader() {
  const pathname = usePathname();
  const crumbs = breadcrumbsFor(pathname);
  const { openShortcuts } = useAdminCommand();
  const session = useAdminSession();
  const cluster = clusterForPath(pathname, session.roles);
  // "Dashboard" is implied by the sidebar, so the trail starts after it.
  const trail = crumbs.length > 1 ? crumbs.slice(1) : crumbs;

  return (
    <header className="sticky top-0 z-20 hidden min-h-[52px] flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-black/10 bg-[#fafafc]/85 px-6 py-2 backdrop-blur-xl dark:border-white/8 dark:bg-destiny-grey-900/85 md:flex">
      <div className="flex min-w-0 items-center gap-4">
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[13px]">
          {trail.map((crumb, i) => {
            const last = i === trail.length - 1;
            return (
              <span key={`${crumb.label}-${i}`} className="flex min-w-0 items-center gap-1.5">
                {i > 0 && (
                  <span
                    aria-hidden
                    className="material-symbols-rounded text-base text-black/25 dark:text-white/25"
                  >
                    chevron_right
                  </span>
                )}
                {crumb.href && !last ? (
                  <Link
                    href={crumb.href}
                    className="truncate font-medium text-black/50 transition hover:text-[#1d1d1f] dark:text-white/50 dark:hover:text-white"
                  >
                    {crumb.label}
                  </Link>
                ) : (
                  <span
                    aria-current={last ? "page" : undefined}
                    className="truncate text-[15px] font-bold text-[#1d1d1f] dark:text-white"
                  >
                    {crumb.label === "Dashboard" ? "Today" : crumb.label}
                  </span>
                )}
              </span>
            );
          })}
        </nav>

        {cluster && (
          <nav
            aria-label={cluster.cluster.label}
            className="flex flex-wrap rounded-lg bg-black/[0.06] p-0.5 dark:bg-white/10"
          >
            {cluster.tabs.map((tab) => (
              <Link
                key={tab.href}
                href={tab.href}
                aria-current={tab.active ? "page" : undefined}
                className={`h-[26px] rounded-md px-2.5 text-[12px] font-medium leading-[26px] transition ${
                  tab.active
                    ? "bg-white text-[#1d1d1f] shadow-[0_1px_2px_rgba(0,0,0,0.14)] dark:bg-white/20 dark:text-white"
                    : "text-[#1d1d1f]/80 hover:text-[#1d1d1f] dark:text-white/70 dark:hover:text-white"
                }`}
              >
                {tab.label}
              </Link>
            ))}
          </nav>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <CommandTrigger />
        <AdminNotificationBell />
        <AdminThemeToggle />
        <button
          type="button"
          onClick={openShortcuts}
          aria-label="Keyboard shortcuts"
          title="Keyboard shortcuts"
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-black/10 bg-white text-destiny-grey/45 transition hover:text-destiny-grey dark:border-white/10 dark:bg-destiny-grey-800 dark:text-white/45 dark:hover:text-white"
        >
          <span className="material-symbols-rounded text-lg" aria-hidden="true">keyboard</span>
        </button>
        <Link
          href="/"
          target="_blank"
          className="flex h-[30px] items-center gap-1.5 rounded-[7px] bg-black/[0.06] px-3 text-[13px] font-medium text-[#1d1d1f] transition hover:bg-black/10 dark:bg-white/10 dark:text-white dark:hover:bg-white/15"
        >
          <span className="material-symbols-rounded text-base" aria-hidden="true">open_in_new</span>
          View site
        </Link>
        <Link
          href="/admin/profile"
          aria-label="My profile"
          title="My profile"
          className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-black/10 bg-white text-xs font-black text-destiny-orange transition hover:border-destiny-orange/40 dark:border-white/10 dark:bg-destiny-grey-800"
        >
          {session.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={session.avatarUrl} alt="" className="h-full w-full object-cover" />
          ) : (
            initials(session.name, session.email)
          )}
        </Link>
      </div>
    </header>
  );
}
