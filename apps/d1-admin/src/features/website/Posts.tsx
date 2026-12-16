// Posts: the website's own pages, written here. A page that's live keeps
// showing as it was until changes are published, as on the website.

import { useRef, useState } from "react";
import { Fields, useDraft, type Field } from "@/components/form";
import { Icon } from "@/components/Icon";
import { Ask, Do, Pill, SearchBox, Table, useAct } from "@/components/kit";
import { Prose } from "@/components/Prose";
import { Empty, ErrorNote, Loading, PageHeader, Seg } from "@/components/ui";
import { openOnWeb } from "@/lib/areas";
import { plural, whenTime } from "@/lib/format";
import { nav, saved } from "@/lib/nav";
import { send, site, useSite, useSiteFresh, type Row } from "@/lib/site";

const open = (id?: string) => nav.openSite("website", "/admin/posts", id);

function state(p: Row) {
  if (p.deleted_at) return <Pill>In the bin</Pill>;
  if (!p.is_published) return <Pill>{p.review_requested_at ? "To check" : "Draft"}</Pill>;
  if (p.publish_from && Date.parse(p.publish_from) > Date.now()) return <Pill tone="open">Scheduled</Pill>;
  if (p.publish_until && Date.parse(p.publish_until) < Date.now()) return <Pill>Finished</Pill>;
  return <Pill tone={p.draft ? "open" : "ok"}>{p.draft ? "Changes waiting" : "Live"}</Pill>;
}

export function Posts({ id }: { id?: string }) {
  if (id === "new") return <Edit post={null} />;
  return id && /^[0-9a-f-]{36}$/i.test(id) ? <One id={id} /> : <List search={id} />;
}

type TabKey = "all" | "live" | "draft" | "bin";
function List({ search = "" }: { search?: string }) {
  const q = useSite<Row[]>("posts");
  const [tab, setTab] = useState<TabKey>("all");
  const [query, setQuery] = useState(search);
  const all = q.data ?? [];
  const words = query.trim().toLowerCase();
  const rows = all.filter((p) => (tab === "bin" ? p.deleted_at : !p.deleted_at && (tab === "all" || (tab === "live") === p.is_published)) && (!words || `${p.title} ${p.slug}`.toLowerCase().includes(words)));
  return (
    <>
      <PageHeader title="Posts" sub={q.data ? `${plural(all.filter((p) => p.is_published && !p.deleted_at).length, "page")} live` : undefined}>
        <Seg label="Show" value={tab} options={[["all", "All"], ["live", "Live"], ["draft", "Drafts"], ["bin", "Bin"]] as const} onChange={setTab} />
        <SearchBox label="Search posts" value={query} onChange={setQuery} />
        <button className="btn primary" onClick={() => open("new")}>New post</button>
      </PageHeader>
      <div className="scroll" style={{ flex: 1, minHeight: 0 }}>
        {q.isLoading && <Loading />}
        {q.error && <div style={{ padding: 24 }}><ErrorNote error={q.error} /></div>}
        {rows.length > 0 && <Table rows={rows} id={(p) => p.id} onPick={open} columns={[
          { label: "Page", cell: (p) => <>{p.title}<div className="subtle" style={{ fontSize: 12, fontWeight: 400 }}>/{p.slug}</div></> },
          { label: "Last changed", width: "22%", cell: (p) => <>{whenTime(p.updated_at ?? p.created_at)}<div className="subtle" style={{ fontSize: 12 }}>{p.updated_by}</div></> },
          { label: "Views, 30 days", width: "14%", right: true, cell: (p) => p.views_30d },
          { label: "Status", width: "17%", cell: state },
        ]} />}
        {q.data && rows.length === 0 && <Empty title={words ? "Nothing matches" : tab === "bin" ? "The bin is empty" : "No posts here"} />}
      </div>
    </>
  );
}

function One({ id }: { id: string }) {
  const q = useSiteFresh<Row>(`posts/${id}`);
  if (q.data && q.isFetchedAfterMount) return <Edit post={q.data} />;
  return <><PageHeader title="Post"><button className="btn" onClick={() => open()}>All posts</button></PageHeader>{q.error ? <div style={{ padding: 24 }}><ErrorNote error={q.error} /></div> : <Loading />}</>;
}

const LOOK: Field[] = [
  { key: "slug", label: "Address", required: true, hint: "What comes after the website's address." },
  { key: "subtitle", label: "Line under the title" },
  { key: "hero_style", label: "Top of the page", type: "select", required: true, options: [["plain", "Just the title"], ["image", "A picture"], ["banner", "A wide banner"]] },
  { key: "hero_image_url", label: "Top picture", type: "image", to: "posts/upload", when: (v) => v.hero_style !== "plain" },
];
const SHARE: Field[] = [
  { key: "description", label: "Description", type: "area", rows: 3, hint: "Shown in search results and when it's shared." },
  { key: "og_image_url", label: "Picture when it's shared", type: "image", to: "posts/upload" },
  { key: "tags", label: "Tags", type: "tags", hint: "With commas between them." },
  { key: "hide_from_search", label: "Keep out of search results", type: "switch" },
  { key: "show_rails", label: "Show the side panels", type: "switch" },
  { key: "publish_from", label: "Show from", type: "moment", hint: "Blank shows it once it's published." },
  { key: "publish_until", label: "Hide after", type: "moment" },
];
const KEYS = ["title", "body", ...[...LOOK, ...SHARE].map((f) => f.key)];
const toSlug = (title: string) => title.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);

