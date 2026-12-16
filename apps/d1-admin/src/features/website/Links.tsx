// Links pages: the list, and the editor with the page on a phone beside it.

import { useRef, useState, type ReactNode } from "react";
import { THEME_PRESETS } from "@web/lib/linkPages/theme";
import { QrSheet } from "@/components/QrCode";
import { Fields, FieldInput, Form, useDraft, type Field } from "@/components/form";
import { Icon } from "@/components/Icon";
import { Ask, Detail, Pill, Table } from "@/components/kit";
import { Bars, Figures } from "@/components/charts";
import { Empty, ErrorNote, Loading, PageHeader, Seg, Switch } from "@/components/ui";
import { config } from "@/lib/config";
import { dateAndTime, plural, whenTime } from "@/lib/format";
import { guard, nav, saved } from "@/lib/nav";
import { send, useSite, useSiteFresh, type Row } from "@/lib/site";
import { BLOCKS, LOOK, QUESTIONS, SOCIALS, blockTitle, flat, newQuestion, patchTheme } from "@/features/website/linkBlocks";
import { useChurchEvents } from "@/features/website/events";
import { LinkPreview } from "@/features/website/LinkPreview";

const address = (slug: string) => new URL(slug === "main" ? "/links" : `/links/${slug}`, config.apiBaseUrl).toString();
const short = (slug: string) => address(slug).replace(/^https?:\/\//, "");
const open = (id?: string) => nav.openSite("website", "/admin/links", id);

export function Links({ id }: { id?: string }) {
  return id && id !== "new" ? <Editor id={id} /> : <Pages making={id === "new"} />;
}

function Pages({ making }: { making: boolean }) {
  const q = useSite<{ pages: Row[] }>("links");
  const [adding, setAdding] = useState(making);
  const pages = q.data?.pages ?? [];
  return (
    <>
      <PageHeader title="Links pages" sub="One address with all your links on it"><button className="btn primary" onClick={() => setAdding(true)}>New page</button></PageHeader>
      <div className="split">
        <div className="scroll">
          {q.isLoading && <Loading />}
          {q.error && <div style={{ padding: 24 }}><ErrorNote error={q.error} /></div>}
          {pages.length > 0 && <Table rows={pages} id={(p) => p.id} onPick={open} columns={[
            { label: "Page", cell: (p) => <>{p.title || "Untitled"}<div className="subtle" style={{ fontSize: 12, fontWeight: 400 }}>{short(p.slug)}</div></> },
            { label: "Parts", width: "11%", right: true, cell: (p) => p.blockCount },
            { label: "Views, 30 days", width: "16%", right: true, cell: (p) => p.views30 },
            { label: "Clicks, 30 days", width: "16%", right: true, cell: (p) => p.clicks30 },
            { label: "Status", width: "14%", cell: (p) => <Pill tone={p.published ? "ok" : "done"}>{p.published ? "Published" : "Hidden"}</Pill> },
          ]} />}
          {q.data && pages.length === 0 && <Empty title="No links pages yet" />}
        </div>
        {adding && (
          <Detail title="New links page" onClose={() => setAdding(false)}>
            <Form action="Create page" initial={{}} onCancel={() => setAdding(false)} fields={[
              { key: "title", label: "Name", required: true, max: 80 },
              { key: "slug", label: "Address", required: true, hint: `${short("")}your-address. Small letters, numbers and dashes.` },
              { key: "duplicateFrom", label: "Start from", type: "select", placeholder: "A blank page", options: pages.map((p) => [p.id, p.title || p.slug]) },
            ]} onSave={async (v) => { const made = await send<Row>("POST", "links", v); saved(() => open(made.id ?? made.page?.id)); }} />
          </Detail>
        )}
      </div>
    </>
  );
}

const PROFILE: Field[] = [
  { key: "avatar_url", label: "Photo", type: "image", to: "links/upload" },
  { key: "title", label: "Name", max: 80 },
  { key: "bio", label: "A line or two", type: "area", rows: 3, max: 300 },
  { key: "socials_position", label: "Social links go", type: "select", required: true, options: [["top", "Under the name"], ["bottom", "At the bottom"]] },
];
const SETTINGS: Field[] = [
  { key: "seo_title", label: "Title in search results", max: 70, placeholder: "The page's name" },
  { key: "seo_description", label: "Description in search results", type: "area", rows: 2, max: 200 },
  { key: "og_image_url", label: "Picture when it's shared", type: "image", to: "links/upload" },
  { key: "noindex", label: "Keep it out of search results", type: "switch" },
];

type TabKey = "blocks" | "look" | "profile" | "settings" | "answers" | "stats";

function Editor({ id }: { id: string }) {
  const q = useSiteFresh<Row>(`links/${id}`);
  const back = <button className="ib" aria-label="All links pages" onClick={() => open()}><Icon name="chevronLeft" /></button>;
  // Only what was just fetched: starting from an older copy would be refused on saving.
  if (q.data && q.isFetchedAfterMount) return <Edit id={id} data={q.data} back={back} />;
  return <><PageHeader title="Links page">{back}</PageHeader>{!q.error ? <Loading /> : <div style={{ padding: 24 }}><ErrorNote error={q.error} /></div>}</>;
}

function Edit({ id, data, back }: { id: string; data: Row; back: ReactNode }) {
  const events = useChurchEvents();
  const version = useRef<string>(data.updatedAt);
  const [live, setLive] = useState<Row>(data.page);
  const [tab, setTab] = useState<TabKey>("blocks");
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [qr, setQr] = useState(false);
  const [copied, setCopied] = useState(false);
  const d = useDraft({ page: data.page, blocks: data.blocks }, async (v) => {
    const saved = await send<{ updatedAt: string }>("PUT", `links/${id}`, { ...v, updatedAt: version.current });
    version.current = saved.updatedAt;
    setLive(v.page);
  });
  const page = d.values.page as Row;
  const blocks = d.values.blocks as Row[];
  const main = page.slug === "main";
  const setPage = (patch: Row) => d.set({ page: { ...page, ...patch } });
  const setBlocks = (next: Row[]) => d.set({ blocks: next });
  const patchBlock = (key: string, patch: Row) => setBlocks(blocks.map((b) => (b.id === key ? { ...b, ...patch } : b)));
  const move = (i: number, by: number) => {
    const next = [...blocks];
    next.splice(i + by, 0, ...next.splice(i, 1));
    setBlocks(next);
  };
  const socials = (page.socials ?? []) as Row[];
  const url = address(live.slug);

  return (
    <>
      <PageHeader title={page.title || "Untitled"} sub={short(live.slug)}>
        {back}
        <button className="btn" onClick={() => void navigator.clipboard.writeText(url).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); })}>{copied ? "Copied" : "Copy link"}</button>
        <button className="btn" onClick={() => setQr(true)}>QR code</button>
        {!main && page.published && <button className="btn" disabled={d.busy} onClick={() => void d.save({ page: { ...page, published: false } })}>Hide page</button>}
        <button className="btn primary" disabled={d.busy || (page.published && !d.dirty)} onClick={() => void d.save({ page: { ...page, published: true } })}>{d.busy ? "Saving…" : live.published ? "Publish changes" : "Publish"}</button>
      </PageHeader>
      {qr && <QrSheet url={url} name={page.title || "Links"} onClose={() => setQr(false)} />}
      <div className="split">
        <div className="scroll">
          <div style={{ maxWidth: 620, margin: "0 auto", padding: "22px 24px 48px", display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <Seg label="Part of the page" value={tab} onChange={setTab} options={[["blocks", "Blocks"], ["look", "Appearance"], ["profile", "Profile"], ["settings", "Settings"], ["answers", "Responses"], ["stats", "Stats"]] as const} />
              {tab === "blocks" && <button className="btn" onClick={() => setAdding(!adding)} aria-expanded={adding}><Icon name="plus" size={14} /> Add block</button>}
            </div>
            <ErrorNote error={d.error} />
            {d.dirty && !live.published && <div><button className="btn" disabled={d.busy} onClick={() => void d.save()}>Save without publishing</button></div>}

            {tab === "blocks" && adding && (
              <div className="tiles" style={{ gridTemplateColumns: "repeat(4, 1fr)", gap: 8 }}>
                {Object.entries(BLOCKS).map(([type, b]) => (
                  <button key={type} className="strip" onClick={() => { const made = { id: crypto.randomUUID(), type, data: b.start(), active: true, starts_at: null, ends_at: null }; setBlocks([...blocks, made]); setEditing(made.id); setAdding(false); }}><Icon name={b.icon} size={16} />{b.label}</button>
                ))}
              </div>
            )}
            {tab === "blocks" && blocks.map((b, i) => {
              const kind = BLOCKS[b.type];
              const isOpen = editing === b.id;
              return (
                <div key={b.id} className="card">
                  <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 12px" }}>
                    <span style={{ display: "flex", flexDirection: "column" }}>
                      <button className="ib" style={{ width: 22, height: 16 }} aria-label={`Move ${blockTitle(b)} up`} disabled={i === 0} onClick={() => move(i, -1)}><Icon name="chevronUp" size={13} /></button>
                      <button className="ib" style={{ width: 22, height: 16 }} aria-label={`Move ${blockTitle(b)} down`} disabled={i === blocks.length - 1} onClick={() => move(i, 1)}><Icon name="chevronDown" size={13} /></button>
                    </span>
                    <span className="need-icon"><Icon name={kind?.icon ?? "page"} /></span>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span className="ellipsis" style={{ display: "block", fontWeight: 600 }}>{blockTitle(b)}</span>
                      <span className="subtle ellipsis" style={{ display: "block", fontSize: 12 }}>{b.data?.url || kind?.label}</span>
                    </span>
                    <button className="row" aria-pressed={b.active} aria-label={`${blockTitle(b)} is ${b.active ? "showing" : "hidden"}. Change`} onClick={() => patchBlock(b.id, { active: !b.active })}><Pill tone={b.active ? "ok" : "done"}>{!b.active ? "Hidden" : b.starts_at && Date.parse(b.starts_at) > Date.now() ? `From ${dateAndTime(b.starts_at)}` : "Showing"}</Pill></button>
                    <button className="ib sm" aria-label={`Edit ${blockTitle(b)}`} aria-expanded={isOpen} onClick={() => setEditing(isOpen ? null : b.id)}><Icon name={isOpen ? "chevronUp" : "pencil"} size={15} /></button>
                  </div>
                  {isOpen && kind && (
                    <div style={{ padding: "14px 14px 16px", borderTop: "0.5px solid var(--sep)" }} className="form">
                      <Fields fields={kind.fields(events.options)} values={b.data} set={(patch) => {
                        const event = patch.event_identifier ? events.find(patch.event_identifier) : null;
                        // The website wants empty text, never nothing.
                        const tidy = Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, v ?? (k === "count" ? 3 : "")]));
                        patchBlock(b.id, { data: { ...b.data, ...tidy, ...(event ? { event_name: event.name, event_sequence: event.sequence } : {}) } });
                      }} />
                      {b.type === "form" && <Questions fields={b.data.fields} set={(fields) => patchBlock(b.id, { data: { ...b.data, fields } })} />}
                      <Fields fields={[{ key: "starts_at", label: "Show from", type: "moment", half: true }, { key: "ends_at", label: "Hide after", type: "moment", half: true }]} values={b} set={(patch) => patchBlock(b.id, patch)} />
                      <div><button className="btn danger-text" onClick={() => setBlocks(blocks.filter((x) => x.id !== b.id))}>Remove</button></div>
                    </div>
                  )}
                </div>
              );
            })}
            {tab === "blocks" && blocks.length === 0 && <Empty title="Nothing on the page yet" sub="Add a block to start." />}

            {tab === "look" && (
              <>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
                  {THEME_PRESETS.map((p) => <button key={p.key} className="strip" aria-pressed={page.theme?.preset === p.key} title={p.description} onClick={() => setPage({ theme: p.theme })}><span style={{ width: 26, height: 26, borderRadius: 13, border: "1px solid var(--sep)", background: p.theme.background.type === "gradient" ? p.theme.background.gradient : p.theme.background.color }} />{p.label}</button>)}
                </div>
                {LOOK.map(([title, fields]) => <section key={title} className="card form" style={{ padding: 16 }}><h3>{title}</h3><Fields fields={fields} values={flat(page.theme)} set={(patch) => setPage({ theme: patchTheme(page.theme, patch) })} /></section>)}
              </>
            )}
            {tab === "profile" && (
              <div className="form">
                <Fields fields={PROFILE} values={page} set={(p) => setPage(Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v ?? ""])))} />
                <h3>Social links</h3>
                {socials.map((s, i) => (
                  <div key={i} style={{ display: "flex", gap: 8 }}>
                    <select className="input" style={{ width: 150 }} aria-label="Where" value={s.platform} onChange={(e) => setPage({ socials: socials.map((x, j) => (j === i ? { ...x, platform: e.target.value } : x)) })}>{SOCIALS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select>
                    <input className="input" aria-label="Address" placeholder={s.platform === "email" ? "mailto:…" : s.platform === "phone" ? "tel:…" : "https://…"} value={s.url} onChange={(e) => setPage({ socials: socials.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)) })} />
                    <button className="ib" aria-label="Remove" onClick={() => setPage({ socials: socials.filter((_, j) => j !== i) })}><Icon name="x" size={14} /></button>
                  </div>
                ))}
                <div><button className="btn" onClick={() => setPage({ socials: [...socials, { platform: "instagram", url: "" }] })}><Icon name="plus" size={14} /> Add one</button></div>
              </div>
            )}
            {tab === "settings" && (
              <div className="form">
                {!main && <FieldInput field={{ key: "slug", label: "Address", hint: "Changing it breaks links and QR codes already out there." }} values={page} set={setPage} />}
                <Fields fields={SETTINGS} values={page} set={(p) => setPage(Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v ?? ""])))} />
                {!main && <div style={{ marginTop: 10 }}><Ask label="Delete page" title={`Delete ${page.title || "this page"}?`} text="The page, its stats and any answers to its forms go for good." run={async () => { await send("DELETE", `links?id=${id}`, undefined, ["removing", "delete a links page"]); d.reset(); saved(() => open()); }} /></div>}
              </div>
            )}
            {tab === "answers" && <Answers id={id} />}
            {tab === "stats" && <Stats id={id} />}
          </div>
        </div>
        <aside aria-label="Preview" style={{ width: 392, flex: "none", borderLeft: "0.5px solid var(--sep)", background: "var(--fill)", display: "flex", flexDirection: "column", alignItems: "center", gap: 10, padding: 24, overflow: "auto" }}>
          <LinkPreview page={page} blocks={blocks} />
          <span className="hint">Fonts and social icons are stand-ins here.</span>
        </aside>
      </div>
    </>
  );
}

