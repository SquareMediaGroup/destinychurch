// Schedule: church events and website changes, a week at a time.

import { useState } from "react";
import { Icon } from "@/components/Icon";
import { PageHeader } from "@/components/ui";
import { isAdmin, openSite } from "@/lib/areas";
import { clockTime, dayText, londonDay, weekDays } from "@/lib/format";
import { useReady } from "@/lib/session";
import { useWeek } from "@/lib/siteData";

const KEY = [
  { label: "Church event", className: "event" },
  { label: "Website going live or coming down", className: "site" },
  { label: "Switched off, so won't happen", className: "off" },
];

export function Schedule() {
  const { roles } = useReady();
  const [offset, setOffset] = useState(0);
  const days = weekDays(offset);
  const today = londonDay(new Date());
  const { items, failed, loading } = useWeek(days);
  const sameMonth = days[0].slice(0, 7) === days[6].slice(0, 7);

  return (
    <>
      <PageHeader title="Schedule" sub={`${dayText(days[0], sameMonth ? { day: "numeric" } : { day: "numeric", month: "long" })} to ${dayText(days[6], { day: "numeric", month: "long" })}`}>
        <button className="ib" aria-label="Previous week" onClick={() => setOffset(offset - 1)}><Icon name="chevronLeft" /></button>
        <button className="btn" onClick={() => setOffset(0)} disabled={offset === 0}>This week</button>
        <button className="ib" aria-label="Next week" onClick={() => setOffset(offset + 1)}><Icon name="chevronRight" /></button>
      </PageHeader>
      <div className="scroll" style={{ flex: 1, minHeight: 0, padding: "16px 20px 20px", display: "flex", flexDirection: "column", gap: 14 }}>
        <div className="muted" style={{ display: "flex", gap: 18, flexWrap: "wrap", fontSize: 12 }}>
          {KEY.filter((k) => isAdmin(roles) || k.className === "event").map((k) => (
            <span key={k.className} style={{ display: "flex", alignItems: "center", gap: 7 }}>
              <span className={`week-item ${k.className}`} aria-hidden="true" style={{ width: 12, height: 12, borderRadius: 4, padding: 0 }} />
              {k.label}
            </span>
          ))}
        </div>
        {failed.length > 0 && <p className="error" role="alert">Couldn't load {failed.join(" or ")}, so this week may be missing things.</p>}
        <div className="card week" style={{ flex: 1, minHeight: 420 }} aria-busy={loading}>
          {days.map((day) => (
            <div key={day} style={{ background: day === today ? "var(--fill)" : undefined, display: "flex", flexDirection: "column" }}>
              <div style={{ padding: "12px 10px", borderBottom: "0.5px solid var(--sep)", fontWeight: day === today ? 700 : 600, color: day === today ? "var(--tint)" : undefined }}>
                {dayText(day, { weekday: "short", day: "numeric" })}
                {day === today && " today"}
              </div>
              <div style={{ padding: 6, display: "flex", flexDirection: "column", gap: 6 }}>
                {items.filter((i) => i.day === day).map((i) => (
                  <button key={i.key} className={`week-item ${i.inactive ? "off" : i.kind}`} onClick={() => openSite(i.href)} title="Open on the website">
                    <span>{clockTime(i.at)}</span>
                    <strong style={{ fontWeight: 600 }}>{i.title}</strong>
                    <span>{i.detail}{i.inactive ? " (off)" : ""}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
        {!loading && failed.length === 0 && items.length === 0 && <p className="subtle" style={{ textAlign: "center" }}>Nothing this week.</p>}
      </div>
    </>
  );
}
