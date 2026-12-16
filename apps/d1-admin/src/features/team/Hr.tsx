// People and HR: staff, leave, jobs, applications, documents, reviews and
// checklists. Anything that changes a person's record or sign-in asks for
// Touch ID (the "people" setting).

import { useState } from "react";
import { Form, options, useFilePick, type Field } from "@/components/form";
import { Icon } from "@/components/Icon";
import { Ask, day, Detail, Do, Facts, Pill, Resource, Table, useAct, type Tone } from "@/components/kit";
import { Avatar, Empty, ErrorNote, Loading, PageHeader, Seg } from "@/components/ui";
import { Prose } from "@/components/Prose";
import { openOnWeb, openSite } from "@/lib/areas";
import { fileSize, londonDay, plural, whenTime } from "@/lib/format";
import { openExternal } from "@/lib/native";
import { send, site, upload, useSite, type Confirm, type Row } from "@/lib/site";

const JOB_TYPE = { full_time: "Full-time", part_time: "Part-time", volunteer: "Volunteer", contractor: "Contractor" };
const STAFF_STATUS = { active: "Active", on_leave: "On leave", left: "Left" };
const LEAVE_TYPE = { holiday: "Holiday", sick: "Sick", other: "Other" };
const DOC = { contract: "Contract", policy: "Policy", payslip: "Payslip", other: "Other" };
const REVIEW = { appraisal: "Appraisal", one_to_one: "1-to-1" };
const APPLIED: Record<string, [string, Tone]> = { new: ["New", "open"], reviewing: ["Reviewing", "done"], shortlisted: ["Shortlisted", "ok"], rejected: ["Turned down", "bad"], hired: ["Hired", "ok"] };
const CHECKLIST = { onboarding: "Starting", offboarding: "Leaving" };

const PEOPLE: Confirm = ["people", "change a staff record"];
const full = (s: Row | null | undefined) => (s ? `${s.first_name} ${s.last_name}`.trim() : "");
const word = (map: Record<string, string>, key: string) => map[key] ?? key;
const Person = ({ name }: { name: string }) => <span style={{ display: "flex", alignItems: "center", gap: 10 }}><Avatar name={name} size={28} />{name}</span>;

function useStaff() {
  const staff = useSite<Row[]>("hr/staff").data ?? [];
  const current = staff.filter((s) => s.status !== "left");
  return { staff, choose: (current.length ? current : staff).map((s) => [s.id, full(s)] as const) };
}

/* ── Overview ── */

