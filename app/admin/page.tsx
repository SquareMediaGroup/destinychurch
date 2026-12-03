"use client";

// The admin dashboard.
//
// Three things were wrong with the old version and all three are fixed here:
//
//  1. The "Manage" grid was hand-written and had drifted — it listed Redirects
//     and the five course pages and nothing else, so Posts, Training, Store,
//     Announcements and Users were reachable only through the sidebar. It now
//     comes from lib/adminNav, role-filtered, so it can never fall behind.
//  2. Every visitor fetched every section's data, including sections their role
//     can't open, producing a row of 403s and empty cards. Fetches are now
//     gated on the signed-in roles.
//  3. It showed counts but never what needed doing. "Needs attention" surfaces
//     the handful of states someone actually opens the admin to deal with —
//     orders waiting to be fulfilled, stock about to run out, drafts left
//     unpublished, a banner still live after the event.

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  visibleGroups,
  visibleQuickActions,
  ADMIN_NAV_ITEMS,
  type AdminNavItem,
} from "@/lib/adminNav";
import { useAdminSession, clearAdminSessionCache } from "@/lib/useAdminSession";
import { useAdminRecents } from "@/lib/adminRecents";
import { CommandTrigger } from "@/components/admin/AdminCommandPalette";
import { FailNote, MetricCard, primaryBtn } from "@/components/admin/AdminUI";
import { sidebarFor, type SidebarRow } from "@/lib/adminSidebar";

const gbp = new Intl.NumberFormat("en-GB", {
  style: "currency",
  currency: "GBP",
  maximumFractionDigits: 0,
});

interface Snapshot {
  redirects: { total: number; active: number } | null;
  courses: { total: number; upcoming: number } | null;
  banner: { active: boolean; message: string } | null;
  popup: { active: boolean; title: string } | null;
  posts: { total: number; drafts: number } | null;
  shop: {
    totalProducts: number;
    drafts: number;
    totalStock: number;
    lowStock: { id: string; name: string; units: number }[];
    soldThisYearPennies: number;
    pendingOrders: number;
    paidUnfulfilled: number;
  } | null;
  /** Something the viewer may see couldn't be read (app/api/admin/dashboard). */
  failed?: boolean;
}

const EMPTY: Snapshot = {
  redirects: null,
  courses: null,
  banner: null,
  popup: null,
  posts: null,
  shop: null,
};

/**
 * Today's date, assembled field by field.
 *
 * Formatting the whole date in one `toLocaleDateString` call caused a real
 * hydration error: Node and Chrome ship different ICU versions, and their en-GB
 * long-date patterns disagree about the comma after the weekday ("Monday, 17
 * August" vs "Monday 17 August"). React saw mismatched text and threw away the
 * whole client tree on every dashboard load. The individual field names are
 * stable across ICU versions — only the pattern that joins them isn't — so we
 * join them ourselves.
 */
function formatToday(now = new Date()): string {
  // Every field in London time: the server renders in UTC, so between midnight
  // and 1am BST it and the browser otherwise disagreed on the day.
  const part = (opts: Intl.DateTimeFormatOptions) =>
    now.toLocaleDateString("en-GB", { ...opts, timeZone: "Europe/London" });
  return `${part({ weekday: "long" })} ${part({ day: "numeric" })} ${part({ month: "long" })} ${part({ year: "numeric" })}`;
}

/** Fetch that resolves to null instead of throwing, so one 403 can't blank the page. */
async function getJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

/**
 * "Since your last visit" trend, for the one metric here where more is
 * unambiguously good: revenue. Every other card on this page either already
 * carries a more specific chip (drafts, total, low stock — see the `chip`
 * props below) or has no natural "more is better" reading (more orders to
 * fulfil isn't good news the way more sales is), so this doesn't try to force
 * a trend arrow onto numbers where up and down don't mean anything on their
 * own.
 *
 * Deliberately a localStorage diff against this browser's last visit, not a
 * calendar-aligned week-over-week figure — there's no historical snapshot
 * table for dashboard metrics, and standing one up purely for a trend arrow
 * would be a lot of new backend for a visual-polish detail. The chip's title
 * says so, so it doesn't read as a proper analytics number.
 */
const DASHBOARD_SNAPSHOT_KEY = "dc-admin-dashboard-snapshot";

