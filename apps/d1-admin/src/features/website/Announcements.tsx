// What's out front on the website: the banner, the popup, the featured event
// and its popup. One form each, with the page beside it as people will see it.

import { useState, type ReactNode } from "react";
import { Fields, missing, useDraft, type Field } from "@/components/form";
import { Ask, Pill } from "@/components/kit";
import { ErrorNote, Loading, PageHeader, Seg } from "@/components/ui";
import { can } from "@/lib/areas";
import { dateAndTime } from "@/lib/format";
import { guard, nav } from "@/lib/nav";
import { useReady } from "@/lib/session";
import { send, useSiteFresh, type Row } from "@/lib/site";
import { useChurchEvents } from "@/features/website/events";

type Kind = "banner" | "popup" | "featured" | "event-popup";
const KINDS: [Kind, string][] = [["banner", "Banner"], ["popup", "Popup"], ["featured", "Featured event"], ["event-popup", "Event popup"]];

interface Part {
  title: string;
  about: string;
  path: string;
  live: string;
  from?: string;
  to?: string;
  fields: Field[];
}

const PICTURE = (key: string, pathKey: string, prefix?: string): Field => ({ key, pathKey, label: "Picture", type: "image", to: "popup/upload", extra: prefix ? { prefix } : undefined });

function parts(events: ReturnType<typeof useChurchEvents>): Record<Kind, Part> {
  return {
    banner: {
      title: "Banner", about: "The thin bar across the top of every page.", path: "banner", live: "active", from: "starts_at", to: "ends_at",
      fields: [
        { key: "message", label: "Message", type: "area", rows: 2, required: true, max: 200 },
        { key: "link_text", label: "Link text", half: true, placeholder: "Find out more" },
        { key: "link", label: "Goes to", half: true, placeholder: "/whats-on" },
        { key: "starts_at", label: "Show from", type: "moment", hint: "Blank shows it straight away." },
        { key: "ends_at", label: "Hide after", type: "moment", hint: "Blank keeps it up until it's taken down." },
      ],
    },
    popup: {
      title: "Popup", about: "Opens over the page when someone visits.", path: "popup", live: "active", from: "starts_at", to: "ends_at",
      fields: [
        PICTURE("image_url", "image_path"),
        { key: "title", label: "Title" },
        { key: "body", label: "Message", type: "area", rows: 4 },
        { key: "cta_text", label: "Button", half: true },
        { key: "cta_link", label: "Goes to", half: true },
        { key: "show_once", label: "Only once for each person", type: "switch", hint: "Off shows it on every visit." },
        { key: "starts_at", label: "Show from", type: "moment" },
        { key: "ends_at", label: "Hide after", type: "moment" },
      ],
    },
    featured: {
      title: "Featured event", about: "The big one at the top of What's on and the homepage.", path: "featured-event", live: "active", from: "promote_from", to: "promote_until",
      fields: [
        { key: "event_identifier", label: "Event", type: "select", required: true, options: events.options },
        PICTURE("image_url", "image_path", "featured-event"),
        { key: "headline", label: "Headline", hint: "Blank uses the event's own name." },
        { key: "blurb", label: "A line or two about it", type: "area", rows: 3 },
        { key: "cta_text", label: "Button", half: true, placeholder: "Find out more" },
        { key: "cta_link", label: "Goes to", half: true, placeholder: "Its own page" },
        { key: "promote_from", label: "Show from", type: "moment" },
        { key: "promote_until", label: "Hide after", type: "moment", hint: "It also comes down by itself when the event is over." },
      ],
    },
    "event-popup": {
      title: "Event popup", about: "A popup for whichever event is featured.", path: "featured-event", live: "popup_active",
      fields: [
        PICTURE("popup_image_url", "popup_image_path", "event-popup"),
        { key: "popup_title", label: "Title" },
        { key: "popup_body", label: "Message", type: "area", rows: 4 },
        { key: "popup_cta_text", label: "Button", half: true },
        { key: "popup_cta_link", label: "Goes to", half: true },
      ],
    },
  };
}

/** What the switch and the dates add up to right now. */
function state(v: Row, p: Part): { text: string; tone: "ok" | "open" | "done" } {
  if (!v[p.live]) return { text: "Not showing", tone: "done" };
  const now = Date.now();
  const from = p.from && v[p.from];
  const to = p.to && v[p.to];
  if (to && Date.parse(to) < now) return { text: "Finished", tone: "done" };
  if (from && Date.parse(from) > now) return { text: `From ${dateAndTime(from)}`, tone: "open" };
  return { text: "Live", tone: "ok" };
}