export function HrOverview() {
  const staff = useSite<Row[]>("hr/staff");
  const leave = useSite<Row[]>("hr/leave");
  const jobs = useSite<Row[]>("hr/jobs");
  const applications = useSite<Row[]>("hr/applications");
  const reviews = useSite<Row[]>("hr/reviews");
  const today = londonDay(new Date());
  const error = [staff, leave, jobs, applications, reviews].find((q) => q.error)?.error;
  const pending = leave.data?.filter((l) => l.status === "pending") ?? [];
  const away = leave.data?.filter((l) => l.status === "approved" && l.start_date <= today && l.end_date >= today) ?? [];
  const next = (reviews.data ?? []).filter((r) => r.next_review_date >= today).sort((a, b) => (a.next_review_date < b.next_review_date ? -1 : 1)).slice(0, 6);
  const stats: [string, number | undefined, string][] = [
    ["People on the team", staff.data?.filter((s) => s.status !== "left").length, "/admin/hr/staff"],
    ["Leave to answer", leave.data && pending.length, "/admin/hr/leave"],
    ["Jobs open", jobs.data?.filter((j) => j.is_published).length, "/admin/hr/jobs"],
    ["New applications", applications.data?.filter((a) => a.status === "new").length, "/admin/hr/applications"],
  ];
  return (
    <>
      <PageHeader title="People and HR" sub="The team at a glance" />
      <div className="scroll" style={{ flex: 1, minHeight: 0, padding: 24, display: "flex", flexDirection: "column", gap: 22 }}>
        <ErrorNote error={error} />
        <div className="tiles">
          {stats.map(([label, n, path]) => <button key={label} className="stat" onClick={() => openSite(path)}><span className="subtle">{label}</span><b>{n ?? "…"}</b></button>)}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(290px, 1fr))", gap: 18, alignItems: "start" }}>
          {([
            ["Leave to answer", pending.slice(0, 6).map((l) => [l.id, full(l.hr_staff), `${day(l.start_date)} to ${day(l.end_date)}`]), "/admin/hr/leave", "No requests waiting."],
            ["Away today", away.map((l) => [l.id, full(l.hr_staff), `Back after ${day(l.end_date)}`]), "/admin/hr/leave", "Everyone's in."],
            ["Reviews coming up", next.map((r) => [r.id, full(r.hr_staff), `${word(REVIEW, r.type)}, ${day(r.next_review_date)}`]), "/admin/hr/reviews", "None booked."],
          ] as [string, [string, string, string][], string, string][]).map(([title, rows, path, none]) => (
            <section key={title} className="card" style={{ overflow: "hidden" }}>
              <h3 style={{ fontSize: 15, fontWeight: 700, padding: "13px 14px" }}>{title}</h3>
              {rows.map(([key, who, what]) => (
                <button key={key} className="row need" style={{ width: "100%" }} onClick={() => openSite(path)}>
                  <Avatar name={who} size={30} />
                  <span style={{ flex: 1, minWidth: 0 }}><strong style={{ display: "block", fontWeight: 600 }}>{who}</strong><span className="subtle" style={{ fontSize: 12 }}>{what}</span></span>
                </button>
              ))}
              {rows.length === 0 && <p className="subtle" style={{ padding: "0 14px 14px" }}>{none}</p>}
            </section>
          ))}
        </div>
      </div>
    </>
  );
}

/* ── Staff ── */

const STAFF: Field[] = [
  { key: "first_name", label: "First name", required: true, half: true },
  { key: "last_name", label: "Last name", required: true, half: true },
  { key: "job_title", label: "Job title", half: true },
  { key: "department", label: "Department", half: true },
  { key: "email", label: "Email", type: "email", half: true },
  { key: "phone", label: "Phone", half: true },
  { key: "employment_type", label: "Works", type: "select", required: true, half: true, options: options(JOB_TYPE) },
  { key: "status", label: "Status", type: "select", required: true, half: true, options: options(STAFF_STATUS) },
  { key: "start_date", label: "Started", type: "date", half: true },
  { key: "end_date", label: "Leaves", type: "date", half: true },
  { key: "annual_leave_entitlement", label: "Holiday days a year", type: "number", half: true },
  { key: "notes", label: "Notes", type: "area" },
];

function Login({ person }: { person: Row }) {
  const admins = useSite<Row[]>(`hr/staff/available-admins?excludeStaffId=${person.id}`).data ?? [];
  const [open, setOpen] = useState(false);
  const shared = Boolean(person.linked_admin_email);
  const fields: Field[] = [
    { key: "login_mode", label: "Signs in with", type: "select", required: true, options: [["new", shared ? "A new login of their own" : "Their own login, with a new password"], ["link", "Their website admin login"]] },
    { key: "password", label: "New password", type: "password", required: true, hint: "Give it to them yourself. It isn't emailed.", when: (v) => v.login_mode === "new" },
    { key: "linked_admin_auth_user_id", label: "Which admin", type: "select", required: true, options: admins.map((a) => [a.id, a.email]), when: (v) => v.login_mode === "link" },
  ];
  return (
    <section style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <h3>Signing in to the staff area</h3>
      <span className="muted">{shared ? `Shares the admin login ${person.linked_admin_email}.` : person.has_login ? "Has their own login." : "Has no login yet."}</span>
      {open ? <Form fields={fields} initial={{ login_mode: "new" }} action="Save login" onCancel={() => setOpen(false)} onSave={async (v) => { await send("PATCH", `hr/staff/${person.id}`, v, ["people", "change how someone signs in"]); setOpen(false); }} /> : <div><button className="btn" onClick={() => setOpen(true)}>Change login</button></div>}
    </section>
  );
}