function readLastSoldPennies(): number | null {
  try {
    const raw = window.localStorage.getItem(DASHBOARD_SNAPSHOT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { soldThisYearPennies?: number };
    return typeof parsed.soldThisYearPennies === "number" ? parsed.soldThisYearPennies : null;
  } catch {
    return null;
  }
}

function writeLastSoldPennies(soldThisYearPennies: number) {
  try {
    window.localStorage.setItem(
      DASHBOARD_SNAPSHOT_KEY,
      JSON.stringify({ soldThisYearPennies }),
    );
  } catch {
    // Private browsing — the trend just won't have a "last visit" to compare to.
  }
}

export default function AdminDashboard() {
  const { roles, loaded } = useAdminSession();
  const { recents } = useAdminRecents();
  const [snapshot, setSnapshot] = useState<Snapshot>(EMPTY);
  const [loading, setLoading] = useState(true);
  /** The summary numbers couldn't be fetched; say so instead of showing nothing. */
  const [snapshotFailed, setSnapshotFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  /** Pennies sold since the last time this browser loaded the dashboard. */
  const [soldDeltaPennies, setSoldDeltaPennies] = useState<number | null>(null);
  // Middleware bounces here with ?forbidden=1 when someone opens a section
  // their role can't reach. Read straight from the router — it's derived, not
  // state.
  const forbidden = useSearchParams().get("forbidden") === "1";

  useEffect(() => {
    if (!loaded) return;
    let cancelled = false;

    (async () => {
      const data = await getJson<Snapshot>("/api/admin/dashboard");
      if (cancelled) return;

      setSnapshotFailed(data === null || Boolean(data.failed));
      const next: Snapshot = data ?? EMPTY;
      if (next.shop) {
        const lastSold = readLastSoldPennies();
        setSoldDeltaPennies(
          lastSold === null ? null : next.shop.soldThisYearPennies - lastSold,
        );
        writeLastSoldPennies(next.shop.soldThisYearPennies);
      }
      setSnapshot(next);
      setLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [loaded, roles, attempt]);

  /* ── Needs attention ─────────────────────────────────────────────────── */

  const alerts = useMemo(() => {
    const out: {
      icon: string;
      tone: "orange" | "blue" | "red";
      text: string;
      href: string;
      cta: string;
    }[] = [];
    const { shop, posts, banner } = snapshot;

    if (shop?.paidUnfulfilled) {
      out.push({
        icon: "local_shipping",
        tone: "blue",
        text: `${shop.paidUnfulfilled} paid order${shop.paidUnfulfilled === 1 ? "" : "s"} waiting to be fulfilled`,
        href: "/admin/store/orders?status=paid",
        cta: "Fulfil",
      });
    }
    if (shop?.pendingOrders) {
      out.push({
        icon: "hourglass_top",
        tone: "orange",
        text: `${shop.pendingOrders} order${shop.pendingOrders === 1 ? "" : "s"} still pending payment`,
        href: "/admin/store/orders?status=pending",
        cta: "Review",
      });
    }
    if (shop?.lowStock.length) {
      out.push({
        icon: "inventory",
        tone: "red",
        text:
          shop.lowStock.length === 1
            ? `${shop.lowStock[0].name} is down to ${shop.lowStock[0].units} in stock`
            : `${shop.lowStock.length} published products are low on stock`,
        href: "/admin/store?stock=low",
        cta: "Restock",
      });
    }
    if (posts?.drafts) {
      out.push({
        icon: "edit_note",
        tone: "orange",
        text: `${posts.drafts} post${posts.drafts === 1 ? "" : "s"} still in draft`,
        href: "/admin/posts?status=draft",
        cta: "Open",
      });
    }
    if (banner?.active) {
      out.push({
        icon: "campaign",
        tone: "orange",
        text: `The sitewide banner is live: “${banner.message.slice(0, 70)}${banner.message.length > 70 ? "…" : ""}”`,
        href: "/admin/banner",
        cta: "Edit",
      });
    }
    return out;
  }, [snapshot]);

  /* ── Recents ─────────────────────────────────────────────────────────── */

  const recentItems = useMemo(() => {
    const allowed = new Set(
      visibleGroups(roles)
        .flatMap((g) => g.items)
        .map((i) => i.href),
    );
    return recents
      .map((href) => ADMIN_NAV_ITEMS.find((i) => i.href === href))
      .filter((i): i is AdminNavItem => Boolean(i && allowed.has(i.href)))
      .slice(0, 5);
  }, [recents, roles]);

  const sections = sidebarFor(roles);
  const quickActions = visibleQuickActions(roles);
  const busy = loading || !loaded;

  const today = formatToday();

  return (
    <div className="mx-auto max-w-6xl px-6 py-8 md:px-8 md:py-10">
      {forbidden && (
        <FailNote className="mb-6" title="You don't have access to that section.">
          Ask a Super Admin if you need it. Everything you can open is in the sidebar.
        </FailNote>
      )}

      {/* Header */}
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-1 text-[13px] font-medium text-[#6e6e73] dark:text-white/50">
            {today}
          </p>
          <h1 className="text-[28px] font-bold tracking-tight text-[#1d1d1f] dark:text-white">
            Today
          </h1>
          <p className="mt-1 text-sm text-[#6e6e73] dark:text-white/55">
            What needs you, then everything you look after.
          </p>
        </div>
        <CommandTrigger className="md:hidden" />
      </div>

      <AvatarNudge />

      {/* Needs attention */}
      {!busy && alerts.length > 0 && (
        <section className="mb-10">
          <h2 className="mb-2.5 text-[17px] font-semibold text-[#1d1d1f] dark:text-white">
            Needs attention
          </h2>
          <ul className="overflow-hidden rounded-2xl bg-white shadow-[0_0_0_0.5px_rgba(0,0,0,0.06),0_1px_3px_rgba(0,0,0,0.05)] dark:bg-destiny-grey-800">
            {alerts.map((alert) => (
              <li key={alert.text} className="border-black/[0.08] dark:border-white/8 [&+&]:border-t">
                <Link
                  href={alert.href}
                  className="group flex min-h-[52px] items-center gap-3 px-4 py-2.5 transition hover:bg-black/[0.03] dark:hover:bg-white/5"
                >
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                      alert.tone === "red"
                        ? "bg-destiny-red/10 text-destiny-red"
                        : alert.tone === "blue"
                          ? "bg-destiny-blue/10 text-destiny-blue"
                          : "bg-destiny-orange/10 text-destiny-orange"
                    }`}
                  >
                    <span className="material-symbols-rounded text-xl" aria-hidden="true">{alert.icon}</span>
                  </span>
                  <p className="min-w-0 flex-1 text-sm font-medium text-[#1d1d1f] dark:text-white">
                    {alert.text}
                  </p>
                  <span className="shrink-0 text-[13px] font-semibold text-[#c2560a] dark:text-[#ff9f5a]">
                    {alert.cta}
                  </span>
                  <span className="material-symbols-rounded shrink-0 text-base text-destiny-grey/25 transition group-hover:text-destiny-orange dark:text-white/25" aria-hidden="true">
                    arrow_forward
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {snapshotFailed && !busy && (
        <FailNote
          className="mb-10"
          title="Couldn't load today's numbers."
          action={
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                setAttempt((n) => n + 1);
              }}
              className="rounded-lg bg-black/[0.07] px-3 py-1.5 text-[13px] font-semibold transition hover:bg-black/[0.12] dark:bg-white/10"
            >
              Try again
            </button>
          }
        >
          Every section below still opens as normal.
        </FailNote>
      )}

      {/* Metrics — only the sections this admin can actually open */}
      {(busy ||
        snapshot.posts !== null ||
        snapshot.redirects !== null ||
        snapshot.courses !== null ||
        snapshot.popup !== null) && (
      <section className="mb-10">
        <h2 className="mb-2.5 text-[17px] font-semibold text-[#1d1d1f] dark:text-white">
          At a glance
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {snapshot.posts !== null || busy ? (
            <MetricCard
              href="/admin/posts"
              icon="article"
              iconColor="text-destiny-purple"
              iconBg="bg-destiny-purple/10"
              label="Published posts"
              loading={busy}
              value={(snapshot.posts?.total ?? 0) - (snapshot.posts?.drafts ?? 0)}
              chip={
                snapshot.posts?.drafts
                  ? { text: `${snapshot.posts.drafts} draft`, tone: "muted" }
                  : undefined
              }
            />
          ) : null}
          {snapshot.redirects !== null || busy ? (
            <MetricCard
              href="/admin/redirects"
              icon="alt_route"
              iconColor="text-destiny-blue"
              iconBg="bg-destiny-blue/10"
              label="Active redirects"
              loading={busy}
              value={snapshot.redirects?.active ?? 0}
              chip={
                snapshot.redirects
                  ? { text: `${snapshot.redirects.total} total`, tone: "muted" }
                  : undefined
              }
            />
          ) : null}
          {snapshot.courses !== null || busy ? (
            <MetricCard
              href="/admin/alpha"
              icon="event"
              iconColor="text-destiny-green"
              iconBg="bg-destiny-green/10"
              label="Upcoming course dates"
              loading={busy}
              value={snapshot.courses?.upcoming ?? 0}
              chip={
                snapshot.courses
                  ? { text: `${snapshot.courses.total} total`, tone: "muted" }
                  : undefined
              }
            />
          ) : null}
          {snapshot.popup !== null || busy ? (
            <MetricCard
              href="/admin/popup"
              icon="ad"
              iconColor={snapshot.popup?.active ? "text-destiny-orange" : "text-destiny-grey/40 dark:text-white/40"}
              iconBg={snapshot.popup?.active ? "bg-destiny-orange/10" : "bg-black/5 dark:bg-white/10"}
              label="Popup"
              loading={busy}
              value={snapshot.popup?.active ? "Live" : "Off"}
              valueClass={
                snapshot.popup?.active
                  ? "text-destiny-grey dark:text-white"
                  : "text-destiny-grey/40 dark:text-white/40"
              }
            />
          ) : null}
        </div>
      </section>
      )}

      {/* Shop */}
      {(snapshot.shop !== null || busy) && (
        <section className="mb-10">
          <h2 className="mb-2.5 text-[17px] font-semibold text-[#1d1d1f] dark:text-white">
            Shop
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard
              href="/admin/store"
              icon="inventory_2"
              iconColor="text-destiny-orange"
              iconBg="bg-destiny-orange/10"
              label="Products"
              loading={busy}
              value={snapshot.shop?.totalProducts ?? 0}
              chip={
                snapshot.shop?.drafts
                  ? { text: `${snapshot.shop.drafts} draft`, tone: "muted" }
                  : undefined
              }
            />
            <MetricCard
              href="/admin/store"
              icon="package_2"
              iconColor="text-destiny-blue"
              iconBg="bg-destiny-blue/10"
              label="Units in stock"
              loading={busy}
              value={snapshot.shop?.totalStock ?? 0}
              chip={
                snapshot.shop?.lowStock.length
                  ? { text: `${snapshot.shop.lowStock.length} low`, tone: "down" }
                  : undefined
              }
            />
            <MetricCard
              href="/admin/store/orders?status=paid"
              icon="local_shipping"
              iconColor="text-destiny-purple"
              iconBg="bg-destiny-purple/10"
              label="To fulfil"
              loading={busy}
              value={snapshot.shop?.paidUnfulfilled ?? 0}
            />
            <MetricCard
              href="/admin/store/orders"
              icon="payments"
              iconColor="text-destiny-green"
              iconBg="bg-destiny-green/10"
              label={`Sold in ${new Date().getFullYear()}`}
              loading={busy}
              value={
                snapshot.shop ? gbp.format(snapshot.shop.soldThisYearPennies / 100) : "£0"
              }
              chip={
                soldDeltaPennies !== null && soldDeltaPennies !== 0
                  ? {
                      text: `${soldDeltaPennies > 0 ? "+" : "−"}${gbp.format(
                        Math.abs(soldDeltaPennies) / 100,
                      )}`,
                      tone: soldDeltaPennies > 0 ? "up" : "down",
                      title: "Since your last visit to this dashboard, in this browser",
                    }
                  : undefined
              }
            />
          </div>
        </section>
      )}

      {/* Jump back in */}
      {recentItems.length > 0 && (
        <section className="mb-10">
          <h2 className="mb-2.5 text-[17px] font-semibold text-[#1d1d1f] dark:text-white">
            Jump back in
          </h2>
          <div className="flex flex-wrap gap-2">
            {recentItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="flex h-9 items-center gap-2 rounded-lg bg-white px-3 text-[13px] font-medium text-[#1d1d1f] shadow-[0_0_0_0.5px_rgba(0,0,0,0.08),0_1px_2px_rgba(0,0,0,0.05)] transition hover:bg-black/[0.03] dark:bg-destiny-grey-800 dark:text-white"
              >
                <span className="material-symbols-rounded text-[18px] text-[#c2560a] dark:text-[#ff9f5a]" aria-hidden="true">
                  {item.icon}
                </span>
                {item.label}
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Quick actions */}
      {quickActions.length > 0 && (
        <section className="mb-10">
          <h2 className="mb-2.5 text-[17px] font-semibold text-[#1d1d1f] dark:text-white">
            Quick actions
          </h2>
          <div className="flex flex-wrap gap-2">
            {quickActions.map((action) => (
              <Link
                key={action.id}
                href={action.href}
                target={action.external ? "_blank" : undefined}
                rel={action.external ? "noreferrer" : undefined}
                className="flex h-9 items-center gap-2 rounded-lg bg-white px-3 text-[13px] font-medium text-[#1d1d1f] shadow-[0_0_0_0.5px_rgba(0,0,0,0.08),0_1px_2px_rgba(0,0,0,0.05)] transition hover:bg-black/[0.03] dark:bg-destiny-grey-800 dark:text-white"
              >
                <span className="material-symbols-rounded text-[18px] text-[#c2560a] dark:text-[#ff9f5a]" aria-hidden="true">
                  {action.icon}
                </span>
                {action.label}
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Everything, straight from the registry */}
      <section className="space-y-6">
        <h2 className="text-[17px] font-semibold text-[#1d1d1f] dark:text-white">
          Manage
        </h2>
        {sections.map((section) => {
          const rows = section.rows.filter((row) => row.href !== "/admin");
          if (rows.length === 0) return null;
          return (
            <div key={section.label ?? "top"}>
              {section.label && (
                <p className="mb-2 text-[13px] font-semibold text-[#6e6e73] dark:text-white/50">
                  {section.label}
                </p>
              )}
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {rows.map((row) => (
                  <SectionCard key={row.key} row={row} />
                ))}
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
}

function SectionCard({ row }: { row: SidebarRow }) {
  // A cluster row (Announcements, Courses, HR) describes itself by its pages.
  const description =
    row.items.length > 1 ? row.items.map((i) => i.label).join(", ") : row.items[0]?.description;
  return (
    <Link
      href={row.href}
      className="group flex items-start gap-3 rounded-2xl bg-white p-4 shadow-[0_0_0_0.5px_rgba(0,0,0,0.06),0_1px_3px_rgba(0,0,0,0.05)] transition hover:bg-black/[0.02] dark:bg-destiny-grey-800"
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#c2560a]/10 text-[#c2560a] dark:text-[#ff9f5a]">
        <span className="material-symbols-rounded text-[20px]" aria-hidden="true">{row.icon}</span>
      </span>
      <div className="min-w-0">
        <p className="mb-0.5 text-sm font-semibold text-[#1d1d1f] dark:text-white">{row.label}</p>
        <p className="text-[13px] leading-snug text-[#6e6e73] dark:text-white/50">{description}</p>
      </div>
    </Link>
  );
}

function dismissedKey(adminId: string): string {
  return `dc-admin-avatar-prompt-dismissed:${adminId}`;
}

// A one-time onboarding nudge, mirroring the portal's, shown until an admin
// either uploads a picture or dismisses it.
function AvatarNudge() {
  const session = useAdminSession();
  const fileInput = useRef<HTMLInputElement>(null);
  const [dismissed, setDismissed] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!session.loaded || !session.id) return;
    try {
      setDismissed(localStorage.getItem(dismissedKey(session.id)) === "1");
    } catch {
      setDismissed(false);
    }
  }, [session.loaded, session.id]);

  function dismiss() {
    setDismissed(true);
    if (!session.id) return;
    try {
      localStorage.setItem(dismissedKey(session.id), "1");
    } catch {
      // localStorage may be unavailable (private browsing) — dismissing
      // just won't persist across reloads, which is fine.
    }
  }

  async function handleSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setBusy(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/admin/me/avatar", { method: "POST", body: form });
      if (res.ok) {
        clearAdminSessionCache();
        dismiss();
      }
    } finally {
      setBusy(false);
    }
  }

  if (!session.loaded || session.avatarUrl || dismissed) return null;

  return (
    <div className="mb-8 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-white p-4 shadow-[0_0_0_0.5px_rgba(0,0,0,0.06),0_1px_3px_rgba(0,0,0,0.05)] dark:bg-destiny-grey-800">
      <div>
        <p className="font-bold text-destiny-grey dark:text-white">Add a profile picture</p>
        <p className="mt-0.5 text-sm text-destiny-grey/60 dark:text-white/60">
          Help your teammates recognise you around the admin.
        </p>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => fileInput.current?.click()}
          className={primaryBtn}
        >
          {busy ? "Uploading…" : "Add picture"}
        </button>
        <button
          type="button"
          onClick={dismiss}
          className="rounded-lg px-3 py-2 text-sm font-medium text-[#6e6e73] transition hover:text-[#1d1d1f] dark:text-white/50 dark:hover:text-white"
        >
          Skip for now
        </button>
        <input
          ref={fileInput}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="hidden"
          onChange={handleSelect}
        />
      </div>
    </div>
  );
}
