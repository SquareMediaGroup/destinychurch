"use client";

// The admin sidebar, in the Apple-style layout from the December 2026 admin
// refresh. What it lists comes from lib/adminNav (the registry) arranged by
// lib/adminSidebar (sections, and the families of pages that are one row here
// and tabs on the page).
//
// Every section is always open: no dropdowns to remember or hunt through.
// The footer carries the health light (open incidents on the status page) and
// who you're signed in as.
//
// Below md this renders only a slim top bar: the logo, where you are, search,
// the theme toggle and an account button. Navigation itself lives in
// AdminTabBar. The account sheet keeps "View site" and Sign out reachable on
// a phone.

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { breadcrumbsFor, canSee } from "@/lib/adminNav";
import { activeRowKey, sidebarFor, type SidebarSection } from "@/lib/adminSidebar";
import { useAdminSession } from "@/lib/useAdminSession";
import { HEALTH_DOT, healthLabel, useAdminHealth } from "@/lib/useAdminHealth";
import { STATUS_PAGE_URL } from "@/lib/outage";
import { CommandTrigger, CommandTriggerIcon } from "@/components/admin/AdminCommandPalette";
import { AdminThemeToggle } from "@/components/admin/AdminThemeToggle";
import { Sheet } from "@/components/admin/Sheet";

/** The admin accent: Destiny orange, darkened so white text on it is readable. */
const ACCENT_BG = "bg-[#c2560a]";
const ACCENT_TEXT = "text-[#c2560a] dark:text-[#ff9f5a]";

function initials(name: string | null, email: string | null): string {
  if (name) {
    const parts = name.trim().split(/\s+/);
    return `${parts[0]?.[0] ?? ""}${parts[1]?.[0] ?? ""}`.toUpperCase();
  }
  return (email?.[0] ?? "?").toUpperCase();
}

