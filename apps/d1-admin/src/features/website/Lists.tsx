// Website sections that are a list and a form: the NFC page, redirects,
// refreshing content, song requests and the talent show.

import { useState } from "react";
import { QrSheet } from "@/components/QrCode";
import { Symbol } from "@/components/Symbol";
import { Form, type Field } from "@/components/form";
import { Icon } from "@/components/Icon";
import { Ask, Detail, Do, Pill, Resource, Table } from "@/components/kit";
import { Empty, ErrorNote, Loading, PageHeader } from "@/components/ui";
import { openOnWeb } from "@/lib/areas";
import { config } from "@/lib/config";
import { plural, whenTime } from "@/lib/format";
import { guard } from "@/lib/nav";
import { send, useSite, type Row } from "@/lib/site";
import { useChurchEvents } from "@/features/website/events";

const shown = (on: boolean) => <Pill tone={on ? "ok" : "done"}>{on ? "Showing" : "Hidden"}</Pill>;

/* ── The page phones open from an NFC tag ── */

const MODE: Record<string, string> = { embed: "Opens a form or page", info: "Shows some information", event: "An event's sign-up" };

export function Nfc({ id }: { id?: string }) {
  const events = useChurchEvents(true);
  const tiles = [...(useSite<Row[]>("nfc").data ?? [])].sort((a, b) => a.sort_order - b.sort_order);
  const FIELDS: Field[] = [
    { key: "title", label: "Title", required: true, max: 60 },
    { key: "subtitle", label: "Line under it" },
    { key: "mode", label: "When it's tapped", type: "select", required: true, options: Object.entries(MODE) },
    { key: "embed_url", label: "Address of the form or page", required: true, placeholder: "https://…", when: (v) => v.mode === "embed" },
    { key: "embed_size", label: "Window size", type: "select", required: true, options: [["md", "Normal"], ["lg", "Large"]], when: (v) => v.mode === "embed" },
    { key: "event_identifier", label: "Event", type: "select", required: true, options: events.options, hint: "Only events with a sign-up can be used.", when: (v) => v.mode === "event" },
    { key: "body", label: "What it says", type: "area", rows: 5, when: (v) => v.mode === "info" },
    { key: "image_url", pathKey: "image_path", label: "Picture", type: "image", to: "popup/upload", extra: { prefix: "nfc" }, when: (v) => v.mode === "info" },
    { key: "cta_text", label: "Button", half: true, when: (v) => v.mode === "info" },
    { key: "cta_link", label: "Goes to", half: true, when: (v) => v.mode === "info" },
    { key: "icon", label: "Icon", hint: "A Material Symbols name, such as favorite or event." },
    { key: "active", label: "Showing", type: "switch" },
  ];
  const body = (v: Row) => ({ ...v, event_sequence: v.mode === "event" ? events.find(v.event_identifier)?.sequence ?? v.event_sequence ?? null : null });
  const move = (t: Row, by: 1 | -1) => async () => {
    const i = tiles.findIndex((x) => x.id === t.id);
    const order = [...tiles];
    order.splice(i + by, 0, ...order.splice(i, 1));
    for (const [n, x] of order.entries()) if (x.sort_order !== n) await send("PUT", "nfc", { ...x, sort_order: n });
  };
  return (
    <Resource
      title="NFC page"
      sub={(rows) => `${plural(rows.filter((t) => t.active).length, "tile")} showing`}
      path="nfc"
      rows={() => tiles}
      open={id}
      name={(t) => t.title}
      pill={(t) => shown(t.active)}
      search={(t) => `${t.title} ${t.subtitle ?? ""}`}
      header={<button className="btn" onClick={() => openOnWeb("/nfc")}>See the page</button>}
      columns={[
        { label: "Tile", cell: (t) => <span style={{ display: "flex", alignItems: "center", gap: 12 }}><span className="thumb"><Symbol name={t.icon || "link"} size={20} /></span>{t.title}</span> },
        { label: "When it's tapped", width: "34%", cell: (t) => (t.mode === "event" ? t.event_name : MODE[t.mode]) },
        { label: "Status", width: "16%", cell: (t) => shown(t.active) },
      ]}
      top={(t) => <div style={{ display: "flex", gap: 8 }}><Do label="Move up" disabled={tiles[0]?.id === t.id} run={move(t, -1)} /><Do label="Move down" disabled={tiles.at(-1)?.id === t.id} run={move(t, 1)} /></div>}
      fields={FIELDS}
      save={(t, v) => send("PUT", "nfc", { ...t, ...body(v), id: t.id })}
      create={{ label: "New tile", title: "New tile", fields: FIELDS, initial: { mode: "info", embed_size: "md", icon: "link", active: true }, send: (v) => send("POST", "nfc", { ...body(v), sort_order: tiles.length }) }}
      remove={{ title: (t) => `Delete ${t.title}?`, text: "It comes off the page for good. To hide it for now, switch off Showing.", send: (t) => send("DELETE", `nfc?id=${encodeURIComponent(t.id)}`, undefined, ["removing", "delete a tile"]) }}
      empty="No tiles yet"
    />
  );
}

