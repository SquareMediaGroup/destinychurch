// The church's own things, for everyone who uses the app: sermons to watch or
// listen to, and what's on.

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { day, SearchBox } from "@/components/kit";
import { Empty, ErrorNote, Loading, PageHeader, Seg } from "@/components/ui";
import { openOnWeb } from "@/lib/areas";
import { clockTime, dayText, londonDay, plural } from "@/lib/format";
import { openExternal } from "@/lib/native";
import { usePublic, type Row } from "@/lib/site";

const minutes = (s: number | null | undefined) => (s ? `${Math.round(s / 60)} minutes` : "");

export function Watch({ id }: { id?: string }) {
  const sermons = usePublic<{ videos: Row[] }>("sermons");
  const podcast = usePublic<{ show: { episodes: Row[] } }>("podcast");
  const [mode, setMode] = useState<"watch" | "listen">("watch");
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState<string | null>(id ?? null);
  const [copied, setCopied] = useState(false);
  const [limit, setLimit] = useState(24);
  const audio = useRef<HTMLAudioElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);
  const watching = mode === "watch";
  const q = watching ? sermons : podcast;
  const all: Row[] = watching ? sermons.data?.videos ?? [] : podcast.data?.show.episodes ?? [];
  const words = query.trim().toLowerCase();
  const rows = all.filter((v) => !words || `${v.title} ${v.speaker ?? ""}`.toLowerCase().includes(words));
  const now = all.find((v) => v.id === chosen) ?? all[0];
  const picture = (v: Row) => v.thumbnailUrl ?? v.imageUrl;
  const play = () => {
    if (watching) void openExternal(now.youtubeUrl);
    else if (playing) audio.current?.pause();
    else void audio.current?.play();
  };
  useEffect(() => setCopied(false), [now?.id]);

  return (
    <>
      <PageHeader title="Watch"><SearchBox label="Search sermons" value={query} onChange={setQuery} /></PageHeader>
      <div ref={top} className="scroll" style={{ flex: 1, minHeight: 0, padding: "28px 28px 40px", display: "flex", flexDirection: "column", gap: 28 }}>
        {q.isLoading && <Loading />}
        <ErrorNote error={q.error} />
        {now && !words && (
          <section style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.25fr) minmax(260px, 1fr)", gap: 28, alignItems: "center" }}>
            <div style={{ position: "relative", aspectRatio: "16 / 9", borderRadius: 16, overflow: "hidden", background: "#0e1013", display: "flex", alignItems: "center", justifyContent: "center" }}>
              {picture(now) && <img src={picture(now)} alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", opacity: 0.8 }} />}
              <button aria-label={watching ? `Watch ${now.title} on YouTube` : playing ? "Pause" : `Play ${now.title}`} onClick={play} style={{ position: "relative", width: 68, height: 68, borderRadius: 34, border: 0, background: "var(--orange)", color: "var(--on-orange)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={playing ? "M7 5h4v14H7zM13 5h4v14h-4z" : "M8 5l11 7-11 7z"} /></svg>
              </button>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 12, alignItems: "flex-start" }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: "var(--tint)" }}>{now === all[0] ? "Latest message" : day(now.publishedAt)}</span>
              <h2 style={{ fontSize: 30, lineHeight: "36px", fontWeight: 700, letterSpacing: -0.5 }}>{now.title}</h2>
              <p className="muted" style={{ fontSize: 15 }}>{[now.speaker, day(now.publishedAt), minutes(now.durationSeconds)].filter(Boolean).join(", ")}</p>
              <Seg label="How" value={mode} options={[["watch", "Watch"], ["listen", "Listen"]] as const} onChange={(m) => { setMode(m); setChosen(null); setPlaying(false); }} />
              {!watching && <audio key={now.id} ref={audio} src={now.audioUrl} controls preload="none" style={{ width: "100%" }} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} />}
              <button className="btn" onClick={() => void navigator.clipboard.writeText(now.youtubeUrl ?? now.audioUrl).then(() => setCopied(true))}>{copied ? "Copied" : "Copy link"}</button>
              {watching && <span className="hint">Videos play on YouTube. Listening plays here.</span>}
            </div>
          </section>
        )}
        <section style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {!q.isLoading && <h3 style={{ fontSize: 15, fontWeight: 700 }}>{words ? `${plural(rows.length, "message")} found` : watching ? "Earlier messages" : "Earlier episodes"}</h3>}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(210px, 1fr))", gap: 18 }}>
            {rows.filter((v) => words || v !== now).slice(0, limit).map((v) => (
              <button key={v.id} className="row" style={{ padding: 0, borderRadius: 12, display: "flex", flexDirection: "column", gap: 8 }} onClick={() => { setChosen(v.id); setQuery(""); top.current?.scrollTo({ top: 0 }); }}>
                {picture(v) ? <img className="pic" src={picture(v)} alt="" loading="lazy" /> : <span className="pic" style={{ display: "flex", alignItems: "center", justifyContent: "center" }}><Icon name="music" /></span>}
                <span style={{ padding: "0 2px 6px" }}><strong style={{ fontWeight: 600, display: "block", lineHeight: "18px" }}>{v.title}</strong><span className="subtle" style={{ fontSize: 12 }}>{[v.speaker, day(v.publishedAt)].filter(Boolean).join(", ")}</span></span>
              </button>
            ))}
          </div>
          {rows.length > limit && <div><button className="btn" onClick={() => setLimit(limit + 24)}>Show more</button></div>}
          {q.data && rows.length === 0 && <Empty title="Nothing matches" />}
        </section>
      </div>
    </>
  );
}

