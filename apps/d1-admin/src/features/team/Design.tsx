// The design queue as a board: who's asked for what, who's making it, and
// the files that came out of it.

import { useState } from "react";
import { Fields, Form, useFilePick, type Field } from "@/components/form";
import { Icon } from "@/components/Icon";
import { Ask, day, Detail, Do, Facts, Pill, SearchBox, useAct, type Tone } from "@/components/kit";
import { Avatar, ErrorNote, Loading, PageHeader, Seg } from "@/components/ui";
import { CATEGORIES, COLUMNS, EMAILED, MOVES, STATUS } from "@/features/team/queue";
import { useQuery } from "@tanstack/react-query";
import { dayText, fileSize, londonDay, whenTime } from "@/lib/format";
import { openExternal } from "@/lib/native";
import { guard } from "@/lib/nav";
import { signedInEmail } from "@/lib/supabase";
import { useReady } from "@/lib/session";
import { queryClient } from "@/lib/queryClient";
import { send, site, upload, useSite, type Row } from "@/lib/site";

const NEW: Field[] = [
  { key: "title", label: "What's needed", required: true, placeholder: "Carol service poster" },
  { key: "brief", label: "The brief", type: "area", rows: 5, required: true, hint: "What it's for, what it should say, and anything it must include." },
  { key: "category", label: "Kind", type: "select", required: true, half: true, options: CATEGORIES },
  { key: "needed_by", label: "Needed by", type: "date", half: true },
  { key: "specs", label: "Size and format", placeholder: "A3 poster and an Instagram square" },
  { key: "requester_name", label: "Who asked", required: true, half: true },
  { key: "requester_email", label: "Their email", type: "email", required: true, half: true },
  { key: "fast", label: "Urgent", type: "switch", hint: "Goes to the top of the queue." },
];

/** "Due Friday", and whether that's soon enough to worry. */
function due(t: Row): { text: string; soon: boolean } | null {
  if (!t.needed_by || ["closed", "cancelled"].includes(t.status)) return null;
  const today = londonDay(new Date());
  const days = Math.round((Date.parse(t.needed_by) - Date.parse(today)) / 86_400_000);
  if (days < 0) return { text: `Was due ${dayText(t.needed_by, { day: "numeric", month: "short" })}`, soon: true };
  if (days === 0) return { text: "Due today", soon: true };
  if (days < 7) return { text: `Due ${dayText(t.needed_by, { weekday: "long" })}`, soon: days < 4 };
  return { text: `Due ${dayText(t.needed_by, { day: "numeric", month: "short" })}`, soon: false };
}

const tone = (status: string): Tone => (status === "open" || status === "changes_requested" ? "open" : status === "closed" ? "ok" : "done");

function Files({ ticket, files }: { ticket: Row; files: Row[] }) {
  const path = `design/tickets/${ticket.id}/deliverables`;
  const [link, setLink] = useState<Row | null>(null);
  const { error, act, busy } = useAct();
  const file = useFilePick(async (f) => {
    await upload(`${path}/upload`, f);
    await queryClient.invalidateQueries({ queryKey: ["site"] });
  }, "");
  return (
    <section style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <h3>Files</h3>
      {files.length === 0 && <span className="subtle">None yet.</span>}
      {files.map((f) => (
        <div key={f.id} className="strip">
          <Icon name="file" />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="ellipsis" style={{ fontWeight: 600 }}>{f.file_name}</div>
            <div className="subtle" style={{ fontSize: 12 }}>{[f.storage_kind === "link" ? "Link" : fileSize(f.size_bytes), ticket.revision > 1 && `Round ${f.revision}`].filter(Boolean).join(", ")}</div>
          </div>
          <button className="btn sm" disabled={busy} onClick={() => void act(async () => openExternal((await site<{ url: string }>(`${path}/${f.id}/download?format=json`)).url))}>Open</button>
          <Ask label={<Icon name="trash" size={14} label="Delete file" />} className="btn sm danger-text" title={`Delete ${f.file_name}?`} text="The requester won't be able to download it any more." action="Delete" run={() => send("DELETE", `${path}/${f.id}`, undefined, ["removing", "delete a design file"])} />
        </div>
      ))}
      <ErrorNote error={error ?? file.error} />
      {file.input}
      {link ? (
        <div className="form">
          <Fields fields={[{ key: "file_name", label: "What it is", placeholder: "Poster, print ready" }, { key: "url", label: "Google Drive or Playbook link", placeholder: "https://…" }]} values={link} set={(p) => setLink({ ...link, ...p })} />
          <div style={{ display: "flex", gap: 8 }}>
            <button className="btn primary" disabled={busy || !link.url || !link.file_name} onClick={() => void act(() => send("POST", `${path}/link`, link)).then((ok) => ok && setLink(null))}>Add link</button>
            <button className="btn" onClick={() => setLink(null)}>Cancel</button>
          </div>
        </div>
      ) : (
        <div style={{ display: "flex", gap: 8 }}>
          <button className="btn" disabled={file.busy} onClick={file.pick}>{file.busy ? "Sending…" : "Add a file"}</button>
          <button className="btn" onClick={() => setLink({ url: "", file_name: "" })}>Add a link</button>
        </div>
      )}
    </section>
  );
}