export function Staff({ id }: { id?: string }) {
  const leave = useSite<Row[]>("hr/leave").data ?? [];
  const admins = useSite<Row[]>("hr/staff/available-admins").data ?? [];
  const left = (s: Row) => Number(s.annual_leave_entitlement) - leave.filter((l) => l.staff_id === s.id && l.status === "approved" && l.type === "holiday").reduce((n, l) => n + Number(l.days || 0), 0);
  const pill = (s: Row) => <Pill tone={s.status === "active" ? "ok" : s.status === "on_leave" ? "open" : "done"}>{word(STAFF_STATUS, s.status)}</Pill>;
  return (
    <Resource
      title="Staff"
      sub={(rows) => plural(rows.filter((s) => s.status !== "left").length, "person", "people")}
      path="hr/staff"
      open={id}
      wide
      name={full}
      detailSub={(s) => [s.job_title, s.department].filter(Boolean).join(", ")}
      pill={pill}
      search={(s) => `${full(s)} ${s.job_title ?? ""} ${s.department ?? ""} ${s.email ?? ""}`}
      tabs={[{ key: "now", label: "On the team", match: (s) => s.status !== "left" }, { key: "left", label: "Left", match: (s) => s.status === "left" }]}
      columns={[
        { label: "Name", cell: (s) => <Person name={full(s)} /> },
        { label: "Job", width: "24%", cell: (s) => s.job_title },
        { label: "Department", width: "18%", cell: (s) => s.department },
        { label: "Holiday left", width: "13%", right: true, cell: left },
        { label: "Status", width: "13%", cell: pill },
      ]}
      fields={STAFF}
      save={(s, v) => send("PATCH", `hr/staff/${s.id}`, v, PEOPLE)}
      bottom={(s) => <Login person={s} />}
      create={{
        label: "Add someone", title: "Add someone", action: "Add them",
        initial: { employment_type: "full_time", status: "active", annual_leave_entitlement: 28, login_mode: "new" },
        fields: [
          ...STAFF,
          { key: "login_mode", label: "How they'll sign in", type: "select", required: true, options: [["new", "A login of their own"], ["link", "Their website admin login"]] },
          { key: "password", label: "First password", type: "password", required: true, hint: "Give it to them yourself. Needs an email above.", when: (v) => v.login_mode === "new" },
          { key: "linked_admin_auth_user_id", label: "Which admin", type: "select", required: true, options: admins.map((a) => [a.id, a.email]), when: (v) => v.login_mode === "link" },
        ],
        send: (v) => send("POST", "hr/staff", v, ["people", "add someone to the team"]),
      }}
      remove={{ title: (s) => `Delete ${full(s)}?`, text: "Their leave, reviews, documents and staff login go with them, for good. If they've only left, set their status to Left instead.", send: (s) => send("DELETE", `hr/staff/${s.id}`, undefined, ["removing", "delete a staff record"]) }}
      empty="Nobody here"
    />
  );
}

/* ── Leave ── */

const daysBetween = (a?: string, b?: string) => (a && b ? Math.max(0, Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000) + 1) : 0);

