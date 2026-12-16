// System: who can sign in to the admin, everything anyone has done, and help.

import { useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { PLAYLISTS, WELCOME_VIDEO, videosFor, type AdminHelpVideo } from "@web/lib/adminHelpVideos";
import { AUDIT_ACTIONS, AUDIT_SECTIONS } from "@web/lib/audit";
import { ADMIN_ROLES, ROLE_LABELS, type RoleFlags } from "@web/lib/adminRoles";
import type { Field } from "@/components/form";
import { Icon } from "@/components/Icon";
import { Ask, Pill, Resource, SearchBox, useAct } from "@/components/kit";
import { Avatar, Empty, ErrorNote, Loading, PageHeader } from "@/components/ui";
import { can } from "@/lib/areas";
import { config } from "@/lib/config";
import { plural, whenTime } from "@/lib/format";
import { openExternal } from "@/lib/native";
import { useReady } from "@/lib/session";
import { signedInEmail } from "@/lib/supabase";
import { useQuery } from "@tanstack/react-query";
import { send, site, type Row } from "@/lib/site";

/* ── Users ── */

const ROLES: Field[] = ADMIN_ROLES.map((r) => ({ key: r, label: ROLE_LABELS[r], type: "switch" }));
const held = (u: Row) => ADMIN_ROLES.filter((r) => u[r]).map((r) => ROLE_LABELS[r].replace(" Admin", ""));

export function Users({ id }: { id?: string }) {
  const mine = useQuery({ queryKey: ["signed-in-email"], queryFn: signedInEmail }).data;
  const me = (u: Row) => String(u.email).toLowerCase() === mine;
  return (
    <Resource
      title="Users and access"
      sub={(rows) => `${plural(rows.length, "person", "people")} can sign in to the admin`}
      path="users"
      id={(u) => u.auth_user_id}
      open={id}
      name={(u) => u.email}
      detailSub={(u) => (me(u) ? "This is you" : undefined)}
      search={(u) => `${u.email} ${held(u).join(" ")}`}
      columns={[
        { label: "Who", width: "42%", cell: (u) => <span style={{ display: "flex", alignItems: "center", gap: 10 }}><Avatar name={u.email} size={28} /><span>{u.email}{me(u) && <span className="subtle" style={{ fontWeight: 400 }}> You</span>}</span></span> },
        { label: "Looks after", cell: (u) => <span style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>{held(u).map((r) => <Pill key={r} tone={r === "Super" ? "open" : "done"}>{r === "Super" ? "Everything" : r}</Pill>)}</span> },
      ]}
      fields={[{ key: "email", label: "Email", type: "email", required: true }, ...ROLES]}
      save={(u, v) => send("PATCH", `users/${u.auth_user_id}`, v, ["people", "change what someone can open"])}
      create={{ label: "Add someone", title: "Add someone", action: "Add them", fields: [{ key: "email", label: "Email", type: "email", required: true }, { key: "password", label: "First password", type: "password", required: true, hint: "Give it to them yourself. They set up two-factor sign-in the first time." }, ...ROLES], initial: {}, send: (v) => send("POST", "users", v, ["people", "give someone access to the admin"]) }}
      bottom={(u) => !me(u) && (
        <div style={{ borderTop: "0.5px solid var(--sep)", paddingTop: 16 }}>
          <Ask label="Reset two-factor sign-in" className="btn" title={`Reset two-factor for ${u.email}?`} text="For when they've lost their phone. They set it up again the next time they sign in. Make sure it's really them asking." action="Reset it" run={() => send("DELETE", `users/${u.auth_user_id}/two-factor`, undefined, ["people", "reset someone's two-factor sign-in"])} />
        </div>
      )}
      remove={{ label: "Remove access", when: (u) => !me(u), title: (u) => `Remove ${u.email}?`, text: "Their login is deleted and they can't get in again.", send: (u) => send("DELETE", `users/${u.auth_user_id}`, undefined, ["people", "remove someone's access"]) }}
      empty="Nobody yet"
    />
  );
}

/* ── Audit log ── */

interface Log { entries: Row[]; nextBefore: string | number | null; facets?: { actors?: Record<string, number> } | null }
const when = (iso: string) => whenTime(iso).replace(/ (\d\d:\d\d)$/, ", $1");
const section = (s: string) => (AUDIT_SECTIONS as Record<string, { label: string }>)[s]?.label ?? s;
const action = (a: string) => (AUDIT_ACTIONS as Record<string, { label: string }>)[a]?.label ?? a;
const value = (v: unknown) => (v === null || v === undefined || v === "" ? "nothing" : typeof v === "object" ? JSON.stringify(v).slice(0, 160) : String(v).replace(/<[^>]+>/g, " ").slice(0, 200));

export function AuditLog({ id }: { id?: string }) {
  const [filter, setFilter] = useState<Row>({ range: "week", q: id ?? "" });
  const [chosen, setChosen] = useState<string | null>(null);
  const [answer, setAnswer] = useState<{ answer: string; entries: Row[] } | null>(null);
  const [question, setQuestion] = useState("");
  const { error, busy, act } = useAct();
  const mine = useQuery({ queryKey: ["signed-in-email"], queryFn: signedInEmail }).data;
  const query = new URLSearchParams(Object.entries(filter).filter(([, v]) => v) as [string, string][]).toString();
  const log = useInfiniteQuery({
    queryKey: ["site", "audit", query],
    queryFn: ({ pageParam }) => site<Log>(`audit?${query}${pageParam ? `&before=${encodeURIComponent(pageParam)}` : ""}`),
    initialPageParam: null as string | number | null,
    getNextPageParam: (last) => last.nextBefore,
  });
  const entries = log.data?.pages.flatMap((p) => p.entries) ?? [];
  const actors = [...new Set([...Object.keys(log.data?.pages[0].facets?.actors ?? {}), filter.actor].filter(Boolean))].sort() as string[];
  const choose = (key: string, label: string, first: string, options: (readonly [string, string])[]) => (
    <select className="input" style={{ width: "auto", height: 30, maxWidth: 170 }} aria-label={label} value={filter[key] ?? ""} onChange={(e) => setFilter({ ...filter, [key]: e.target.value })}>
      {first && <option value="">{first}</option>}
      {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
    </select>
  );
  return (
    <>
      <PageHeader title="Audit log" sub="Everything done in the admin">
        {choose("actor", "Who", "Anyone", actors.map((a) => [a, a] as const))}
        {choose("section", "Where", "Every area", Object.entries(AUDIT_SECTIONS).map(([k, s]) => [k, s.label] as const))}
        {choose("range", "When", "", [["today", "Today"], ["week", "Last 7 days"], ["month", "Last 30 days"], ["quarter", "Last 90 days"], ["all", "Always"]])}
        <SearchBox label="Search the log" value={filter.q} onChange={(q) => setFilter({ ...filter, q })} />
      </PageHeader>
      <div className="scroll" style={{ flex: 1, minHeight: 0 }}>
        <form style={{ display: "flex", gap: 8, padding: "14px 24px" }} onSubmit={(e) => { e.preventDefault(); void act(async () => { setAnswer(null); setAnswer(await site("audit/ask", { method: "POST", body: { question: question.trim() } })); }); }}>
          <input className="input" aria-label="Ask about the log" placeholder="Ask about it, such as who changed the banner last week" value={question} onChange={(e) => setQuestion(e.target.value)} />
          <button className="btn" disabled={busy || !question.trim()}>{busy ? "Looking…" : "Ask"}</button>
        </form>
        {(answer || error) && <div style={{ padding: "0 24px 14px" }}>{answer && <div className="note selectable" style={{ whiteSpace: "pre-wrap" }}>{answer.answer}{answer.entries.length > 0 && <ul style={{ margin: "8px 0 0", paddingLeft: 18 }}>{answer.entries.slice(0, 8).map((e) => <li key={e.id}>{e.summary} <span className="subtle">{e.actor_email ?? "The website"}, {when(e.created_at)}</span></li>)}</ul>}</div>}<ErrorNote error={error} /></div>}
        {log.isLoading && <Loading />}
        {log.error && <div style={{ padding: 24 }}><ErrorNote error={log.error} /></div>}
        {entries.length > 0 && (
          <table className="tbl">
            <thead><tr><th style={{ width: "24%" }}>Who</th><th>What</th><th style={{ width: "16%" }}>Area</th><th className="r" style={{ width: "16%" }}>When</th></tr></thead>
            <tbody>
              {entries.flatMap((e) => {
                const key = String(e.id);
                const changes = Object.entries((e.changes ?? {}) as Record<string, Row>);
                const open = chosen === key;
                const who = e.actor_email ? (String(e.actor_email).toLowerCase() === mine ? "You" : e.actor_email) : "The website";
                return [
                  <tr key={key} className="pick" onClick={() => setChosen(open ? null : key)}>
                    <th scope="row"><span style={{ display: "flex", alignItems: "center", gap: 10 }}><Avatar name={e.actor_email ?? "Website"} size={26} /><span>{who}</span></span></th>
                    <td><button className="pick-btn" aria-expanded={open}>{e.summary}</button></td>
                    <td><Pill>{section(e.section)}</Pill></td>
                    <td className="r subtle">{when(e.created_at)}</td>
                  </tr>,
                  open && (
                    <tr key={`${key}-more`}>
                      <td colSpan={4} style={{ background: "var(--fill)" }} className="selectable">
                        {changes.length ? <dl className="kv" style={{ gridTemplateColumns: "180px 1fr" }}>{changes.flatMap(([field, c]) => [<dt key={`${field}k`}>{field.replace(/_/g, " ")}</dt>, <dd key={field} style={{ textAlign: "left" }}>{c && typeof c === "object" && "to" in c ? <>{value(c.from)} <Icon name="chevronRight" size={11} label="became" /> {value(c.to)}</> : value(c)}</dd>])}</dl> : <span className="subtle">{action(e.action)}. Nothing more was recorded.</span>}
                      </td>
                    </tr>
                  ),
                ];
              })}
            </tbody>
          </table>
        )}
        {log.data && entries.length === 0 && <Empty title="Nothing matches" sub="Try a longer time or another area." />}
        {log.hasNextPage && <div style={{ display: "flex", justifyContent: "center", padding: 20 }}><button className="btn" disabled={log.isFetchingNextPage} onClick={() => void log.fetchNextPage()}>{log.isFetchingNextPage ? "Loading…" : "Show older"}</button></div>}
      </div>
    </>
  );
}

/* ── Help ── */

export function Help() {
  const { roles } = useReady();
  const flags = Object.fromEntries(ADMIN_ROLES.map((r) => [r, can(roles, r)])) as RoleFlags;
  const videos: AdminHelpVideo[] = [WELCOME_VIDEO, ...videosFor(flags)];
  return (
    <>
      <PageHeader title="Help" sub="Short videos for what you look after">{PLAYLISTS.map((p) => <button key={p.url} className="btn" onClick={() => void openExternal(p.url)}>{p.label.replace(" videos on YouTube", "")}</button>)}</PageHeader>
      <div className="scroll" style={{ flex: 1, minHeight: 0, padding: 24 }}>
        <div className="tiles" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(270px, 1fr))" }}>
          {videos.map((v) => (
            <button key={v.id} className="stat" style={{ padding: 0, overflow: "hidden" }} disabled={!v.youtubeId} onClick={() => void openExternal(`https://www.youtube.com/watch?v=${v.youtubeId}`)}>
              {v.poster && <img src={new URL(v.poster, config.apiBaseUrl).toString()} alt="" style={{ width: "100%", aspectRatio: "16 / 9", objectFit: "cover", display: "block" }} />}
              <span style={{ padding: 14, display: "flex", flexDirection: "column", gap: 4 }}><strong style={{ fontWeight: 600 }}>{v.title}</strong><span className="muted" style={{ lineHeight: "18px" }}>{v.description}</span><span className="subtle" style={{ fontSize: 12 }}>{v.youtubeId ? `Plays on YouTube${v.length ? `, ${v.length}` : ""}` : "Coming soon"}</span></span>
            </button>
          ))}
        </div>
      </div>
    </>
  );
}