function History({ ticket, events }: { ticket: Row; events: Row[] }) {
  const [body, setBody] = useState("");
  const [internal, setInternal] = useState(true);
  const { error, busy, act } = useAct();
  return (
    <section style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <h3>Notes and history</h3>
      <textarea className="input" rows={2} aria-label="Write a note" placeholder="Write a note" value={body} onChange={(e) => setBody(e.target.value)} />
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <Seg label="Who sees it" value={internal ? "team" : "all"} options={[["team", "Design team"], ["all", "Requester too"]] as const} onChange={(v) => setInternal(v === "team")} />
        <span style={{ flex: 1 }} />
        <button className="btn" disabled={busy || !body.trim()} onClick={() => void act(() => send("POST", `design/tickets/${ticket.id}/notes`, { body: body.trim(), is_internal: internal })).then((ok) => ok && setBody(""))}>Add note</button>
      </div>
      <ErrorNote error={error} />
      {[...events].reverse().map((e) => (
        <div key={e.id} style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <span className="subtle" style={{ fontSize: 12 }}>{e.actor_name ?? e.actor_email ?? "The website"}, {whenTime(e.created_at)}{e.kind === "note" && e.is_internal ? ", design team only" : ""}</span>
          {e.to_status && <span>Moved to {STATUS[e.to_status]?.toLowerCase() ?? e.to_status}</span>}
          {e.body && <span className="selectable" style={{ whiteSpace: "pre-wrap", lineHeight: "18px" }}>{e.body}</span>}
        </div>
      ))}
    </section>
  );
}

function Ticket({ ticket, onClose }: { ticket: Row; onClose: () => void }) {
  const { me } = useReady();
  const full = useSite<{ deliverables: Row[]; events: Row[] }>(`design/tickets/${ticket.id}`);
  const move = (to: string) => send("POST", `design/tickets/${ticket.id}/status`, { to, actor_name: me.displayName });
  const files = full.data?.deliverables ?? [];
  const who = String(ticket.requester_name).split(" ")[0];
  return (
    <Detail title={ticket.title} pill={<Pill tone={tone(ticket.status)}>{STATUS[ticket.status]}</Pill>} sub={`DT-${String(ticket.ref).padStart(4, "0")}`} wide onClose={onClose}>
      <p className="selectable" style={{ whiteSpace: "pre-wrap", lineHeight: "20px" }}>{ticket.brief}</p>
      <Facts rows={[["For", ticket.requester_name], ["Email", ticket.requester_email], ["Phone", ticket.requester_phone], ["Kind", CATEGORIES.find(([k]) => k === ticket.category)?.[1]], ["Size and format", ticket.specs], ["Needed by", day(ticket.needed_by)], ["Making it", ticket.assignee_name ?? ticket.assignee_email]]} />
      {(MOVES[ticket.status] ?? []).length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {MOVES[ticket.status].map(([to, label], i) => {
            const className = `btn wide${i === 0 ? " primary" : ""}`;
            return EMAILED.includes(to) && to !== "claimed" ? (
              <Ask key={to} label={label} className={className} title={to === "delivered" ? `Send it to ${who}?` : `Finish “${ticket.title}”?`} text={`${who} gets an email to say so.${to === "delivered" && files.length === 0 ? " There are no files on it yet." : ""}`} run={() => move(to)} />
            ) : (
              <Do key={to} label={label} className={className} run={() => move(to)} />
            );
          })}
        </div>
      )}
      {full.isLoading && <Loading />}
      <ErrorNote error={full.error} />
      {full.data && <Files ticket={ticket} files={files} />}
      {full.data && <History ticket={ticket} events={full.data.events} />}
      {MOVES[ticket.status]?.length > 0 && <div style={{ borderTop: "0.5px solid var(--sep)", paddingTop: 16 }}><Ask label="Cancel this request" title={`Cancel “${ticket.title}”?`} text={`${who} gets an email to say it isn't going ahead.`} action="Cancel the request" run={() => send("POST", `design/tickets/${ticket.id}/status`, { to: "cancelled", actor_name: me.displayName }, ["removing", "cancel a design request"])} /></div>}
    </Detail>
  );
}