function Preview({ kind, v, small }: { kind: Kind; v: Row; small: boolean }) {
  const p = kind === "event-popup" ? "popup_" : "";
  const button = (text: string) => <span style={{ alignSelf: "flex-start", background: "#f58021", color: "#fff", fontWeight: 700, borderRadius: 999, padding: "9px 18px", fontSize: 13 }}>{text}</span>;
  let over: ReactNode = null;
  if (kind === "popup" || kind === "event-popup")
    over = (
      <div style={{ position: "absolute", inset: "34px 0 0", background: "rgba(0,0,0,0.55)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
        <div style={{ width: "100%", maxWidth: 340, background: "#fff", borderRadius: 18, overflow: "hidden", boxShadow: "0 20px 50px rgba(0,0,0,.3)" }}>
          {v[`${p}image_url`] && <img src={v[`${p}image_url`]} alt="" style={{ width: "100%", maxHeight: 190, objectFit: "cover", display: "block" }} />}
          <div style={{ padding: 20, display: "flex", flexDirection: "column", gap: 10 }}>
            <strong style={{ fontSize: 20, lineHeight: "25px" }}>{v[`${p}title`] || (kind === "event-popup" ? v.event_name : "") || "Your title"}</strong>
            {v[`${p}body`] && <span style={{ fontSize: 14, lineHeight: "20px", whiteSpace: "pre-wrap" }}>{v[`${p}body`]}</span>}
            {v[`${p}cta_text`] && button(v[`${p}cta_text`])}
          </div>
        </div>
      </div>
    );
  return (
    <div className="mock" style={{ maxWidth: small ? 360 : 860, minHeight: small ? 600 : 470 }}>
      <div className="mock-bar">{!small && <><i /><i /><i /></>}<span style={small ? { margin: 0 } : undefined}>destinytees.uk</span></div>
      {kind === "banner" && (
        <div style={{ background: "#f58021", color: "#fff", padding: "10px 16px", textAlign: "center", fontSize: 14, fontWeight: 600, overflowWrap: "anywhere" }}>
          {v.message || "Your message"} {v.link_text && <span style={{ textDecoration: "underline", marginLeft: 8 }}>{v.link_text}</span>}
        </div>
      )}
      <div style={{ height: 54, display: "flex", alignItems: "center", padding: "0 22px", gap: 20, fontSize: 13, fontWeight: 600 }}>
        <span style={{ flex: 1, fontSize: 15, fontWeight: 800 }}>Destiny Church</span>
        {!small && ["New here", "What's on", "Sermons", "Give"].map((t) => <span key={t}>{t}</span>)}
      </div>
      {kind === "featured" ? (
        <div style={{ background: "#0e1013", color: "#fff", display: "grid", gridTemplateColumns: small ? "1fr" : "1fr 1fr", minHeight: 300 }}>
          <div style={{ padding: 28, display: "flex", flexDirection: "column", justifyContent: "center", gap: 12, order: small ? 2 : 0 }}>
            <strong style={{ fontSize: 28, lineHeight: "34px" }}>{v.headline || v.event_name || "Choose an event"}</strong>
            {v.blurb && <span style={{ fontSize: 14, lineHeight: "21px", opacity: 0.85, whiteSpace: "pre-wrap" }}>{v.blurb}</span>}
            {button(v.cta_text || "Find out more")}
          </div>
          {v.image_url ? <img src={v.image_url} alt="" style={{ width: "100%", height: "100%", minHeight: 180, maxHeight: 380, objectFit: "cover" }} /> : <div style={{ background: "#23282e", minHeight: 180 }} />}
        </div>
      ) : (
        <div style={{ background: "#0e1013", color: "#fff", padding: "64px 30px 80px" }}>
          <strong style={{ fontSize: small ? 34 : 46, lineHeight: 1.1, letterSpacing: -1 }}>You belong here.</strong>
          <p style={{ marginTop: 12, fontSize: 15, opacity: 0.8 }}>Sundays at Destiny Church Tees Valley.</p>
        </div>
      )}
      {over}
    </div>
  );
}

function Editor({ kind, part, saved, events, tabs }: { kind: Kind; part: Part; saved: Row; events: ReturnType<typeof useChurchEvents>; tabs: ReactNode }) {
  const [small, setSmall] = useState(false);
  const d = useDraft(saved, async (v) => {
    if (kind === "event-popup") return send("PUT", "featured-event/popup", v);
    if (kind !== "featured") return send("PUT", part.path, v);
    const e = events.find(v.event_identifier);
    return send("PUT", part.path, e ? { ...v, event_sequence: e.sequence, event_id: e.id, event_name: e.name, event_slug: e.slug, event_ends_at: e.endsAt } : v);
  });
  const on = Boolean(d.values[part.live]);
  const now = state(d.values, part);
  const need = missing(part.fields, d.values) ?? (kind === "popup" && !d.values.title && !d.values.body && !d.values.image_url ? "Add a title, a message or a picture" : null);
  const scheduled = part.from && d.values[part.from] && Date.parse(d.values[part.from]) > Date.now();
  const shown = kind === "featured" ? { ...d.values, event_name: events.find(d.values.event_identifier)?.name ?? d.values.event_name } : d.values;

  return (
    <>
      <PageHeader title="Announcements" sub={part.about}>
        {tabs}
        {on && <Ask label="Take down" className="btn" title={`Take the ${part.title.toLowerCase()} down?`} text="It stops showing straight away. What you wrote is kept." run={async () => { if (!(await d.save({ [part.live]: false }))) throw new Error("It couldn't be taken down. The reason is under the form."); }} />}
        <button className="btn primary" disabled={d.busy || Boolean(need) || (on && !d.dirty)} onClick={() => void d.save({ [part.live]: true })}>{d.busy ? "Saving…" : on ? "Save changes" : scheduled ? "Schedule it" : "Publish"}</button>
      </PageHeader>
      <div className="split">
        <div className="scroll" style={{ flex: "0 0 360px", borderRight: "0.5px solid var(--sep)", padding: "22px 22px 32px", display: "flex", flexDirection: "column", gap: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}><h2 style={{ flex: 1, fontSize: 20, fontWeight: 700 }}>{part.title}</h2><Pill tone={now.tone}>{now.text}</Pill></div>
          {kind === "event-popup" && !saved.active && <p className="note">This needs a featured event first. Put one up, then come back.</p>}
          <div className="form"><Fields fields={part.fields} values={d.values} set={d.set} /></div>
          <ErrorNote error={d.error ?? (kind === "featured" ? events.error : null)} />
          {need && d.dirty && <span className="hint">{need}</span>}
          {d.done && <span className="done" role="status">Saved</span>}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {!on && d.dirty && <button className="btn" disabled={d.busy} onClick={() => void d.save()}>Save without showing it</button>}
            {part.from && <button className="btn" onClick={() => nav.openToday("schedule")}>See it on the schedule</button>}
          </div>
        </div>
        <div className="stage" style={{ padding: 24 }}>
          <div style={{ display: "flex", justifyContent: "center", marginBottom: 18 }}><Seg label="Preview on" value={small ? "phone" : "computer"} options={[["computer", "Computer"], ["phone", "Phone"]] as const} onChange={(v) => setSmall(v === "phone")} /></div>
          <Preview kind={kind} v={shown} small={small} />
        </div>
      </div>
    </>
  );
}

export function Announcements({ id }: { id?: string }) {
  const { roles } = useReady();
  const kinds = KINDS.filter(([k]) => k !== "banner" || can(roles, "super_admin"));
  const wanted = (id as Kind | undefined) ?? "popup";
  const [kind, setKind] = useState<Kind>(kinds.some(([k]) => k === wanted) ? wanted : kinds[0][0]);
  const events = useChurchEvents();
  const part = parts(events)[kind];
  const data = useSiteFresh<Row>(part.path);
  const tabs = <Seg label="What to show" value={kind} options={kinds} onChange={(k) => guard(() => setKind(k))} />;
  if (data.data && data.isFetchedAfterMount) return <Editor key={kind} kind={kind} part={part} saved={data.data} events={events} tabs={tabs} />;
  return (
    <>
      <PageHeader title="Announcements" sub={part.about}>{tabs}</PageHeader>
      {data.error ? <div style={{ padding: 24 }}><ErrorNote error={data.error} /></div> : <Loading />}
    </>
  );
}