export function Leave({ id }: { id?: string }) {
  const { choose } = useStaff();
  const LEAVE: Field[] = [
    { key: "type", label: "Kind", type: "select", required: true, options: options(LEAVE_TYPE) },
    { key: "start_date", label: "First day", type: "date", required: true, half: true },
    { key: "end_date", label: "Last day", type: "date", required: true, half: true },
    { key: "days", label: "Working days it uses", type: "number", hint: "Leave blank to count every day." },
    { key: "reason", label: "Reason", type: "area", rows: 2 },
  ];
  const tidy = (v: Row) => {
    if (v.end_date < v.start_date) throw new Error("The last day is before the first.");
    return { ...v, days: v.days ?? daysBetween(v.start_date, v.end_date) };
  };
  const pill = (l: Row) => <Pill tone={l.status === "pending" ? "open" : l.status === "approved" ? "ok" : "bad"}>{l.status === "pending" ? "To answer" : l.status === "approved" ? "Approved" : "Turned down"}</Pill>;
  return (
    <Resource
      title="Leave"
      sub={(rows) => { const n = rows.filter((l) => l.status === "pending").length; return n ? `${n} to answer` : "All answered"; }}
      path="hr/leave"
      open={id}
      name={(l) => full(l.hr_staff)}
      detailSub={(l) => `${word(LEAVE_TYPE, l.type)}, ${plural(Number(l.days), "day")}`}
      pill={pill}
      search={(l) => `${full(l.hr_staff)} ${l.reason ?? ""}`}
      tabs={[{ key: "pending", label: "To answer", match: (l) => l.status === "pending" }, { key: "next", label: "Coming up", match: (l) => l.status === "approved" && l.end_date >= londonDay(new Date()) }, { key: "all", label: "All", match: () => true }]}
      columns={[
        { label: "Who", cell: (l) => <Person name={full(l.hr_staff)} /> },
        { label: "When", width: "30%", cell: (l) => `${day(l.start_date)} to ${day(l.end_date)}` },
        { label: "Days", width: "9%", right: true, cell: (l) => Number(l.days) },
        { label: "Kind", width: "13%", cell: (l) => word(LEAVE_TYPE, l.type) },
        { label: "Status", width: "15%", cell: pill },
      ]}
      top={(l) => (
        <>
          <Facts rows={[["From", day(l.start_date)], ["To", day(l.end_date)], ["Reason", l.reason], ["Asked", whenTime(l.created_at)], ["Answered", l.reviewed_at && whenTime(l.reviewed_at)]]} />
          {l.status === "pending" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <Do label="Approve" className="btn primary wide" run={() => send("PATCH", `hr/leave/${l.id}`, { status: "approved" }, ["people", "answer a leave request"])} />
              <Ask label="Turn down" className="btn danger-text wide" title={`Turn down ${full(l.hr_staff)}'s leave?`} text="They get an email to say so." run={() => send("PATCH", `hr/leave/${l.id}`, { status: "rejected" }, ["people", "answer a leave request"])} />
              <span className="hint">They get an email either way.</span>
            </div>
          )}
        </>
      )}
      fields={LEAVE}
      save={(l, v) => send("PATCH", `hr/leave/${l.id}`, tidy(v), PEOPLE)}
      create={{ label: "Add leave", title: "Add leave", fields: [{ key: "staff_id", label: "Who", type: "select", required: true, options: choose }, ...LEAVE, { key: "approved", label: "Already agreed", type: "switch", hint: "Counts straight away, without a request to answer." }], initial: { type: "holiday", approved: true }, send: async ({ approved, ...v }) => send("POST", "hr/leave", { ...tidy(v), status: approved ? "approved" : "pending" }, PEOPLE) }}
      remove={{ title: (l) => `Delete ${full(l.hr_staff)}'s leave?`, text: "The days go back on their balance.", send: (l) => send("DELETE", `hr/leave/${l.id}`, undefined, ["removing", "delete leave"]) }}
      empty="Nothing here"
    />
  );
}

/* ── Jobs ── */

const JOB: Field[] = [
  { key: "title", label: "Job title", required: true },
  { key: "kind", label: "Kind", type: "select", required: true, half: true, options: [["job", "Job"], ["internship", "Internship"]] },
  { key: "employment_type", label: "Works", type: "select", required: true, half: true, options: [...options(JOB_TYPE), ["fixed_term", "Fixed-term"]] },
  { key: "department", label: "Department", half: true },
  { key: "location", label: "Where", half: true },
  { key: "hours", label: "Hours", half: true },
  { key: "salary", label: "Pay", half: true },
  { key: "closing_date", label: "Closes", type: "date", half: true },
  { key: "summary", label: "One-line summary", type: "area", rows: 2 },
  { key: "is_published", label: "On the jobs page", type: "switch" },
];

export function JobText({ job }: { job: Row }) {
  const [html, setHtml] = useState<string | null>(null);
  return (
    <section style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <h3>About the job</h3>
      <Prose start={job.description ?? ""} onChange={setHtml} />
      <div><Do label="Save the text" className="btn" disabled={html === null} run={async () => { await send("PATCH", `hr/jobs/${job.id}`, { description: html }); setHtml(null); }} /></div>
    </section>
  );
}

