// The sidebar for every area but Messages: Today's pages, or the sections of
// the area that's open.

import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/Icon";
import { ADMIN_SECTIONS, AREA_LABELS, HUBS, isAdmin, visible } from "@/lib/areas";
import { areaOf, nav, useNav, type AdminPage, type HubArea, type TodayPage, type View } from "@/lib/nav";
import { useReady } from "@/lib/session";
import { useHealth } from "@/lib/siteData";
import { useWaiting } from "@/lib/waiting";

function Row({ icon, label, current = false, count = 0, quiet = false, onClick }: { icon: IconName; label: string; current?: boolean; count?: number; quiet?: boolean; onClick: () => void }) {
  return (
    <button className="row side-row" aria-current={current ? "page" : undefined} onClick={onClick}>
      <Icon name={icon} color="var(--text2)" />
      <span className="ellipsis" style={{ flex: 1 }}>{label}</span>
      {count > 0 && <span className={`badge${quiet ? " quiet" : ""}`}>{count}</span>}
    </button>
  );
}

function Group({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 1 }}>
      {label && <div className="label-caps" style={{ height: 34, display: "flex", alignItems: "flex-end", padding: "0 8px 6px" }}>{label}</div>}
      {children}
    </div>
  );
}

const HEALTH = {
  ok: { text: "Website: all working", color: "#2e8b57" },
  degraded: { text: "Website: some problems", color: "var(--orange)" },
  down: { text: "Website: something's down", color: "#c2291e" },
  maintenance: { text: "Website: maintenance", color: "var(--orange)" },
  unknown: { text: "Website: can't tell right now", color: "var(--subtle)" },
} as const;

export function HealthLight() {
  const health = useHealth();
  if (!health.data && !health.error) return null;
  const h = HEALTH[health.data?.state ?? "unknown"];
  return (
    <div className="muted" title={health.data?.title ?? undefined} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
      <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 4, background: h.color, flex: "none" }} />
      <span className="ellipsis">{h.text}</span>
    </div>
  );
}

export function AreaSidebar({ view }: { view: Exclude<View, { kind: "chat" }> }) {
  const { roles } = useReady();
  const { query } = useNav();
  const waiting = useWaiting();
  const counts: Partial<Record<AdminPage, number>> = { reports: waiting.reports, requests: waiting.requests, paused: waiting.paused.length };
  const on = (page: TodayPage) => !query && view.kind === "today" && view.page === page;
  const area = areaOf(view);
  const title = AREA_LABELS[area].label;
  const siteCounts: Record<string, number> = { "/admin/store/orders": waiting.orders, "/admin/design": waiting.unclaimed, "/admin/hr/leave": waiting.leave };

  return (
    <nav aria-label={title} className="side" style={{ width: 248, flex: "none", display: "flex", flexDirection: "column", minHeight: 0 }}>
      <div className="drag" data-tauri-drag-region style={{ height: 52, flex: "none", display: "flex", alignItems: "center", padding: "0 18px" }}>
        <h2 style={{ fontSize: 15, fontWeight: 700 }}>{title}</h2>
      </div>
      <div className="scroll" style={{ flex: 1, minHeight: 0, padding: "0 10px 12px" }}>
        {view.kind === "today" && (
          <Group>
            <Row icon="sun" label="Today" current={on("today")} onClick={() => nav.openToday()} />
            {isAdmin(roles) && <Row icon="inbox" label="Inbox" current={on("inbox")} count={waiting.notices} onClick={() => nav.openToday("inbox")} />}
            <Row icon="calendar" label="Schedule" current={on("schedule")} onClick={() => nav.openToday("schedule")} />
          </Group>
        )}
        {view.kind === "site" && view.area !== "admin" &&
          visible(HUBS[view.area], roles).map((s, i) => (
            <Group key={s.label ?? i} label={s.label}>
              {s.items.map((item) => (
                <Row key={item.path} icon={item.icon} label={item.label} current={view.path === item.path} count={siteCounts[item.path]} onClick={() => nav.openSite(area as HubArea, item.path)} />
              ))}
            </Group>
          ))}
        {area === "admin" &&
          visible(ADMIN_SECTIONS, roles).map((s) => (
            <Group key={s.label} label={s.label}>
              {s.items.map((item) => {
                const { page, path } = item;
                return page ? (
                  <Row key={page} icon={item.icon} label={item.label} current={!query && view.kind === "admin" && view.page === page} count={counts[page]} quiet={page !== "reports"} onClick={() => nav.openAdmin(page)} />
                ) : (
                  <Row key={path} icon={item.icon} label={item.label} current={view.kind === "site" && view.path === path} onClick={() => nav.openSite("admin", path!)} />
                );
              })}
            </Group>
          ))}
      </div>
      <div style={{ flex: "none", padding: "12px 20px 16px" }}><HealthLight /></div>
    </nav>
  );
}
