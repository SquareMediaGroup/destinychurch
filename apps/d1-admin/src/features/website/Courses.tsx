// Courses: the dates people can sign up to, the bar that advertises each one,
// and which course is featured.

import { useState } from "react";
import { COURSE_EVENT_META, COURSE_EVENT_TYPES, type CourseEventType } from "@web/lib/courseEvents";
import { Form, type Field } from "@/components/form";
import { Ask, day, Detail, Pill, Table } from "@/components/kit";
import { Empty, ErrorNote, Loading, PageHeader, Seg, Switch } from "@/components/ui";
import { useAct } from "@/components/kit";
import { openOnWeb } from "@/lib/areas";
import { londonDay } from "@/lib/format";
import { guard } from "@/lib/nav";
import { send, useSite, type Row } from "@/lib/site";

const FORMAT = { online: "Online", in_person: "In person" };
const FREQUENCY: Record<string, string> = { weekly: "Every week", fortnightly: "Every two weeks", monthly: "Every month", custom: "Every so many days", one_off: "Once" };
const FIELDS: Field[] = [
  { key: "start_date", label: "Starts", type: "date", required: true, half: true },
  { key: "frequency", label: "How often", type: "select", required: true, half: true, options: Object.entries(FREQUENCY) },
  { key: "custom_interval_days", label: "How many days apart", type: "number", required: true, when: (v) => v.frequency === "custom" },
  { key: "format", label: "Where", type: "select", required: true, half: true, options: Object.entries(FORMAT) },
  { key: "location", label: "Place", half: true, when: (v) => v.format === "in_person" },
  { key: "meeting_platform", label: "App", half: true, placeholder: "Zoom", when: (v) => v.format === "online" },
  { key: "meeting_url", label: "Link to join", when: (v) => v.format === "online" },
  { key: "meeting_id", label: "Meeting ID", half: true, when: (v) => v.format === "online" },
  { key: "meeting_passcode", label: "Passcode", half: true, when: (v) => v.format === "online" },
  { key: "signup_url", label: "Sign-up address", required: true, placeholder: "https://…" },
  { key: "active", label: "Showing", type: "switch" },
];

type Tab = CourseEventType | "featured";
const TABS: [Tab, string][] = [["alpha", "Alpha"], ["youth_alpha", "Youth Alpha"], ["bible_course", "Bible Course"], ["cap", "CAP Money"], ["recovery", "Destiny 12:2"], ["featured", "Featured"]];

export function Courses({ id }: { id?: string }) {
  const [tab, setTab] = useState<Tab>(TABS.some(([t]) => t === id) ? (id as Tab) : "alpha");
  const [adding, setAdding] = useState(false);
  return (
    <>
      <PageHeader title="Courses">
        <Seg label="Course" value={tab} options={TABS} onChange={(t) => guard(() => { setTab(t); setAdding(false); })} />
        {tab !== "featured" && <button className="btn primary" onClick={() => guard(() => setAdding(true))}>Add a date</button>}
      </PageHeader>
      {tab === "featured" ? <Featured /> : <Dates key={tab} type={tab} adding={adding} setAdding={setAdding} />}
    </>
  );
}