export function Jobs({ id }: { id?: string }) {
  const open = (j: Row) => j.is_published && (!j.closing_date || j.closing_date >= londonDay(new Date()));
  const pill = (j: Row) => <Pill tone={open(j) ? "ok" : "done"}>{open(j) ? "Open" : j.is_published ? "Closed" : "Hidden"}</Pill>;
  const applied = useSite<Row[]>("hr/applications").data ?? [];
  return (
    <Resource
      title="Jobs"
      sub={(rows) => `${rows.filter(open).length} open`}
      path="hr/jobs"
      open={id}
      wide
      name={(j) => j.title}
      pill={pill}
      search={(j) => `${j.title} ${j.department ?? ""}`}
      columns={[
        { label: "Job", cell: (j) => j.title },
        { label: "Department", width: "20%", cell: (j) => j.department },
        { label: "Closes", width: "17%", cell: (j) => day(j.closing_date) || "Open-ended" },
        { label: "Applied", width: "11%", right: true, cell: (j) => applied.filter((a) => a.job_id === j.id).length },
        { label: "Status", width: "12%", cell: pill },
      ]}
      header={<button className="btn" onClick={() => openOnWeb("/jobs")}>See the jobs page</button>}
      fields={JOB}
      save={(j, v) => send("PATCH", `hr/jobs/${j.id}`, v)}
      bottom={(j) => <JobText job={j} />}
      create={{ label: "New job", title: "New job", fields: JOB, initial: { kind: "job", employment_type: "full_time", is_published: false }, send: (v) => send("POST", "hr/jobs", v), action: "Create, then write it up" }}
      remove={{ title: (j) => `Delete ${j.title}?`, text: "It comes off the jobs page for good. Applications already sent stay.", send: (j) => send("DELETE", `hr/jobs/${j.id}`, undefined, ["removing", "delete a job"]) }}
      empty="No jobs yet"
    />
  );
}

/* ── Applications ── */

export function Applications({ id }: { id?: string }) {
  const pill = (a: Row) => <Pill tone={APPLIED[a.status]?.[1]}>{APPLIED[a.status]?.[0] ?? a.status}</Pill>;
  const { error, busy, act } = useAct();
  return (
    <Resource
      title="Applications"
      sub={(rows) => `${rows.filter((a) => a.status === "new").length} new`}
      path="hr/applications"
      open={id}
      name={full}
      detailSub={(a) => `For ${a.job_title}, ${whenTime(a.created_at)}`}
      pill={pill}
      search={(a) => `${full(a)} ${a.job_title} ${a.email}`}
      tabs={[{ key: "open", label: "To look at", match: (a) => ["new", "reviewing", "shortlisted"].includes(a.status) }, { key: "all", label: "All", match: () => true }]}
      columns={[
        { label: "Who", cell: (a) => <Person name={full(a)} /> },
        { label: "Job", width: "30%", cell: (a) => a.job_title },
        { label: "Sent", width: "17%", cell: (a) => day(a.created_at) },
        { label: "Status", width: "17%", cell: pill },
      ]}
      top={(a) => (
        <>
          <Facts rows={[["Email", a.email], ["Phone", a.phone]]} />
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {a.cv_path && <button className="btn" disabled={busy} onClick={() => void act(async () => { const { cv_url } = await site<Row>(`hr/applications/${a.id}`); if (!cv_url) throw new Error("That CV can't be opened any more."); await openExternal(cv_url); })}>Open their CV</button>}
            <button className="btn" onClick={() => void openExternal(`mailto:${encodeURIComponent(a.email)}`)}>Email them</button>
          </div>
          <ErrorNote error={error} />
          {a.cover_letter && <section style={{ display: "flex", flexDirection: "column", gap: 6 }}><h3>What they wrote</h3><p className="selectable" style={{ whiteSpace: "pre-wrap", lineHeight: "20px" }}>{a.cover_letter}</p></section>}
        </>
      )}
      fields={[{ key: "status", label: "Where it's up to", type: "select", required: true, options: Object.entries(APPLIED).map(([k, [label]]) => [k, label] as const), hint: "They aren't told. Email them yourself." }]}
      save={(a, v) => send("PATCH", `hr/applications/${a.id}`, v)}
      remove={{ title: (a) => `Delete ${full(a)}'s application?`, text: "Their details and CV go for good.", send: (a) => send("DELETE", `hr/applications/${a.id}`, undefined, ["removing", "delete an application"]) }}
      empty="No applications here"
    />
  );
}