export function WhatsOn({ id }: { id?: string }) {
  const q = usePublic<{ series: Row[] }>("events");
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState<string | null>(id ?? null);
  const words = query.trim().toLowerCase();
  const rows = (q.data?.series ?? []).filter((e) => !words || `${e.name} ${e.categoryName ?? ""} ${e.location?.name ?? ""}`.toLowerCase().includes(words));
  const event = q.data?.series.find((e) => e.slug === chosen);
  const starts = (e: Row): string | null => e.next?.startsAt ?? e.next?.start ?? null;
  const when = (iso: string | null) => (iso ? `${dayText(londonDay(new Date(iso)), { weekday: "long", day: "numeric", month: "long" })}, ${clockTime(iso)}` : "");
  return (
    <>
      <PageHeader title="What's on" sub={q.data ? plural(q.data.series.length, "event") : undefined}><SearchBox label="Search events" value={query} onChange={setQuery} /></PageHeader>
      <div className="split">
        <div className="scroll" style={{ padding: 24 }}>
          {q.isLoading && <Loading />}
          <ErrorNote error={q.error} />
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: 18 }}>
            {rows.map((e) => (
              <button key={e.slug} className="stat" aria-pressed={e.slug === chosen} style={{ padding: 0, overflow: "hidden", borderColor: e.slug === chosen ? "var(--orange)" : undefined }} onClick={() => setChosen(e.slug)}>
                {(e.thumbnailUrl ?? e.imageUrl) ? <img src={e.thumbnailUrl ?? e.imageUrl} alt="" loading="lazy" style={{ width: "100%", aspectRatio: "16 / 9", objectFit: "cover", display: "block" }} /> : <span style={{ aspectRatio: "16 / 9", background: "var(--fill)" }} />}
                <span style={{ padding: 14, display: "flex", flexDirection: "column", gap: 3 }}><span style={{ fontSize: 12, fontWeight: 600, color: "var(--tint)" }}>{when(starts(e))}</span><strong style={{ fontSize: 15 }}>{e.name}</strong><span className="subtle" style={{ fontSize: 12 }}>{[e.location?.name, e.sessionCount > 1 && `${e.sessionCount} dates`].filter(Boolean).join(". ")}</span></span>
              </button>
            ))}
          </div>
          {q.data && rows.length === 0 && <Empty title={words ? "Nothing matches" : "Nothing coming up"} />}
        </div>
        {event && (
          <aside className="detail" aria-label={event.name}>
            <div style={{ display: "flex", gap: 10 }}><h2 style={{ flex: 1 }}>{event.name}</h2><button className="ib sm" aria-label="Close" onClick={() => setChosen(null)}><Icon name="x" size={14} /></button></div>
            {event.imageUrl && <img className="pic" src={event.imageUrl} alt="" />}
            <div className="muted">{when(starts(event))}{event.location?.name && <><br />{event.location.name}</>}</div>
            {event.summary && <p className="selectable" style={{ lineHeight: "20px", whiteSpace: "pre-wrap" }}>{event.summary}</p>}
            {event.signupUrl && <button className="btn primary wide" onClick={() => void openExternal(event.signupUrl)}>Sign up</button>}
            <button className="btn wide" onClick={() => openOnWeb(event.webUrl)}>See it on the website</button>
          </aside>
        )}
      </div>
    </>
  );
}