/* ── Redirects ── */

const webAddress = (path: string) => new URL(path, config.apiBaseUrl).toString();
const REDIRECT: Field[] = [
  { key: "slug", label: "Short address", required: true, hint: "What comes after the website's address, such as carols.", placeholder: "carols" },
  { key: "target_url", label: "Goes to", required: true, placeholder: "https://… or /whats-on" },
  { key: "label", label: "What it's for", hint: "Only admins see this." },
];

export function Redirects({ id }: { id?: string }) {
  const [qr, setQr] = useState<Row | null>(null);
  const on = (r: Row) => <Pill tone={r.active ? "ok" : "done"}>{r.active ? "On" : "Off"}</Pill>;
  return (
    <>
      <Resource
        title="Redirects"
        sub={(rows) => plural(rows.length, "short link")}
        path="redirects"
        open={id}
        name={(r) => `/${r.slug}`}
        detailSub={(r) => r.label}
        pill={on}
        search={(r) => `${r.slug} ${r.target_url} ${r.label ?? ""}`}
        columns={[
          { label: "Short address", width: "26%", cell: (r) => `/${r.slug}` },
          { label: "Goes to", cell: (r) => r.target_url },
          { label: "What it's for", width: "22%", cell: (r) => r.label },
          { label: "Status", width: "12%", cell: on },
        ]}
        top={(r) => (
          <div style={{ display: "flex", gap: 8 }}>
            <button className="btn" onClick={() => void navigator.clipboard.writeText(webAddress(`/${r.slug}`))}><Icon name="copy" size={14} /> Copy link</button>
            <button className="btn" onClick={() => setQr(r)}>QR code</button>
          </div>
        )}
        fields={[...REDIRECT, { key: "active", label: "On", type: "switch", hint: "Off, and the address stops working." }]}
        save={(r, v) => send("PATCH", `redirects/${r.id}`, v)}
        create={{ label: "New redirect", title: "New redirect", fields: REDIRECT, initial: {}, send: (v) => send("POST", "redirects", v) }}
        remove={{ title: (r) => `Delete /${r.slug}?`, text: "Anyone with the link or its QR code will reach a page that isn't there.", send: (r) => send("DELETE", `redirects/${r.id}`, undefined, ["removing", "delete a redirect"]) }}
        empty="No redirects yet"
      />
      {qr && <QrSheet url={webAddress(`/${qr.slug}`)} name={qr.label || `/${qr.slug}`} onClose={() => setQr(null)} />}
    </>
  );
}

/* ── Refresh content ── */

export function Refresh() {
  const [done, setDone] = useState(false);
  return (
    <>
      <PageHeader title="Refresh content" sub="When the website is showing something old" />
      <div className="scroll" style={{ flex: 1, minHeight: 0 }}>
        <div className="page-body" style={{ maxWidth: 560 }}>
          <div className="card" style={{ padding: 20, display: "flex", flexDirection: "column", gap: 12, alignItems: "flex-start" }}>
            <h2 style={{ fontSize: 16, fontWeight: 700 }}>Fetch everything again</h2>
            <p className="muted" style={{ lineHeight: "19px" }}>The homepage, What's on, Sermons and New here keep a copy of events and videos for a while so they load quickly. This throws those copies away. Nothing is deleted.</p>
            <Do label="Refresh the website" className="btn primary" run={async () => { setDone(false); await send("POST", "revalidate"); setDone(true); }} />
            {done && <span className="done" role="status">Done. The next visit to each page loads it fresh.</span>}
          </div>
        </div>
      </div>
    </>
  );
}