/* ── Documents ── */

export function Documents({ id }: { id?: string }) {
  const { choose } = useStaff();
  const [file, setFile] = useState<File | null>(null);
  const picker = useFilePick(async (f) => setFile(f), "");
  const { error, busy, act } = useAct();
  const [adding, setAdding] = useState(false);
  const docs = useSite<Row[]>("hr/documents");
  const [whose, setWhose] = useState("all");
  const [chosen, setChosen] = useState(id ?? null);
  const rows = (docs.data ?? []).filter((d) => whose === "all" || (whose === "org") === !d.staff_id);
  const doc = docs.data?.find((d) => d.id === chosen);
  const about = (d: Row) => (d.staff_id ? full(d.hr_staff) : "Everyone");
  return (
    <>
      <PageHeader title="Documents" sub="Contracts, policies and files">
        <Seg label="Show" value={whose} options={[["all", "All"], ["org", "For everyone"], ["one", "About one person"]] as [string, string][]} onChange={setWhose} />
        <button className="btn primary" onClick={() => { setChosen(null); setAdding(true); }}>Add a document</button>
      </PageHeader>
      <div className="split">
        <div className="scroll">
          {docs.isLoading && <Loading />}
          {docs.error && <div style={{ padding: 24 }}><ErrorNote error={docs.error} /></div>}
          {rows.length > 0 && <Table rows={rows} id={(d) => d.id} selected={chosen} onPick={(x) => { setAdding(false); setChosen(x); }} columns={[
            { label: "Document", cell: (d) => d.title },
            { label: "For", width: "26%", cell: about },
            { label: "Kind", width: "15%", cell: (d) => word(DOC, d.category) },
            { label: "Added", width: "17%", cell: (d) => day(d.created_at) },
          ]} />}
          {docs.data && rows.length === 0 && <Empty title="No documents here" />}
        </div>
        {adding && (
          <Detail title="Add a document" onClose={() => setAdding(false)}>
            {picker.input}
            <button className="strip" onClick={picker.pick}><Icon name="file" /><span style={{ flex: 1 }}>{file ? file.name : "Choose a file"}</span></button>
            {file && <Form key={file.name} action="Add document" initial={{ title: file.name.replace(/\.[^.]+$/, ""), category: "other" }} onCancel={() => { setFile(null); setAdding(false); }} fields={[
              { key: "title", label: "Title", required: true },
              { key: "category", label: "Kind", type: "select", required: true, options: options(DOC) },
              { key: "staff_id", label: "Who it's for", type: "select", options: choose, placeholder: "Everyone", hint: "Choose someone and only they and HR can see it." },
            ]} onSave={async (v) => { await upload("hr/documents", file, { title: v.title, category: v.category, ...(v.staff_id ? { staff_id: v.staff_id } : {}) }); await docs.refetch(); setFile(null); setAdding(false); }} />}
          </Detail>
        )}
        {doc && (
          <Detail key={doc.id} title={doc.title} onClose={() => setChosen(null)}>
            <Facts rows={[["For", about(doc)], ["Kind", word(DOC, doc.category)], ["File", doc.file_name], ["Size", fileSize(doc.size_bytes)], ["Added", day(doc.created_at)]]} />
            <button className="btn primary wide" disabled={busy} onClick={() => void act(async () => openExternal((await site<{ url: string }>(`hr/documents/${doc.id}`)).url))}>Open</button>
            <ErrorNote error={error} />
            <Ask label="Delete" className="btn danger-text wide" title={`Delete ${doc.title}?`} text="The file goes for good." run={async () => { await send("DELETE", `hr/documents/${doc.id}`, undefined, ["removing", "delete a document"]); setChosen(null); }} />
          </Detail>
        )}
      </div>
    </>
  );
}

/* ── Reviews ── */

