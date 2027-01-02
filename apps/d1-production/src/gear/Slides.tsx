// ProPresenter, from the Screen station. Songs are still made and fixed in it.

import { useEffect, useRef, useState } from "react";
import { act, ask, bridge, work } from "../lib/bridge.ts";
import { clock, lengthOf, minutes, reckon } from "../lib/time.ts";
import type { Layer, Slides, SlidesAct, View } from "../lib/types.ts";
import { Icon } from "../icons.tsx";
import { Hold } from "../parts.tsx";
import { Panel, Seg } from "./shared.tsx";

const press = (act: SlidesAct) => work({ system: "slides", act });

// Pictures don't change unless the words do, so each is fetched once.
const pictures = new Map<string, Promise<string>>();
function Picture({ deck, at, text, here }: { deck: string; at: number; text: string; here: boolean }) {
  const [src, set] = useState<string | null>(null);
  useEffect(() => {
    if (!here) return;
    const key = `${deck}/${at}/${text}`;
    if (pictures.size > 400) pictures.clear();
    let gone = false;
    const p = pictures.get(key) ?? bridge.picture(deck, at);
    pictures.set(key, p);
    p.then((s) => !gone && set(s), () => pictures.delete(key));
    return () => void (gone = true);
  }, [deck, at, text, here]);
  return src ? <img src={src} alt="" onError={() => set(null)} /> : <span className="words lines">{text}</span>;
}

const LAYERS: [Layer, string, string][] = [["slide", "slide", "Slide"], ["media", "media", "Video"], ["props", "props", "Props"], ["messages", "messages", "Message"], ["announcements", "announcements", "News"], ["audio", "audio", "Audio"]];

function Deck({ d, can, here }: { d: Slides; can: boolean; here: boolean }) {
  const live = useRef<HTMLButtonElement>(null);
  useEffect(() => void live.current?.scrollIntoView({ block: "nearest" }), [d.at, d.open_id]);
  let colour = "";
  let group = "";
  return (
    <div className="slides">
      {d.slides.map((s, i) => {
        // A group's name and colour sit on its first slide, and run until the next.
        if (s.group) [group, colour] = [s.group, s.colour];
        const first = !!s.group;
        return <button key={i} ref={i === d.at ? live : undefined} type="button" className={`slide${i === d.at && d.showing ? " now" : ""}`} disabled={!can || !s.enabled} title={s.notes || undefined} onClick={() => press({ slides: "slide", at: i })}><span className="pic"><Picture deck={d.open_id} at={s.picture} text={s.text} here={here} /></span><span className="band" style={{ background: colour || "var(--l5)" }}><span>{i + 1}</span><span className="clip">{first ? group : ""}</span>{s.notes && <Icon name="chat" size={11} />}</span></button>;
      })}
      {d.slides.length === 0 && <span className="dim">Nothing is open in ProPresenter.</span>}
    </div>
  );
}

// ProPresenter says that a message is up, not which, so remember what we showed.
let shown: string | null = null;

function Message({ m, can, up }: { m: Slides["messages"][number]; can: boolean; up: boolean }) {
  const mine = up && shown === m.id;
  const [words, set] = useState<Record<string, string>>({});
  const ready = m.blanks.every((k) => words[k]?.trim());
  return (
    <form className="col box" onSubmit={(e) => { e.preventDefault(); if (ready) { shown = m.id; void press({ slides: "message", id: m.id, words: m.blanks.map((k) => [k, words[k]!.trim()]) }); } }}>
      <div className="row"><b className="grow">{m.name}</b>{mine && <span className="fine">On the hall screens now</span>}<button type="submit" className="btn main" disabled={!can || !ready}>Show</button><button type="button" className="btn" disabled={!can} onClick={() => press({ slides: "hide_message", id: m.id })}>Hide</button></div>
      <span className="soft">{m.text}</span>
      {m.blanks.map((k) => <label key={k} className="field">{k}<input value={words[k] ?? ""} maxLength={60} onChange={(e) => set({ ...words, [k]: e.target.value })} /></label>)}
    </form>
  );
}