function Edit({ post }: { post: Row | null }) {
  const [live, setLive] = useState(post);
  // What's waiting to be published is laid over what's live.
  const merged: Row = { hero_style: "plain", show_rails: false, ...post, ...((post?.draft as Row | null) ?? {}) };
  const version = useRef<string | undefined>(post?.updated_at);
  const [written, setWritten] = useState(0);
  const [note, setNote] = useState<string | null>(null);
  const { error, busy, act } = useAct();
  const d = useDraft(Object.fromEntries(KEYS.map((k) => [k, merged[k] ?? (k === "tags" ? [] : k === "title" || k === "body" || k === "slug" ? "" : null)])), async ({ mode, ...v }) => {
    if (!live) {
      const made = await send<Row>("POST", "posts", { ...v, slug: v.slug || toSlug(v.title), is_published: mode === "publish" });
      saved(() => open(made.id));
      return;
    }
    const reply = await send<Row>("PATCH", `posts/${live.id}`, { ...v, mode, expected_updated_at: version.current });
    version.current = reply.updated_at;
    setLive(reply);
    setNote(mode === "publish" ? "Published" : "Saved");
  });
  const v = d.values;
  const published = Boolean(live?.is_published);
  const ready = String(v.title).trim() !== "" && !d.busy;
  const waiting = published && (Boolean(live?.draft) || d.dirty);

  if (live?.deleted_at)
    return (
      <>
        <PageHeader title={live.title} sub="In the bin"><button className="btn" onClick={() => open()}>All posts</button></PageHeader>
        <div className="page-body">
          <p className="note">This page is in the bin, so nobody can see it. It's deleted for good 30 days after it went in.</p>
          <div style={{ display: "flex", gap: 8 }}>
            <Do label="Put it back" className="btn primary" run={async () => { await send("PATCH", `posts/${live.id}`, { restore: true }); open(); }} />
            <Ask label="Delete for good" title={`Delete ${live.title} for good?`} text="This can't be undone." run={async () => { await send("DELETE", `posts/${live.id}?permanent=1`, undefined, ["removing", "delete a page for good"]); saved(() => open()); }} />
          </div>
        </div>
      </>
    );

  // `mode` goes with the save but isn't part of what's typed.
  const save = (mode: "draft" | "publish") => d.save({ mode });
  return (
    <>
      <PageHeader title={v.title || "New post"} sub={live ? `/${live.slug}` : "Not saved yet"}>
        <button className="ib" aria-label="All posts" onClick={() => open()}><Icon name="chevronLeft" /></button>
        {live && !d.dirty && state(live)}
        {d.done && <span className="done" role="status">{note}</span>}
        {live && <button className="btn" disabled={busy || d.dirty} title={d.dirty ? "Save first to see it as it is now" : undefined} onClick={() => void act(async () => openOnWeb((await site<{ url: string }>(`posts/${live.id}/preview`)).url))}>See the page</button>}
        <button className="btn" disabled={!ready || !d.dirty} onClick={() => void save("draft")}>{published ? "Save for later" : "Save draft"}</button>
        <button className="btn primary" disabled={!ready || (published && !waiting)} onClick={() => void save("publish")}>{d.busy ? "Saving…" : published ? "Publish changes" : "Publish"}</button>
      </PageHeader>
      <div className="split">
        <div className="scroll">
          <div style={{ maxWidth: 780, margin: "0 auto", padding: "24px 28px 60px", display: "flex", flexDirection: "column", gap: 14 }}>
            <ErrorNote error={d.error ?? error} />
            <input className="input" aria-label="Title" placeholder="Title" value={v.title} onChange={(e) => { const title = e.target.value; d.set({ title, ...(!live && (!v.slug || v.slug === toSlug(v.title)) ? { slug: toSlug(title) } : {}) }); }} style={{ border: 0, background: "transparent", fontSize: 28, height: 44, fontWeight: 700, letterSpacing: -0.5, padding: 0 }} />
            <Prose key={written} start={v.body ?? ""} onChange={(body) => d.set({ body })} />
            <span className="hint">Website blocks in the page stay as they are and show as boxes here. To add a new one, such as event cards or buttons, use the <button className="btn ghost" style={{ height: "auto", padding: 0, fontSize: 12 }} onClick={() => openOnWeb(live ? `/admin/posts/${live.id}` : "/admin/posts")}>website's editor</button>.</span>
          </div>
        </div>
        <aside className="detail" aria-label="Page settings">
          <div className="form"><Fields fields={LOOK} values={v} set={d.set} /></div>
          <div className="form" style={{ borderTop: "0.5px solid var(--sep)", paddingTop: 18 }}><h3>Finding and sharing it</h3><Fields fields={SHARE} values={v} set={d.set} /></div>
          {live && (
            <div style={{ borderTop: "0.5px solid var(--sep)", paddingTop: 18, display: "flex", flexDirection: "column", gap: 8, alignItems: "flex-start" }}>
              {live.draft && <Ask label="Throw away the waiting changes" className="btn" title="Throw away the waiting changes?" text="The page stays as people see it now." run={async () => { const s = await send<Row>("PATCH", `posts/${live.id}`, { mode: "discard_draft" }); version.current = s.updated_at; setLive(s); d.reset(); setWritten((n) => n + 1); saved(() => open()); }} />}
              {published && <Ask label="Take it off the website" className="btn" title={`Take ${live.title} down?`} text="It goes back to being a draft." run={async () => { const s = await send<Row>("PATCH", `posts/${live.id}`, { is_published: false }); version.current = s.updated_at; setLive(s); }} />}
              <Ask label="Move to the bin" title={`Move ${live.title} to the bin?`} text="It comes off the website. You can put it back for 30 days." run={async () => { await send("DELETE", `posts/${live.id}`, undefined, ["removing", "move a page to the bin"]); d.reset(); saved(() => open()); }} />
            </div>
          )}
        </aside>
      </div>
    </>
  );
}