export function Reviews({ id }: { id?: string }) {
  const { choose } = useStaff();
  const FIELDS: Field[] = [
    { key: "type", label: "Kind", type: "select", required: true, half: true, options: options(REVIEW) },
    { key: "review_date", label: "When", type: "date", required: true, half: true },
    { key: "reviewer", label: "Who with", half: true },
    { key: "next_review_date", label: "Next one", type: "date", half: true },
    { key: "summary", label: "Notes", type: "area", rows: 8 },
  ];
  return (
    <Resource
      title="Reviews"
      sub={(rows) => plural(rows.length, "review")}
      path="hr/reviews"
      open={id}
      name={(r) => full(r.hr_staff)}
      detailSub={(r) => `${word(REVIEW, r.type)}, ${day(r.review_date)}`}
      search={(r) => `${full(r.hr_staff)} ${r.reviewer ?? ""}`}
      columns={[
        { label: "Who", cell: (r) => <Person name={full(r.hr_staff)} /> },
        { label: "Kind", width: "16%", cell: (r) => word(REVIEW, r.type) },
        { label: "When", width: "16%", cell: (r) => day(r.review_date) },
        { label: "With", width: "20%", cell: (r) => r.reviewer },
        { label: "Next", width: "16%", cell: (r) => day(r.next_review_date) },
      ]}
      fields={FIELDS}
      save={(r, v) => send("PATCH", `hr/reviews/${r.id}`, v, PEOPLE)}
      create={{ label: "Add a review", title: "Add a review", fields: [{ key: "staff_id", label: "Who", type: "select", required: true, options: choose }, ...FIELDS], initial: { type: "one_to_one", review_date: londonDay(new Date()) }, send: (v) => send("POST", "hr/reviews", v, PEOPLE) }}
      remove={{ title: () => "Delete this review?", text: "The notes go for good.", send: (r) => send("DELETE", `hr/reviews/${r.id}`, undefined, ["removing", "delete a review"]) }}
      empty="No reviews yet"
    />
  );
}

/* ── Checklists ── */

function Templates() {
  const lines = (v: string) => v.split("\n").map((l) => l.trim()).filter(Boolean).map((label) => ({ label }));
  const FIELDS: Field[] = [
    { key: "name", label: "Name", required: true },
    { key: "kind", label: "For someone", type: "select", required: true, options: options(CHECKLIST) },
    { key: "text", label: "Things to do, one on each line", type: "area", rows: 10, required: true },
  ];
  return (
    <Resource
      title="Checklists"
      path="hr/checklist-templates"
      rows={(d) => (d as Row[]).map((t) => ({ ...t, text: ((t.items as Row[]) ?? []).map((i) => i.label).join("\n") }))}
      name={(t) => t.name}
      columns={[
        { label: "Template", cell: (t) => t.name },
        { label: "For someone", width: "22%", cell: (t) => word(CHECKLIST, t.kind).toLowerCase() },
        { label: "Things to do", width: "18%", right: true, cell: (t) => (t.items as Row[] | undefined)?.length ?? 0 },
      ]}
      header={<SwitchView now="templates" />}
      fields={FIELDS}
      save={(t, { text, ...v }) => send("PATCH", `hr/checklist-templates/${t.id}`, { ...v, items: lines(text) })}
      create={{ label: "New template", title: "New template", fields: FIELDS, initial: { kind: "onboarding" }, send: ({ text, ...v }) => send("POST", "hr/checklist-templates", { ...v, items: lines(text) }) }}
      remove={{ title: (t) => `Delete ${t.name}?`, text: "Checklists already started from it stay as they are.", send: (t) => send("DELETE", `hr/checklist-templates/${t.id}`, undefined, ["removing", "delete a checklist template"]) }}
      empty="No templates yet"
      emptySub="Make one and it can be used for everyone who starts or leaves."
    />
  );
}
const SwitchView = ({ now }: { now: "people" | "templates" }) => <Seg label="Show" value={now} options={[["people", "People"], ["templates", "Templates"]] as const} onChange={(v) => openSite(`/admin/hr/checklists${v === "templates" ? "/templates" : ""}`)} />;

