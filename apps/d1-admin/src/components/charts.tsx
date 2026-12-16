// Plain charts: figures, a ranked list of bars, and days across a range.

import { dayText } from "@/lib/format";

const n = (v: number | string) => (typeof v === "number" ? v.toLocaleString("en-GB") : v);

export const Figures = ({ items }: { items: [string, number | string][] }) => (
  <div className="tiles">{items.map(([label, value]) => <div key={label} className="stat"><span className="subtle">{label}</span><b>{n(value)}</b></div>)}</div>
);

export function Bars({ title, rows, most = 8 }: { title: string; rows: [string, number][]; most?: number }) {
  const top = Math.max(1, ...rows.map(([, v]) => v));
  return (
    <section className="card" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 10, minWidth: 0 }}>
      <h3 style={{ fontSize: 14, fontWeight: 700 }}>{title}</h3>
      {rows.slice(0, most).map(([label, value]) => (
        <div key={label} style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto", gap: "4px 12px" }}>
          <span className="ellipsis" title={label}>{label}</span><span style={{ fontVariantNumeric: "tabular-nums" }}>{n(value)}</span>
          <span aria-hidden="true" style={{ gridColumn: "1 / -1", height: 6, borderRadius: 3, background: "var(--fill)" }}><span style={{ display: "block", height: 6, borderRadius: 3, background: "var(--orange)", width: `${(value / top) * 100}%` }} /></span>
        </div>
      ))}
      {rows.length === 0 && <span className="subtle">Nothing yet.</span>}
    </section>
  );
}

export function Days({ title, days }: { title: string; days: { day: string; value: number }[] }) {
  const top = Math.max(1, ...days.map((d) => d.value));
  const name = (d: string) => dayText(d.slice(0, 10), { day: "numeric", month: "short" });
  return (
    <section className="card" style={{ padding: 16 }}>
      <div style={{ display: "flex", marginBottom: 14 }}><h3 style={{ flex: 1, fontSize: 14, fontWeight: 700 }}>{title}</h3><span className="subtle" style={{ fontSize: 12 }}>Busiest day: {n(Math.max(0, ...days.map((d) => d.value)))}</span></div>
      {days.length === 0 ? <span className="subtle">Nothing yet.</span> : (
        <>
          <div role="img" aria-label={`${title}, ${days.map((d) => `${name(d.day)}: ${d.value}`).join("; ")}`} style={{ height: 150, display: "flex", alignItems: "flex-end", gap: days.length > 60 ? 1 : 3, borderBottom: "1px solid var(--sep)" }}>
            {days.map((d) => <span key={d.day} title={`${name(d.day)}: ${n(d.value)}`} style={{ flex: 1, height: "100%", display: "flex", alignItems: "flex-end" }}><span style={{ width: "100%", height: `${(d.value / top) * 100}%`, minHeight: d.value ? 2 : 0, background: "var(--orange)", borderRadius: "3px 3px 0 0" }} /></span>)}
          </div>
          <div className="subtle" style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginTop: 6 }}><span>{name(days[0].day)}</span><span>{name(days.at(-1)!.day)}</span></div>
        </>
      )}
    </section>
  );
}