export default function AdminSidebar() {
  const pathname = usePathname();
  const [accountOpen, setAccountOpen] = useState(false);
  const session = useAdminSession();
  const { roles, email, name, avatarUrl } = session;
  const sections = sidebarFor(roles);
  // The mobile bar has no breadcrumbs to hide behind a menu the way the desktop
  // header does, and below md there was previously nothing on screen saying
  // where you were at all. The last crumb is the page; the ones before it are
  // the way back out.
  const crumbs = breadcrumbsFor(pathname);

  return (
    <>
      {/* ── Desktop sidebar ───────────────────────────────────────────── */}
      <aside className="hidden md:sticky md:top-0 md:flex md:h-screen md:w-64 md:shrink-0 md:flex-col md:border-r md:border-black/[0.08] md:bg-[#f2f2f4] dark:md:border-white/8 dark:md:bg-destiny-grey-800">
        <SidebarContents
          sections={sections}
          pathname={pathname}
          email={email}
          name={name}
          avatarUrl={avatarUrl}
          canOpenStatus={canSee(roles, "site_admin")}
        />
      </aside>

      {/* ── Mobile top bar ────────────────────────────────────────────── */}
      {/* Navigation itself is AdminTabBar, pinned to the bottom of the screen —
          this bar is identity, place and the two things that have nowhere else
          to live on a phone. */}
      <div className="sticky top-0 z-30 flex flex-col gap-1.5 border-b border-black/8 bg-white px-4 py-3 dark:border-white/8 dark:bg-destiny-grey-800 md:hidden">
        <div className="flex items-center justify-between">
          {/* -ml-[15px]: the logo SVG has ~15px of transparent padding baked in
              before the mark starts, so object-left alone still left the
              wordmark sitting visibly right of the breadcrumb text below it. */}
          <Link href="/admin" className="relative -ml-[15px] h-7 w-[130px]">
            <Image
              src="/img/brand/Destiny SVG Logos/Destiny Full Logo SVG/Full Logo Colour.svg"
              alt="Destiny Church Admin"
              fill
              sizes="130px"
              className="object-contain object-left dark:hidden"
            />
            <Image
              src="/img/brand/Destiny SVG Logos/Destiny Full Logo SVG/Full Logo White.svg"
              alt="Destiny Church Admin"
              fill
              sizes="130px"
              className="hidden object-contain object-left dark:block"
            />
          </Link>
          <div className="flex items-center gap-2">
            <CommandTriggerIcon />
            <AdminThemeToggle />
            <button
              onClick={() => setAccountOpen(true)}
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#f5f7fa] text-destiny-grey dark:bg-white/5 dark:text-white"
              aria-label="Account"
              aria-haspopup="dialog"
            >
              <span className="material-symbols-rounded text-xl" aria-hidden="true">account_circle</span>
            </button>
          </div>
        </div>

        {crumbs.length > 0 && (
          <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1 text-xs">
            {crumbs.map((crumb, i) => {
              const last = i === crumbs.length - 1;
              return (
                <span key={`${crumb.label}-${i}`} className="flex min-w-0 items-center gap-1">
                  {i > 0 && (
                    <span
                      aria-hidden
                      className="material-symbols-rounded text-sm text-destiny-grey/25 dark:text-white/25"
                    >
                      chevron_right
                    </span>
                  )}
                  {crumb.href && !last ? (
                    <Link
                      href={crumb.href}
                      className="truncate font-bold text-destiny-grey/40 dark:text-white/40"
                    >
                      {crumb.label}
                    </Link>
                  ) : (
                    <span className="truncate font-bold text-destiny-grey dark:text-white">
                      {crumb.label}
                    </span>
                  )}
                </span>
              );
            })}
          </nav>
        )}
      </div>

      {/* ── Mobile account sheet ──────────────────────────────────────────
          Who you are, and the two actions that used to sit at the foot of the
          hamburger drawer. Sign out has to keep a home on mobile. */}
      {accountOpen && (
        <Sheet
          title="Account"
          subtitle={email ?? undefined}
          detent="auto"
          onClose={() => setAccountOpen(false)}
        >
          <div className="flex flex-col p-2">
            <Link
              href="/"
              target="_blank"
              onClick={() => setAccountOpen(false)}
              className="flex items-center gap-3 rounded-2xl px-3 py-3 text-sm font-bold text-destiny-grey transition hover:bg-[#f5f7fa] dark:text-white dark:hover:bg-white/5"
            >
              <span className="material-symbols-rounded text-xl" aria-hidden="true">open_in_new</span>
              View site
            </Link>
            <form action="/api/admin/logout" method="POST">
              <button
                type="submit"
                className="flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-sm font-bold text-destiny-grey transition hover:bg-[#f5f7fa] dark:text-white dark:hover:bg-white/5"
              >
                <span className="material-symbols-rounded text-xl" aria-hidden="true">logout</span>
                Sign out
              </button>
            </form>
          </div>
        </Sheet>
      )}

    </>
  );
}