/* ── Song requests ── */

const SONG: Record<string, string> = { queued: "In the queue", played: "Played", removed: "Removed" };

export function SongRequests() {
  const q = useSite<Row>("song-requests", 15_000);
  const d = q.data;
  return (
    <>
      <PageHeader title="Song requests" sub={d ? (d.settings.open ? `Open${d.settings.event_name ? ` for ${d.settings.event_name}` : ""}` : "Closed") : undefined}>
        {d && <Do label={d.settings.open ? "Close requests" : "Open requests"} className={`btn${d.settings.open ? "" : " primary"}`} run={() => send("PUT", "song-requests", { open: !d.settings.open })} />}
      </PageHeader>
      {q.isLoading && <Loading />}
      {q.error && <div style={{ padding: 24 }}><ErrorNote error={q.error} /></div>}
      {d && (
        <div className="split">
          <div className="scroll">
            {d.requests.length > 0 ? (
              <Table rows={d.requests} id={(r) => String(r.id)} columns={[
                { label: "Song", cell: (r) => r.title },
                { label: "Artist", width: "28%", cell: (r) => r.artist },
                { label: "Asked", width: "17%", cell: (r) => r.createdAt && whenTime(r.createdAt) },
                { label: "Status", width: "15%", cell: (r) => <Pill>{SONG[r.status] ?? r.status}</Pill> },
                { label: "", width: "12%", right: true, cell: (r) => <Ask label="Remove" className="btn sm danger-text" title={`Remove ${r.title}?`} text="It comes off this list. If it has already gone to Spotify, skip it there too." run={() => send("DELETE", `song-requests/${r.id}`)} /> },
              ]} />
            ) : <Empty title="No requests yet" sub={d.settings.open ? "They show up here as people ask." : "Open requests when you're ready."} />}
          </div>
          <aside className="detail" aria-label="Settings">
            <section style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <h3>Spotify</h3>
              <span className="muted">{!d.configured ? "Spotify isn't set up on the website." : d.connection ? `Connected${d.connection.accountName ? ` as ${d.connection.accountName}` : ""}.${d.device ? ` Playing on ${d.device.name ?? "a device"}.` : " Nothing is playing yet: start a song in Spotify first."}` : "Not connected."}</span>
              {d.configured && <div><button className="btn" onClick={() => openOnWeb("/admin/song-requests")}>{d.connection ? "Change the account" : "Connect Spotify"}</button></div>}
              <span className="hint">Spotify only lets an account be connected in the browser, so that one step opens there.</span>
            </section>
            <Form key={JSON.stringify(d.settings)} action="Save settings" initial={{ eventName: d.settings.event_name, maxQueue: d.settings.max_queue, perDeviceLimit: d.settings.per_device_limit }} fields={[
              { key: "eventName", label: "Event name" },
              { key: "maxQueue", label: "Songs in the queue at once", type: "number", required: true, half: true },
              { key: "perDeviceLimit", label: "Songs for each person", type: "number", required: true, half: true },
            ]} onSave={(v) => send("PUT", "song-requests", v)} />
          </aside>
        </div>
      )}
    </>
  );
}

/* ── Talent show ── */

const ACT: Field[] = [
  { key: "name", label: "Act", required: true },
  { key: "performers", label: "Who's in it" },
  { key: "description", label: "What they're doing", type: "area", rows: 3 },
];