function Stage({ view, d, can, t }: { view: View; d: Slides; can: boolean; t: number }) {
  const [text, set] = useState("");
  const n = reckon(view.booth, t);
  const talk = [n.now, n.next, n.then].find((i) => i?.talk) ?? null;
  const length = talk ? lengthOf(view.booth, talk) : null;
  return (
    <div className="body" style={{ gap: 22 }}>
      <section className="col">
        <span className="label">Words for the stage screen</span>
        {d.stage_message ? <div className="row"><span className="name grow">{d.stage_message}</span><button type="button" className="btn" disabled={!can} onClick={() => press({ slides: "clear_stage" })}>Clear it</button></div> : <span className="dim">Nothing showing.</span>}
        <div className="chips">{["5 minutes left", "2 minutes left", "Wrap up", "Mic is off"].map((w) => <button key={w} type="button" className="btn" disabled={!can} onClick={() => press({ slides: "stage_message", text: w })}>{w}</button>)}</div>
        <form className="row" onSubmit={(e) => { e.preventDefault(); void press({ slides: "stage_message", text: text.trim() }).then((ok) => ok && set("")); }}><input value={text} maxLength={120} onChange={(e) => set(e.target.value)} placeholder="Something else" aria-label="Words for the stage screen" /><button type="submit" className="btn" disabled={!can || !text.trim()}>Show</button></form>
      </section>
      <section className="col">
        <span className="label">Timers</span>
        {d.timers.map((x) => <div key={x.id} className="row" style={{ minHeight: 32 }}><span className="grow clip">{x.name}</span><span className={`name num${x.state.startsWith("overr") ? " soon" : ""}`}>{x.time}</span>
          {talk && length && <button type="button" className="btn" disabled={!can} onClick={() => press({ slides: "timer", id: x.id, seconds: length })}>Start {minutes(length)}</button>}
          <button type="button" className="btn" disabled={!can} onClick={() => press({ slides: "add_time", id: x.id, seconds: 60 })}>+1 min</button><button type="button" className="btn" disabled={!can} onClick={() => press({ slides: "stop_timer", id: x.id })}>Stop</button></div>)}
        {d.timers.length === 0 && <span className="dim">ProPresenter has no timers yet.</span>}
      </section>
      {d.stage.length > 0 && <section className="col"><span className="label">Stage screens</span>{d.stage.map((s) => <label key={s.id} className="row"><span className="grow">{s.name}</span><select style={{ width: 240 }} disabled={!can} value={s.layout} onChange={(e) => press({ slides: "stage_layout", screen: s.id, layout: e.target.value })}>{d.layouts.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>)}</section>}
    </div>
  );
}

/** Slides that follow the singing. Practice says what it would do and does nothing. */
function Following({ view, can, t }: { view: View; can: boolean; t: number }) {
  const f = view.gear.following;
  const mode = view.booth.follow;
  if (!view.gear_setup.vocal && !f) return null;
  const d = f?.data;
  const words = mode === "off" ? "Off. You change the slides." : !f ? "Starting." : !f.up ? (f.problem ?? "Starting.") : !d!.song ? (view.booth.tracks !== "off" && view.gear.tracks?.up && t - view.gear.tracks.data.at < 180_000 ? "Waiting while Playback runs the song." : "Waiting for a song.") : d!.heard ? `Hears "${d!.heard}"${d!.slide !== null ? `, slide ${d!.slide + 1}` : ""}` : "Listening.";
  return (
    <div className="row under wrap"><span>Follow the singing</span><Seg of={[["off", "Off"], ["practice", "Practice"], ["on", "On"]]} now={mode} pick={(m) => void act({ do: "follow", mode: m })} />
      <span className={`grow clip ${f && !f.up && f.problem && mode !== "off" ? "soon" : "soft"}`}>{words}</span>
      {mode === "practice" && d?.to != null && <span>It would be on slide {d.to + 1}</span>}{mode === "on" && !can && <span className="soon">ProPresenter is watch only</span>}</div>
  );
}

/** Playback knows exactly where the song is, so while its cues come the singing waits. */
function FromTracks({ view, can, t }: { view: View; can: boolean; t: number }) {
  const r = view.gear.tracks;
  const mode = view.booth.tracks;
  if (!r) return null;
  const d = r.data;
  const ago = d.at ? (t - d.at) / 1000 : null;
  const words = !r.up ? (r.problem ?? "Starting.") : ago === null ? "Nothing from Playback yet." : `${d.song ? `${d.song}, ` : ""}${d.last.toLowerCase()}, ${ago < 5 ? "just now" : ago < 90 ? `${Math.round(ago)} s ago` : `at ${clock(d.at)}`}`;
  return (
    <>
      <div className="row under wrap"><span>Follow Playback</span><Seg of={[["off", "Off"], ["practice", "Practice"], ["on", "On"]]} now={mode} pick={(m) => void act({ do: "tracks", mode: m })} />
        <span className={`grow clip ${r.up ? "soft" : "soon"}`}>{words}</span>{mode === "on" && !can && <span className="soon">ProPresenter is watch only</span>}</div>
      {mode !== "off" && d.left && <div className="strip soon" role="status"><Icon name="warn" size={15} /><span>{d.left} The slides are yours until it is right.</span></div>}
    </>
  );
}

const TABS = [["slides", "Slides"], ["playlist", "Playlist"], ["stage", "Stage"], ["messages", "Hall messages"], ["more", "Looks"]] as const;

export function SlidesPanel({ view, t }: { view: View; t: number }) {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("slides");
  const r = view.gear.slides;
  if (!r) return null;
  return (
    <section className="gear" aria-label="ProPresenter">
      <Panel view={view} system="slides" reading={r}>{(d, can) => (
        <>
          <header><Seg of={TABS} now={tab} pick={setTab} /><span className="grow" />
            {d.video && <span className={d.video.seconds - d.video.at <= 30 ? "soon num" : "soft num"}>Video {minutes(d.video.seconds - d.video.at)} left</span>}
            {!d.screens_on && <span className="soon">Hall screens are off</span>}
          </header>
          {tab === "slides" ? <><FromTracks view={view} can={can} t={t} /><Following view={view} can={can} t={t} /><div className="row under"><b className="grow clip">{d.open_name}</b><button type="button" className="btn" disabled={!can} onClick={() => press({ slides: "back" })}>Back</button><button type="button" className="btn" disabled={!can} onClick={() => press({ slides: "next" })}>Next slide</button></div><Deck d={d} can={can} here={!!view.gear_setup.slides} /></>
            : tab === "playlist" ? <div className="body" style={{ gap: 2 }}><label className="row" style={{ paddingBottom: 8 }}><span className="label">Playlist for this service</span><select style={{ width: 260 }} disabled={!view.gear_setup.slides} value={view.gear_setup.slides ? view.gear_setup.playlist : d.playlist_name} onChange={(e) => void ask({ ask: "gear_setup", setup: { ...view.gear_setup, playlist: e.target.value } })}><option value="">Whichever is open{d.playlist_name ? `, now ${d.playlist_name}` : ""}</option>{d.playlists.map((p) => <option key={p.id} value={p.name}>{p.name}</option>)}</select></label>{!d.playlist.length && <span className="soon">Go can't open anything until a playlist is picked.</span>}{d.playlist.map((e) => e.kind === "header" ? <span key={e.id} className="label" style={{ paddingTop: 12 }}>{e.name}</span> : <button key={e.id} type="button" className={`item${e.id === d.entry ? " now" : ""}`} style={{ minHeight: 34 }} disabled={!can || e.kind === "placeholder"} onClick={() => press({ slides: "play", entry: e.id })}><span className="grow clip">{e.name}</span>{e.kind === "placeholder" && <span className="dim">Empty in ProPresenter</span>}</button>)}</div>
            : tab === "stage" ? <Stage view={view} d={d} can={can} t={t} />
            : tab === "messages" ? <div className="body"><span className="soft">Messages made in ProPresenter, such as a call to a parent. Use a number, never a child's name.</span>{d.messages.map((m) => <Message key={m.id} m={m} can={can} up={d.layers.includes("messages")} />)}{d.messages.length === 0 && <span className="dim">None yet. Make one in ProPresenter under Messages, with a Text token for the number.</span>}</div>
            : <div className="body" style={{ gap: 20 }}>
                {([["Looks", d.looks, "look"], ["Macros", d.macros, "macro"], ["Cameras and inputs", d.inputs, "input"]] as const).map(([name, list, kind]) => list.length > 0 && <section key={name} className="col"><span className="label">{name}</span><div className="chips">{list.map((p) => <button key={p.id} type="button" className={`btn big${p.on ? " on" : ""}`} disabled={!can} onClick={() => press({ slides: kind, id: p.id })}>{p.colour && <i className="dot" style={{ background: p.colour }} />}{p.name}</button>)}</div></section>)}
                {d.props.length > 0 && <section className="col"><span className="label">Props</span><div className="chips">{d.props.map((p) => <button key={p.id} type="button" className={`btn big${p.on ? " on" : ""}`} aria-pressed={p.on} disabled={!can} onClick={() => press({ slides: "prop", id: p.id, on: !p.on })}>{p.name}{p.on ? ", on" : ""}</button>)}</div></section>}
              </div>}
          <footer><span className="label">Clear</span>{LAYERS.map(([layer, key, name]) => { const on = d.layers.includes(key); return <button key={layer} type="button" className="btn" disabled={!can || !on} onClick={() => press({ slides: "clear", layer })}>{name}</button>; })}
            {d.clears.map((c) => <button key={c.id} type="button" className="btn" disabled={!can} onClick={() => press({ slides: "clear_group", id: c.id })}>{c.name}</button>)}<span className="grow" />
            <Hold disabled={!can || d.layers.length === 0} onHeld={() => void Promise.all(LAYERS.filter(([, k]) => d.layers.includes(k)).map(([layer]) => press({ slides: "clear", layer })))}>Hold to clear everything</Hold></footer>
        </>
      )}</Panel>
    </section>
  );
}