function PersonList({ person, items, onClose }: { person: Row; items: Row[]; onClose: () => void }) {
  const templates = useSite<Row[]>("hr/checklist-templates").data ?? [];
  const [add, setAdd] = useState("");
  const { error, busy, act } = useAct();
  const kinds = (["onboarding", "offboarding"] as const).filter((k) => items.some((i) => i.kind === k));
  const kind = kinds.at(-1) ?? "onboarding";
  return (
    <Detail title={full(person)} sub={person.job_title} onClose={onClose}>
      {kinds.map((k) => (
        <section key={k} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <h3>{CHECKLIST[k]}</h3>
          {items.filter((i) => i.kind === k).map((i) => (
            <div key={i.id} style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 32 }}>
              <label style={{ flex: 1, display: "flex", gap: 10, alignItems: "center" }}>
                <input type="checkbox" checked={i.is_done} disabled={busy} onChange={(e) => void act(() => send("PATCH", `hr/checklists/${i.id}`, { is_done: e.target.checked }))} style={{ accentColor: "var(--orange)" }} />
                <span style={{ textDecoration: i.is_done ? "line-through" : undefined, color: i.is_done ? "var(--subtle)" : undefined }}>{i.label}{i.due_date && !i.is_done && <span className="subtle"> by {day(i.due_date)}</span>}</span>
              </label>
              <button className="ib sm" aria-label={`Remove ${i.label}`} disabled={busy} onClick={() => void act(() => send("DELETE", `hr/checklists/${i.id}`))}><Icon name="x" size={12} /></button>
            </div>
          ))}
        </section>
      ))}
      <ErrorNote error={error} />
      <form style={{ display: "flex", gap: 8 }} onSubmit={(e) => { e.preventDefault(); if (add.trim()) void act(() => send("POST", "hr/checklists", { staff_id: person.id, kind, items: [{ label: add.trim() }] })).then((ok) => ok && setAdd("")); }}>
        <input className="input" aria-label="Something else to do" placeholder="Something else to do" value={add} onChange={(e) => setAdd(e.target.value)} />
        <button className="btn" disabled={busy || !add.trim()}>Add</button>
      </form>
      {templates.length > 0 && (
        <section style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <h3>Add from a template</h3>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{templates.map((t) => <button key={t.id} className="btn" disabled={busy} onClick={() => void act(() => send("POST", "hr/checklists", { staff_id: person.id, kind: t.kind, template_id: t.id }))}>{t.name}</button>)}</div>
        </section>
      )}
    </Detail>
  );
}

export function Checklists({ id }: { id?: string }) {
  const { staff } = useStaff();
  const items = useSite<Row[]>(id === "templates" ? null : "hr/checklists");
  const [chosen, setChosen] = useState(id ?? null);
  if (id === "templates") return <Templates />;
  const of = (s: Row) => (items.data ?? []).filter((i) => i.staff_id === s.id);
  const rows = [...staff].filter((s) => s.status !== "left" || of(s).some((i) => !i.is_done)).sort((a, b) => of(b).filter((i) => !i.is_done).length - of(a).filter((i) => !i.is_done).length);
  const person = staff.find((s) => s.id === chosen);
  return (
    <>
      <PageHeader title="Checklists" sub="For people starting and leaving"><SwitchView now="people" /></PageHeader>
      <div className="split">
        <div className="scroll">
          {items.isLoading && <Loading />}
          {items.error && <div style={{ padding: 24 }}><ErrorNote error={items.error} /></div>}
          {items.data && rows.length > 0 && <Table rows={rows} id={(s) => s.id} selected={chosen} onPick={setChosen} columns={[
            { label: "Who", cell: (s) => <Person name={full(s)} /> },
            { label: "Job", width: "30%", cell: (s) => s.job_title },
            { label: "Done", width: "20%", cell: (s) => { const all = of(s); const done = all.filter((i) => i.is_done).length; return all.length === 0 ? <span className="subtle">No checklist</span> : <Pill tone={done === all.length ? "ok" : "open"}>{done} of {all.length}</Pill>; } },
          ]} />}
          {items.data && rows.length === 0 && <Empty title="Nobody on the team yet" />}
        </div>
        {person && <PersonList key={person.id} person={person} items={of(person)} onClose={() => setChosen(null)} />}
      </div>
    </>
  );
}