export function Design({ id }: { id?: string }) {
  const { me } = useReady();
  const tickets = useSite<Row[]>("design/tickets", 5 * 60_000);
  const [mine, setMine] = useState<"all" | "mine">("all");
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState<string | null>(id ?? null);
  const q = query.trim().toLowerCase();
  const email = useQuery({ queryKey: ["signed-in-email"], queryFn: signedInEmail }).data;
  const isMine = (t: Row) => Boolean(email) && String(t.assignee_email ?? "").toLowerCase() === email;
  const claim = (t: Row) => send("POST", `design/tickets/${t.id}/status`, { to: "claimed", actor_name: me.displayName });
  const all = (tickets.data ?? []).filter((t) => (mine === "all" || isMine(t)) && (!q || `${t.title} ${t.requester_name} ${t.brief} DT-${String(t.ref).padStart(4, "0")}`.toLowerCase().includes(q)));
  const open = (tickets.data ?? []).find((t) => t.id === chosen || String(t.ref) === chosen);
  const waiting = (tickets.data ?? []).filter((t) => t.status === "open").length;
  const choose = (next: string | null) => guard(() => setChosen(next));

  return (
    <>
      <PageHeader title="Design tickets" sub={tickets.data ? (waiting ? `${waiting} ${waiting === 1 ? "needs" : "need"} someone` : "Nothing waiting") : undefined}>
        <Seg label="Whose" value={mine} options={[["all", "Everyone"], ["mine", "Mine"]] as const} onChange={setMine} />
        <SearchBox label="Search tickets" value={query} onChange={setQuery} />
        <button className="btn primary" onClick={() => choose("new")}>New ticket</button>
      </PageHeader>
      <div className="split">
        <div className="board">
          {tickets.isLoading && <Loading />}
          <ErrorNote error={tickets.error} />
          {tickets.data && COLUMNS.map((c) => {
            const cards = all.filter((t) => c.statuses.includes(t.status));
            const last = c.title === "Finished";
            return (
              <section key={c.title} aria-label={c.title}>
                <h2 style={{ fontSize: 13, fontWeight: 700, display: "flex", gap: 7 }}>{c.title}<span className="subtle" style={{ fontWeight: 500 }}>{cards.length}</span></h2>
                {(last ? cards.slice(-8).reverse() : cards).map((t) => {
                  const d = due(t);
                  return (
                    <div key={t.id} className="ticket" role="button" tabIndex={0} aria-current={open?.id === t.id} onClick={() => choose(t.id)} onKeyDown={(e) => { if (e.key === "Enter" && e.target === e.currentTarget) choose(t.id); }}>
                      <div>
                        <div style={{ fontSize: 14, lineHeight: "18px", fontWeight: 600, overflowWrap: "anywhere" }}>{t.title}</div>
                        <div className="subtle" style={{ fontSize: 12, marginTop: 2 }}>For {t.requester_name}</div>
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: 6, minHeight: 26 }}>
                        {d && <Pill tone={d.soon ? "open" : "done"}>{d.text}</Pill>}
                        {t.priority === "fast_track" && !last && <Pill tone="bad">Urgent</Pill>}
                        {t.status === "changes_requested" && <Pill tone="open">Changes</Pill>}
                        {t.status === "cancelled" && <Pill>Cancelled</Pill>}
                        <span style={{ flex: 1 }} />
                        {t.status === "open" ? (
                          <span onClick={(e) => e.stopPropagation()}><Do label="Claim" className="btn sm" run={() => claim(t)} /></span>
                        ) : (t.assignee_name || t.assignee_email) && <span title={t.assignee_name ?? t.assignee_email}><Avatar name={t.assignee_name ?? t.assignee_email} size={24} /></span>}
                      </div>
                    </div>
                  );
                })}
                {last && cards.length > 8 && <span className="subtle" style={{ fontSize: 12 }}>And {cards.length - 8} older ones. Search to find them.</span>}
              </section>
            );
          })}
        </div>
        {chosen === "new" && (
          <Detail title="New ticket" sub="For when someone asks you in person" wide onClose={() => setChosen(null)}>
            <Form fields={NEW} initial={{ category: "social" }} action="Create ticket" onCancel={() => setChosen(null)} onSave={async ({ fast, ...v }) => {
              const made = await send<Row>("POST", "design/tickets", { ...v, priority: fast ? "fast_track" : "normal" });
              setChosen(made.id);
            }} />
          </Detail>
        )}
        {open && <Ticket key={open.id} ticket={open} onClose={() => setChosen(null)} />}
      </div>
    </>
  );
}
