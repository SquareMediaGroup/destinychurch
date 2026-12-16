// Schedule: church events and website changes, a week at a time.

import { useState } from "react";
import { Icon } from "@/components/Icon";
import { PageHeader } from "@/components/ui";
import { isAdmin, openSite } from "@/lib/areas";
import { clockTime, dayText, londonDay, weekDays } from "@/lib/format";
import { useReady } from "@/lib/session";
import { useWeek, type WeekItem } from "@/lib/siteData";

const KEY = [
  { label: "Church event", className: "event" },
  { label: "Website going live or coming down", className: "site" },
  { label: "Switched off, so won't happen", className: "off" },
];

const FIRST = 8;
const HOURS = 14;
const HOUR = 48;
const BLOCK = 62;

/** Where each thing sits: by its time, and side by side when they'd overlap. Anything before 08:00 or after 21:00 sits at the edge. */
function place(items: WeekItem[]) {
  const put = items.map((item) => {
    const [h, m] = clockTime(item.at).split(":").map(Number);
    return { item, top: Math.min(Math.max(0, (h - FIRST + m / 60) * HOUR), HOURS * HOUR - BLOCK), lane: 0, lanes: 1 };
  });
  let cluster: typeof put = [];
  let ends: number[] = [];
  const close = () => {
    for (const p of cluster) p.lanes = ends.length;
    cluster = [];
    ends = [];
  };
  for (const p of put) {
    if (cluster.length && ends.every((e) => e <= p.top)) close();
    const free = ends.findIndex((e) => e <= p.top);
    p.lane = free < 0 ? ends.length : free;
    ends[p.lane] = p.top + BLOCK;
    cluster.push(p);
  }
  close();
  return put;
}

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
      <div className="scroll" style={{ flex: 1, minHeight: 0, overflow: "hidden", padding: "16px 20px 20px", display: "flex", flexDirection: "column", gap: 14 }}>
        <div className="muted" style={{ display: "flex", gap: 18, flexWrap: "wrap", fontSize: 12 }}>
          {KEY.filter((k) => isAdmin(roles) || k.className === "event").map((k) => (
            <span key={k.className} style={{ display: "flex", alignItems: "center", gap: 7 }}>
              <span className={`week-item ${k.className}`} aria-hidden="true" style={{ width: 12, height: 12, borderRadius: 4, padding: 0 }} />
              {k.label}
            </span>
          ))}
        </div>
        {failed.length > 0 && <p className="error" role="alert">Couldn't load {failed.join(" or ")}, so this week may be missing things.</p>}
        <div className="card scroll" style={{ flex: 1, minHeight: 420 }} aria-busy={loading}>
          <div className="hours">
            <div className="head" style={{ borderLeft: 0 }} />
            {days.map((day) => (
              <div key={day} className="head" style={{ color: day === today ? "var(--tint)" : undefined, fontWeight: day === today ? 700 : 600 }}>
                {dayText(day, { weekday: "short", day: "numeric" })}{day === today && " today"}
              </div>
            ))}
            <div style={{ position: "relative", height: HOURS * HOUR }}>
              {Array.from({ length: HOURS / 2 }, (_, i) => <span key={i} className="subtle" style={{ position: "absolute", right: 8, top: i * 2 * HOUR + 3, fontSize: 11 }}>{String(FIRST + i * 2).padStart(2, "0")}:00</span>)}
            </div>
            {days.map((day) => (
              <div key={day} className="day" style={{ height: HOURS * HOUR, backgroundColor: day === today ? "var(--accent-soft)" : undefined }}>
                {place(items.filter((i) => i.day === day)).map(({ item: i, top, lane, lanes }) => (
                  <button key={i.key} className={`week-item ${i.inactive ? "off" : i.kind}`} onClick={() => openSite(i.href)} title={`${i.title}, ${i.detail}${i.inactive ? ", switched off" : ""}`} style={{ position: "absolute", top, height: BLOCK, overflow: "hidden", left: `calc(5px + (100% - 10px) * ${lane / lanes})`, width: `calc((100% - 10px) / ${lanes} - ${lanes > 1 ? 2 : 0}px)` }}>
                    <strong style={{ fontWeight: 600 }}>{i.title}</strong>
                    <span>{clockTime(i.at)}, {i.kind === "site" ? i.detail.toLowerCase() : "church event"}</span>
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>
        {!loading && failed.length === 0 && items.length === 0 && <p className="subtle" style={{ textAlign: "center" }}>Nothing this week.</p>}
      </div>
    </>
  );
}