function SidebarContents({
  sections,
  pathname,
  email,
  name,
  avatarUrl,
  canOpenStatus,
}: {
  sections: SidebarSection[];
  pathname: string;
  email: string | null;
  name: string | null;
  avatarUrl: string | null;
  canOpenStatus: boolean;
}) {
  const activeKey = activeRowKey(sections, pathname);
  const health = useAdminHealth();
  const dot = HEALTH_DOT[health?.state ?? "loading"];
  const statusLabel = healthLabel(health);
  const statusTitle = health?.title ? `${statusLabel}: ${health.title}` : statusLabel;

  const rowClass = (active: boolean) =>
    `flex h-8 items-center gap-2.5 rounded-lg px-2.5 text-[13px] font-medium transition ${
      active
        ? `${ACCENT_BG} text-white`
        : "text-[#1d1d1f] hover:bg-black/[0.05] dark:text-white/85 dark:hover:bg-white/5"
    }`;

  return (
    <div className="flex h-full flex-col">
      {/* Logo */}
      <div className="flex items-center px-5 pb-3 pt-5">
        <Link href="/admin" className="relative h-7 w-[140px]">
          <Image
            src="/img/brand/Destiny SVG Logos/Destiny Full Logo SVG/Full Logo Colour.svg"
            alt="Destiny Church Admin"
            fill
            sizes="140px"
            className="object-contain object-left dark:hidden"
          />
          <Image
            src="/img/brand/Destiny SVG Logos/Destiny Full Logo SVG/Full Logo White.svg"
            alt="Destiny Church Admin"
            fill
            sizes="140px"
            className="hidden object-contain object-left dark:block"
          />
        </Link>
      </div>

      {/* Search: the sidebar is where people look for it first */}
      <div className="mb-2 px-3">
        <CommandTrigger className="w-full justify-start" />
      </div>

      <nav
        aria-label="Admin sections"
        data-tour="sidebar"
        className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3 pb-3"
      >
        {sections.map((section) => (
          <div key={section.label ?? "top"} className="flex flex-col gap-px">
            {section.label && (
              <h2 className="mb-1 mt-4 px-2.5 text-[11px] font-semibold text-black/45 dark:text-white/45">
                {section.label}
              </h2>
            )}
            {section.rows.map((row) => {
              const active = row.key === activeKey;
              return (
                <Link
                  key={row.key}
                  href={row.href}
                  aria-current={active ? "page" : undefined}
                  className={rowClass(active)}
                >
                  <span
                    className={`material-symbols-rounded text-[18px] ${active ? "text-white" : ACCENT_TEXT}`}
                    aria-hidden="true"
                  >
                    {row.icon}
                  </span>
                  <span className="truncate">{row.label}</span>
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Footer: health light, who you are, view site, sign out */}
      <div className="flex flex-col gap-1 border-t border-black/[0.08] px-3 py-3 dark:border-white/8">
        <Link
          href={canOpenStatus ? "/admin/status" : STATUS_PAGE_URL}
          target={canOpenStatus ? undefined : "_blank"}
          title={statusTitle}
          className="flex h-8 items-center gap-2.5 rounded-lg px-2.5 text-[12px] text-black/55 transition hover:bg-black/[0.05] dark:text-white/55 dark:hover:bg-white/5"
        >
          <span className={`h-2 w-2 shrink-0 rounded-full ${dot}`} aria-hidden="true" />
          <span className="truncate">{statusLabel}</span>
        </Link>
        <Link
          href="/admin/profile"
          className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 transition hover:bg-black/[0.05] dark:hover:bg-white/5"
        >
          <span className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-black/[0.08] text-[11px] font-semibold text-[#48484a] dark:bg-white/10 dark:text-white/70">
            {avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={avatarUrl} alt="" className="h-full w-full object-cover" />
            ) : (
              initials(name, email)
            )}
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-[13px] font-medium text-[#1d1d1f] dark:text-white">
              {name ?? "My profile"}
            </span>
            {email && (
              <span className="truncate text-[11px] text-black/45 dark:text-white/45" title={email}>
                {email}
              </span>
            )}
          </span>
        </Link>
        <div className="flex gap-1">
          <Link
            href="/"
            target="_blank"
            className="flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg text-[12px] font-medium text-black/55 transition hover:bg-black/[0.05] dark:text-white/55 dark:hover:bg-white/5"
          >
            <span className="material-symbols-rounded text-[16px]" aria-hidden="true">open_in_new</span>
            View site
          </Link>
          <form action="/api/admin/logout" method="POST" className="flex flex-1">
            <button
              type="submit"
              className="flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg text-[12px] font-medium text-black/55 transition hover:bg-black/[0.05] dark:text-white/55 dark:hover:bg-white/5"
            >
              <span className="material-symbols-rounded text-[16px]" aria-hidden="true">logout</span>
              Sign out
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