export function TalentShow() {
  const q = useSite<Row>("talent-show", 10_000);
  const [chosen, setChosen] = useState<string | null>(null);
  const d = q.data;
  const acts = (d?.acts ?? []) as Row[];
  const act = acts.find((a) => a.id === chosen);
  const move = (by: 1 | -1) => () => {
    const ids = acts.map((a) => a.id);
    const i = ids.indexOf(chosen);
    ids.splice(i + by, 0, ...ids.splice(i, 1));
    return send("POST", "talent-show/reorder", { ids });
  };
  return (
    <>
      <PageHeader title="Talent show" sub={d ? `${d.settings.show_name}. ${plural(d.total, "vote")} so far` : undefined}>
        {d && (
          <>
            <Do label={d.settings.voting_open ? "Close voting" : "Open voting"} className={`btn${d.settings.voting_open ? "" : " primary"}`} run={() => send("PUT", "talent-show", { votingOpen: !d.settings.voting_open })} />
            {d.settings.results_revealed ? <Do label="Hide the results" run={() => send("PUT", "talent-show", { resultsRevealed: false })} /> : <Ask label="Reveal the results" className="btn" title="Show the results?" text="Everyone on the voting page and the big screen sees them straight away." run={() => send("PUT", "talent-show", { resultsRevealed: true })} />}
            <button className="btn" onClick={() => guard(() => setChosen("new"))}>Add an act</button>
          </>
        )}
      </PageHeader>
      {q.isLoading && <Loading />}
      {q.error && <div style={{ padding: 24 }}><ErrorNote error={q.error} /></div>}
      {d && (
        <div className="split">
          <div className="scroll">
            {acts.length ? <Table rows={acts} id={(a) => a.id} selected={chosen} onPick={(x) => guard(() => setChosen(x))} columns={[
              { label: "Act", cell: (a) => a.name },
              { label: "Who", width: "26%", cell: (a) => a.performers },
              { label: "Judges' Xs", width: "14%", right: true, cell: (a) => a.judge_xs || "" },
              { label: "Votes", width: "11%", right: true, cell: (a) => a.votes },
              { label: "Status", width: "14%", cell: (a) => shown(!a.hidden) },
            ]} /> : <Empty title="No acts yet" />}
          </div>
          {chosen === "new" && <Detail title="Add an act" onClose={() => setChosen(null)}><Form fields={ACT} initial={{}} action="Add act" onCancel={() => setChosen(null)} onSave={async (v) => { await send("POST", "talent-show/acts", v); setChosen(null); }} /></Detail>}
          {act && (
            <Detail key={act.id} title={act.name} pill={shown(!act.hidden)} sub={plural(act.votes, "vote")} onClose={() => setChosen(null)}>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <h3>Judges' Xs</h3>
                <div className="seg" role="group" aria-label="Judges' Xs">{[0, 1, 2, 3, 4].map((n) => <Do key={n} label={n} className="" run={() => send("PATCH", `talent-show/acts/${act.id}`, { judgeXs: n })} style={n === act.judge_xs ? { background: "var(--card)", fontWeight: 700 } : undefined} />)}</div>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <Do label="Earlier" disabled={acts[0].id === act.id} run={move(-1)} />
                <Do label="Later" disabled={acts.at(-1)!.id === act.id} run={move(1)} />
              </div>
              <Form fields={[...ACT, { key: "hidden", label: "Hide from voting", type: "switch" }]} initial={{ name: act.name, performers: act.performers, description: act.description, hidden: act.hidden }} action="Save changes" onSave={(v) => send("PATCH", `talent-show/acts/${act.id}`, v)} />
              <div><Ask label="Delete act" title={`Delete ${act.name}?`} text="Its votes go too." run={async () => { await send("DELETE", `talent-show/acts/${act.id}`, undefined, ["removing", "delete an act"]); setChosen(null); }} /></div>
            </Detail>
          )}
          {!chosen && (
            <aside className="detail" aria-label="The show">
              <Form fields={[{ key: "showName", label: "Name of the show", required: true }]} initial={{ showName: d.settings.show_name }} action="Save name" onSave={(v) => send("PUT", "talent-show", v)} />
              <div style={{ display: "flex", flexDirection: "column", gap: 8, alignItems: "flex-start" }}>
                <h3>On the night</h3>
                <button className="btn" onClick={() => openOnWeb("/talent-show")}>Open the voting page</button>
                <button className="btn" onClick={() => openOnWeb("/talent-show/screen")}>Open the big screen</button>
              </div>
              <div><Ask label="Start a new round" title="Start a new round?" text="Every vote is cleared, for good, and everyone can vote again." run={() => send("POST", "talent-show/new-round", undefined, ["removing", "clear every vote"])} /></div>
            </aside>
          )}
        </div>
      )}
    </>
  );
}