function Dates({ type, adding, setAdding }: { type: CourseEventType; adding: boolean; setAdding: (on: boolean) => void }) {
  const meta = COURSE_EVENT_META[type];
  const all = useSite<Row[]>("alpha-events");
  const banner = useSite<Row>(`banner?type=${type}`);
  const [chosen, setChosen] = useState<string | null>(null);
  const { error, act, busy } = useAct();
  const rows = (all.data ?? []).filter((e) => e.type === type).sort((a, b) => (a.start_date < b.start_date ? 1 : -1));
  const row = adding ? undefined : rows.find((e) => e.id === chosen);
  const today = londonDay(new Date());
  return (
    <div className="split">
      <div className="scroll">
        <div className="rule" style={{ margin: "18px 24px" }}>
          <span aria-hidden="true" style={{ width: 10, height: 34, borderRadius: 5, background: meta.color }} />
          <div style={{ flex: 1 }}><strong style={{ fontWeight: 600 }}>The {meta.label} bar</strong><div className="subtle" style={{ fontSize: 12 }}>A thin bar across the top of the website, linking to {meta.href}</div></div>
          {banner.data && <Switch on={Boolean(banner.data.active)} label={`The ${meta.label} bar`} onChange={(active) => !busy && void act(() => send("PUT", "banner", { starts_at: banner.data!.starts_at ?? null, ends_at: banner.data!.ends_at ?? null, type, active, message: banner.data!.message || meta.bannerMessage, link: banner.data!.link || meta.href, link_text: banner.data!.link_text || meta.bannerLinkText }))} />}
        </div>
        <div style={{ padding: "0 24px" }}><ErrorNote error={error ?? banner.error ?? all.error} /></div>
        {all.isLoading && <Loading />}
        {rows.length > 0 && <Table rows={rows} id={(e) => e.id} selected={row?.id} onPick={(x) => guard(() => { setAdding(false); setChosen(x); })} columns={[
          { label: "Starts", width: "24%", cell: (e) => day(e.start_date) },
          { label: "How often", width: "22%", cell: (e) => FREQUENCY[e.frequency] ?? "" },
          { label: "Where", cell: (e) => (e.format === "online" ? `Online${e.meeting_platform ? `, ${e.meeting_platform}` : ""}` : e.location || "In person") },
          { label: "Status", width: "16%", cell: (e) => <Pill tone={e.active ? (e.start_date?.slice(0, 10) >= today ? "ok" : "open") : "done"}>{!e.active ? "Hidden" : e.start_date?.slice(0, 10) >= today ? "Showing" : "Started"}</Pill> },
        ]} />}
        {all.data && rows.length === 0 && <Empty title="No dates yet" sub={`Add one and it shows on ${meta.href}.`} />}
      </div>
      {adding && <Detail title="Add a date" sub={meta.label} onClose={() => setAdding(false)}><Form fields={FIELDS} initial={{ format: "in_person", frequency: "weekly", active: true }} action="Add date" onCancel={() => setAdding(false)} onSave={async (v) => { await send("POST", "alpha-events", { ...v, type }); setAdding(false); }} /></Detail>}
      {row && (
        <Detail key={row.id} title={day(row.start_date)} sub={meta.label} onClose={() => setChosen(null)}>
          <Form fields={FIELDS} initial={Object.fromEntries(FIELDS.map((f) => [f.key, row[f.key] ?? null]))} action="Save changes" onSave={(v) => send("PATCH", `alpha-events/${row.id}`, v)} />
          <div style={{ display: "flex", gap: 8 }}><button className="btn" onClick={() => openOnWeb(meta.href)}>See the page</button><Ask label="Delete" title="Delete this date?" text="It comes off the website for good." run={async () => { await send("DELETE", `alpha-events/${row.id}`, undefined, ["removing", "delete a course date"]); setChosen(null); }} /></div>
        </Detail>
      )}
    </div>
  );
}

function Featured() {
  const q = useSite<Row>("featured-course");
  const courses = COURSE_EVENT_TYPES.filter((t) => t !== "youth_alpha");
  return (
    <div className="scroll" style={{ flex: 1 }}>
      <div className="page-body" style={{ maxWidth: 560 }}>
        <h2 style={{ fontSize: 16, fontWeight: 700 }}>The featured course</h2>
        <p className="muted">The one the website points people to first.</p>
        {q.isLoading && <Loading />}
        <ErrorNote error={q.error} />
        {q.data && <Form action="Save" initial={{ course_id: q.data.course_id }} fields={[{ key: "course_id", label: "Course", type: "select", required: true, options: courses.map((c) => [c, COURSE_EVENT_META[c].label]) }]} onSave={(v) => send("PUT", "featured-course", v)} />}
      </div>
    </div>
  );
}
