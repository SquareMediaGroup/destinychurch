// How the website is doing: visits and clicks, and the status page.

import { useState } from "react";
import { STATUS_COMPONENTS } from "@web/lib/statusComponents";
import { Bars, Days, Figures } from "@/components/charts";
import { Form, type Field } from "@/components/form";
import { Do, Facts, Pill, Resource } from "@/components/kit";
import { ErrorNote, Loading, PageHeader, Seg } from "@/components/ui";
import { openExternal } from "@/lib/native";
import { whenTime } from "@/lib/format";
import { send, useSite, type Row } from "@/lib/site";

const RANGES: [string, string][] = [["today", "Today"], ["week", "7 days"], ["month", "30 days"], ["quarter", "90 days"], ["all", "Always"]];
const bars = (rows: Row[] | undefined, value = "events"): [string, number][] => (rows ?? []).map((r) => [String(r.label ?? r.key ?? "Not known"), Number(r[value] ?? r.visitors ?? r.pageviews ?? r.count ?? 0)]);

export function Analytics() {
  const [range, setRange] = useState("month");
  const [tab, setTab] = useState<"visits" | "clicks">("visits");
  const visits = useSite<Row>(tab === "visits" ? `analytics/site?range=${range}` : null);
  const clicks = useSite<Row>(tab === "clicks" ? `analytics?range=${range}` : null);
  const q = tab === "visits" ? visits : clicks;
  const v = visits.data?.ok ? (visits.data.data as Row) : null;
  const c = clicks.data;
  const grid = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(290px, 1fr))", gap: 16 };
  return (
    <>
      <PageHeader title="Analytics" sub="Counted without cookies or names">
        <Seg label="What" value={tab} options={[["visits", "Visits"], ["clicks", "Taps and clicks"]] as const} onChange={setTab} />
        <Seg label="When" value={range} options={RANGES} onChange={setRange} />
      </PageHeader>
      <div className="scroll" style={{ flex: 1, minHeight: 0, padding: 24, display: "flex", flexDirection: "column", gap: 16 }}>
        {q.isLoading && <Loading />}
        <ErrorNote error={q.error} />
        {tab === "visits" && visits.data && !v && <p className="note">{visits.data.message ?? "The website isn't connected to its visit counter."}</p>}
        {tab === "visits" && v && (
          <>
            <Figures items={[["Pages seen", v.totals.pageviews], ["Visitors", v.totals.visitors]]} />
            <Days title="Pages seen each day" days={(v.byDay as Row[]).map((d) => ({ day: String(d.day ?? d.key), value: Number(d.pageviews ?? 0) }))} />
            <div style={grid}><Bars title="Pages" rows={bars(v.byRoute, "pageviews")} /><Bars title="Where from" rows={bars(v.byReferrer, "visitors")} /><Bars title="On what" rows={bars(v.byDevice, "visitors")} /><Bars title="Countries" rows={bars(v.byCountry, "visitors")} /></div>
          </>
        )}
        {tab === "clicks" && c && (
          <>
            <Figures items={[["Taps and clicks", c.totals.events], ["People", c.totals.visitors], ["Different things", c.totals.targets]]} />
            <Days title="Each day" days={(c.timeseries as Row[]).map((d) => ({ day: String(d.day), value: d.events }))} />
            <div style={grid}><Bars title="What was tapped" rows={bars(c.byTarget)} /><Bars title="Which part of the website" rows={bars(c.bySource)} /><Bars title="Where from" rows={bars(c.byReferrer)} /><Bars title="On what" rows={bars(c.byDevice)} /></div>
          </>
        )}
      </div>
    </>
  );
}

const KIND: Record<string, string> = { outage: "Not working", degraded: "Having problems", maintenance: "Planned work" };
const PARTS = STATUS_COMPONENTS.map((c) => [c.id, c.service === "Destiny One" ? `Destiny One: ${c.name}` : c.name] as const);
const INCIDENT: Field[] = [
  { key: "title", label: "What's wrong", required: true },
  { key: "kind", label: "How bad", type: "select", required: true, options: Object.entries(KIND) },
  { key: "components", label: "What it affects", type: "checks", options: PARTS },
];

export function Status({ id }: { id?: string }) {
  const pill = (i: Row) => <Pill tone={i.resolved_at ? "ok" : i.kind === "outage" ? "bad" : "open"}>{i.resolved_at ? "Sorted" : KIND[i.kind]}</Pill>;
  return (
    <Resource
      title="Status page"
      sub={(rows) => { const n = rows.filter((i) => !i.resolved_at).length; return n ? `${n} happening now` : "Nothing reported"; }}
      path="status/incidents"
      open={id}
      name={(i) => i.title}
      detailSub={(i) => `Since ${whenTime(i.started_at)}`}
      pill={pill}
      header={<button className="btn" onClick={() => void openExternal("https://status.destinytees.uk")}>See the page</button>}
      columns={[
        { label: "What", cell: (i) => i.title },
        { label: "Affects", width: "32%", cell: (i) => (i.components as string[]).map((c) => PARTS.find(([k]) => k === c)?.[1] ?? c).join(", ") },
        { label: "Started", width: "16%", cell: (i) => whenTime(i.started_at) },
        { label: "Status", width: "17%", cell: pill },
      ]}
      top={(i) => (
        <>
          <Do label={i.resolved_at ? "It's back: open it again" : "Mark as sorted"} className={`btn wide${i.resolved_at ? "" : " primary"}`} run={() => send("PATCH", `status/incidents/${i.id}`, { resolved: !i.resolved_at })} />
          <Facts rows={[["Started", whenTime(i.started_at)], ["Sorted", i.resolved_at && whenTime(i.resolved_at)], ["Reported by", i.author_name]]} />
          {!i.resolved_at && <Form key={i.status_incident_updates?.length} action="Post update" initial={{ message: "" }} fields={[{ key: "message", label: "Tell people more", type: "area", rows: 3, required: true }]} onSave={(v) => send("POST", `status/incidents/${i.id}/updates`, v)} />}
          {((i.status_incident_updates ?? []) as Row[]).length > 0 && <section style={{ display: "flex", flexDirection: "column", gap: 10 }}><h3>What's been said</h3>{[...(i.status_incident_updates as Row[])].sort((a, b) => (a.created_at < b.created_at ? 1 : -1)).map((u) => <div key={u.id}><span className="subtle" style={{ fontSize: 12 }}>{whenTime(u.created_at)}</span><p className="selectable" style={{ whiteSpace: "pre-wrap" }}>{u.body}</p></div>)}</section>}
        </>
      )}
      fields={INCIDENT}
      save={(i, v) => send("PATCH", `status/incidents/${i.id}`, v)}
      create={{ label: "Report a problem", title: "Report a problem", action: "Put it on the status page", fields: [...INCIDENT, { key: "message", label: "What to tell people", type: "area", rows: 3, required: true }], initial: { kind: "degraded", components: [] }, send: (v) => send("POST", "status/incidents", v) }}
      empty="Nothing has been reported"
      emptySub="The status page says everything is working."
    />
  );
}