function Questions({ fields, set }: { fields: Row[]; set: (f: Row[]) => void }) {
  const change = (i: number, patch: Row) => set(fields.map((f, j) => (j === i ? { ...f, ...patch } : f)));
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <h3>Questions</h3>
      {fields.map((f, i) => (
        <div key={f.id} style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <input className="input" aria-label={`Question ${i + 1}`} value={f.label} onChange={(e) => change(i, { label: e.target.value })} />
          <select className="input" style={{ width: 130, flex: "none" }} aria-label="Kind of answer" value={f.kind} onChange={(e) => change(i, { kind: e.target.value })}>{QUESTIONS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select>
          <span title="Must be answered"><Switch on={f.required} label={`${f.label} must be answered`} onChange={(required) => change(i, { required })} /></span>
          <button className="ib sm" aria-label={`Remove ${f.label}`} disabled={fields.length === 1} onClick={() => set(fields.filter((_, j) => j !== i))}><Icon name="x" size={13} /></button>
        </div>
      ))}
      {fields.length < 10 && <div><button className="btn" onClick={() => set([...fields, newQuestion("text", "", false)])}><Icon name="plus" size={14} /> Add a question</button></div>}
    </div>
  );
}

function Answers({ id }: { id: string }) {
  const q = useSite<{ submissions: Row[] }>(`links/${id}/submissions`);
  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorNote error={q.error} />;
  const rows = q.data?.submissions ?? [];
  if (!rows.length) return <Empty title="No answers yet" sub="When someone fills in a form on this page, it shows up here." />;
  const pairs = (data: unknown): [string, string][] =>
    (Array.isArray(data) ? data.map((x: Row) => [x.label ?? x.id, x.value]) : Object.entries((data ?? {}) as Row).map(([k, v]) => (v && typeof v === "object" ? [v.label ?? k, v.value] : [k, v]))).map(([k, v]) => [String(k), v === true ? "Yes" : v === false ? "No" : String(v ?? "")]);
  return (
    <>
      {rows.map((r) => (
        <div key={r.id} className="card" style={{ padding: 14, display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <strong style={{ flex: 1 }}>{r.block_label || "Form"}</strong><span className="subtle" style={{ fontSize: 12 }}>{whenTime(r.created_at)}</span>
            <Ask label="Delete" className="btn sm danger-text" title="Delete this answer?" text="It goes for good." run={() => send("DELETE", `links/${id}/submissions?submission=${r.id}`, undefined, ["removing", "delete an answer"])} />
          </div>
          <dl className="kv">{pairs(r.data).map(([k, v]) => [<dt key={`${k}k`}>{k}</dt>, <dd key={k}>{v}</dd>])}</dl>
        </div>
      ))}
    </>
  );
}

function Stats({ id }: { id: string }) {
  const [range, setRange] = useState("month");
  const q = useSite<Row>(`links/${id}/analytics?range=${range}`);
  const s = q.data;
  return (
    <>
      <div><Seg label="When" value={range} options={[["week", "7 days"], ["month", "30 days"], ["quarter", "90 days"], ["all", "Always"]] as [string, string][]} onChange={(r) => guard(() => setRange(r))} /></div>
      {q.isLoading && <Loading />}
      <ErrorNote error={q.error} />
      {s && (
        <>
          <Figures items={[["Views", s.totals.views], ["People", s.totals.visitors], ["Clicks", s.totals.clicks], ["Clicks for each view", s.totals.ctr === null ? "None yet" : `${Math.round(s.totals.ctr * 100)}%`]]} />
          <Bars title="What gets clicked" rows={[...(s.blocks as Row[])].filter((b) => b.type === "link" || b.clicks > 0).sort((a, b) => b.clicks - a.clicks).map((b) => [b.label, b.clicks])} />
          <Bars title="Where people come from" rows={(s.referrers as Row[]).map((r) => [r.key, r.count])} />
          {s.capped && <span className="hint">Only the latest {plural(20000, "visit")} are counted.</span>}
        </>
      )}
    </>
  );
}
