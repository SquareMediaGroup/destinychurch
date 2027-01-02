// Gear: is everything answering, what may the app work, and what is plugged
// into this computer. On every computer; the switches are the Tech Lead's.

import { useEffect, useState } from "react";
import { USUAL_LIMIT } from "../gear/Desk.tsx";
import { pickable } from "../gear/Cameras.tsx";
import { health, may } from "../gear/shared.tsx";
import { act, ask, onMac } from "../lib/bridge.ts";
import { SYSTEM_NAME, SYSTEMS, type GearSetup, type System, type View } from "../lib/types.ts";
import { State } from "../parts.tsx";

const WHAT: Record<System, string> = {
  slides: "Opens the item in the playlist with the same name, and starts the preacher's timer.",
  switcher: "Cuts or fades to the input chosen in the item's Cameras cue.",
  cameras: "Saved shots and moving. Go never moves a camera.",
  stream: "Starting and ending the stream. Go never touches it.",
  lights: "Plays the look with the same name as the item's Lights cue.",
  desk: "Mutes, small fader moves and scenes. Go never touches the desk.",
};
const ON_GO: System[] = ["slides", "switcher", "lights"];

function Allowed({ view }: { view: View }) {
  const b = view.booth;
  const seen = health(view.gear);
  const timers = view.gear.slides?.data.timers ?? [];
  const there = SYSTEMS.filter((s) => seen.some((h) => h.system === s));
  if (there.length === 0) return <span className="soft">Nothing is set up on any computer yet. Add what this computer can reach below. Everything starts as watch only.</span>;
  return (
    <>
      {there.map((s) => { const h = seen.find((x) => x.system === s)!; return (
        <div key={s} className="col" style={{ gap: 6, paddingBottom: 12, borderBottom: "1px solid var(--line)" }}>
          <div className="row"><b className="grow">{SYSTEM_NAME[s]}</b>{h.up ? <State tone="fine" icon="tick">Answering</State> : <State tone="act" icon="cross">Not answering</State>}</div>
          {!h.up && <span className="soon">{h.problem}</span>}
          <span className="soft">{WHAT[s]}</span>
          {view.role === "clock" ? <div className="row" style={{ gap: 22 }}>
            <label className="switch"><input type="checkbox" checked={may(b, s)} onChange={(e) => act({ do: "control", system: s, on: e.target.checked })} />The app may control it</label>
            {ON_GO.includes(s) && <label className="switch" style={{ opacity: may(b, s) ? 1 : 0.45 }}><input type="checkbox" disabled={!may(b, s)} checked={b.on_go.includes(s)} onChange={(e) => act({ do: "on_go", system: s, on: e.target.checked })} />Go works it</label>}
          </div> : <span className="dim">{may(b, s) ? b.on_go.includes(s) ? "Controlled, and Go works it." : "Controlled from its station." : "Watch only."}</span>}
          {s === "slides" && view.role === "clock" && timers.length > 0 && <label className="row"><span className="soft grow">The preacher's timer</span><select style={{ width: 220 }} value={b.talk_timer ?? ""} onChange={(e) => act({ do: "talk_timer", name: e.target.value || null })}><option value="">Don't start one</option>{timers.map((t) => <option key={t.id} value={t.name}>{t.name}</option>)}</select></label>}
        </div>
      ); })}
    </>
  );
}

function Meter({ view, now, save }: { view: View; now: GearSetup; save: (g: GearSetup) => void }) {
  const [reads, set] = useState("");
  const r = view.gear.loudness;
  return (
    <div className="col">
      <span className="soft">A measuring microphone plugged into this computer, where the engineer stands. Nothing is recorded.</span>
      <div className="row">
        <select value={now.meter} onFocus={() => void ask({ ask: "find_inputs" })} onChange={(e) => save({ ...now, meter: e.target.value })} aria-label="Sound input"><option value="">No microphone</option>{[...new Set([now.meter, ...view.inputs])].filter(Boolean).map((n) => <option key={n} value={n}>{n === "default" ? "This computer's usual input" : n}</option>)}</select>
        <button type="button" className="btn" onClick={() => void ask({ ask: "find_inputs" })}>Look for inputs</button>
        {now.meter && <label className="row"><span className="soft">Channel</span><input style={{ width: 54 }} inputMode="numeric" value={now.meter_channel || 1} onChange={(e) => save({ ...now, meter_channel: Number(e.target.value.replace(/\D/g, "")) || 1 })} /></label>}
      </div>
      {now.meter && r && (r.up ? <>
        <span>{r.data.checked ? <State tone="fine" icon="tick">Lined up. Showing {r.data.average} dB.</State> : <State tone="soon" icon="warn">Working, but not lined up with a real meter yet.</State>}</span>
        <form className="row" onSubmit={(e) => { e.preventDefault(); void ask({ ask: "line_up", reads: Number(reads) }).then((ok) => ok && set("")); }}><span className="soft grow">Play steady pink noise for 10 seconds. Hold a real meter next to this microphone, set to A and slow, and type what it shows.</span><input style={{ width: 70 }} inputMode="decimal" value={reads} onChange={(e) => set(e.target.value.replace(/[^\d.]/g, ""))} placeholder="dB" aria-label="What the real meter shows" /><button type="submit" className="btn" disabled={!reads}>Line up</button></form>
      </> : <span className="soon">{r.problem ?? "Starting it."}</span>)}
    </div>
  );
}

function Inputs({ view, now, pick, label }: { view: View; now: string; pick: (name: string) => void; label: string }) {
  return <select value={now} onFocus={() => void ask({ ask: "find_inputs" })} onChange={(e) => pick(e.target.value)} aria-label={label}><option value="">None</option>{[...new Set([now, ...view.inputs])].filter(Boolean).map((n) => <option key={n} value={n}>{n === "default" ? "This computer's usual input" : n}</option>)}</select>;
}

function FromPlayback({ view, save }: { view: View; save: (g: GearSetup) => void }) {
  const now = view.gear_setup;
  const r = view.gear.tracks;
  return (
    <div className="col">
      <span className="soft">If songs play from MultiTracks' Playback, its MIDI cues can change the slides at exactly the right moment. Set it up on the Screen computer. Then ProPresenter's own MIDI link isn't needed: don't use both.</span>
      <div className="row"><span style={{ width: 110, flex: "none" }}>Cues come from</span><select value={now.tracks} onFocus={() => void ask({ ask: "find_inputs" })} onChange={(e) => save({ ...now, tracks: e.target.value })} aria-label="Where Playback's cues come from"><option value="">Nowhere</option>{onMac && <option value="here">Playback on this Mac</option>}{[...new Set([now.tracks, ...view.midi])].filter((n) => n && n !== "here").map((n) => <option key={n} value={n}>{n}</option>)}</select><button type="button" className="btn" onClick={() => void ask({ ask: "find_inputs" })}>Look again</button></div>
      {now.tracks === "here" && <span className="soft">In Playback's settings, under MIDI, turn on MIDI Out and send the Lyrics Bus to D1 Production.</span>}
      {now.tracks && now.tracks !== "here" && <span className="soft">In Playback's settings, under MIDI, turn on MIDI Out and send the Lyrics Bus to this computer.</span>}
      {now.tracks && r && (r.up ? r.data.at ? <State tone="fine" icon="tick">Cues are arriving. The last was {r.data.last.toLowerCase()}.</State> : <State icon="wait">Listening. Play a song with cues to check it.</State> : <span className="soon">{r.problem ?? "Starting."}</span>)}
    </div>
  );
}

function Singing({ view, save }: { view: View; save: (g: GearSetup) => void }) {
  const now = view.gear_setup;
  const m = view.model;
  return (
    <div className="col">
      <span className="soft">Changes the slides as a song is sung. It listens to the lead vocal on its own channel, on this computer: nothing is recorded or sent. Set it up on the Screen computer. Use Practice for a few weeks first, and press a slide yourself any time: it carries on from there.</span>
      <div className="row"><span style={{ width: 110, flex: "none" }}>Lead vocal</span><Inputs view={view} now={now.vocal} pick={(vocal) => save({ ...now, vocal })} label="Lead vocal input" /><button type="button" className="btn" onClick={() => void ask({ ask: "find_inputs" })}>Look for inputs</button>{now.vocal && <label className="row"><span className="soft">Channel</span><input style={{ width: 54 }} inputMode="numeric" value={now.vocal_channel || 1} onChange={(e) => save({ ...now, vocal_channel: Number(e.target.value.replace(/\D/g, "")) || 1 })} /></label>}</div>
      <div className="row"><span style={{ width: 110, flex: "none" }}>Speech model</span>{m === "ready" ? <State tone="fine" icon="tick">Ready on this computer</State> : m === "missing" ? <><span className="soft grow">148 MB from huggingface.co, once.</span><button type="button" className="btn" onClick={() => void ask({ ask: "get_model" })}>Get it</button></> : m === "never" ? <span className="soft">This version can't listen.</span> : <span className="num">Getting it, {m.coming}%</span>}</div>
    </div>
  );
}

function Pictures({ view, save }: { view: View; save: (g: GearSetup) => void }) {
  const now = view.gear_setup;
  const sources = pickable(view.gear.switcher?.data.sources ?? {});
  const [looking, setLooking] = useState(false);
  const set = (source: string, input: number) => save({ ...now, pictures: [...now.pictures.filter((p) => p.source !== source), ...(input ? [{ source, input }] : [])] });
  const names = [...new Set([...now.pictures.map((p) => p.source), ...view.pictures])];
  return (
    <div className="col">
      <span className="soft">Small live pictures on the Cameras screen, and what is on the stream for the Tech Lead. Say which switcher input each one is. Every computer that shows them needs the free NDI Tools from ndi.video.</span>
      {names.map((s) => <div key={s} className="row"><span className="grow clip">{s}</span><select style={{ width: 200 }} value={now.pictures.find((p) => p.source === s)?.input ?? 0} onChange={(e) => set(s, Number(e.target.value))} aria-label={`Which input is ${s}`}><option value={0}>Not shown</option>{(sources.length ? sources : Array.from({ length: 8 }, (_, i) => ({ id: i + 1, name: `Input ${i + 1}` }))).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></div>)}
      {view.pictures_problem && <span className="soon">{view.pictures_problem}</span>}
      <div><button type="button" className="btn" disabled={looking} onClick={() => { setLooking(true); void ask({ ask: "find_pictures" }).finally(() => setLooking(false)); }}>{looking ? "Looking" : "Look for NDI cameras"}</button></div>
    </div>
  );
}

const PLACES: [keyof GearSetup & ("slides" | "switcher" | "stream" | "lights" | "desk"), string, string][] = [
  ["slides", "ProPresenter", "Settings, Network, turn it on. Type its address and port, or localhost and the port if it is on this computer."],
  ["switcher", "ATEM", "The switcher's address, from ATEM Setup."],
  ["stream", "OBS", "Tools, WebSocket Server Settings. Usually localhost."],
  ["lights", "Avolites Titan", "The lighting PC's address, or localhost."],
  ["desk", "GLD-80", "The desk's address, from Setup, Control, Network."],
];

function Here({ view }: { view: View }) {
  const [now, set] = useState<GearSetup>(view.gear_setup);
  // These are saved as they are picked, so the saved copy changes underneath.
  const { meter, meter_channel, meter_offset, vocal, vocal_channel, pictures, tracks } = view.gear_setup;
  const live = JSON.stringify({ meter, meter_channel, meter_offset, vocal, vocal_channel, pictures, tracks });
  useEffect(() => set((n) => ({ ...n, ...(JSON.parse(live) as Partial<GearSetup>) })), [live]);
  const sources = pickable(view.gear.switcher?.data.sources ?? {});
  const changed = JSON.stringify({ ...now, meter_offset: null }) !== JSON.stringify({ ...view.gear_setup, meter_offset: null });
  const save = (g: GearSetup) => ask({ ask: "gear_setup", setup: g });
  const camera = (i: number, c: Partial<GearSetup["cameras"][number]>) => set({ ...now, cameras: now.cameras.map((x, n) => (n === i ? { ...x, ...c } : x)) });
  return (
    <form className="col" style={{ gap: 14 }} onSubmit={(e) => { e.preventDefault(); void save(now); }}>
      <span className="soft">Each system needs setting up on one computer only. The others get it from there. Leave the rest empty.</span>
      {PLACES.map(([key, name, hint]) => <div key={key} className="col" style={{ gap: 4 }}><div className="row"><label className="row grow"><span style={{ width: 110, flex: "none" }}>{name}</span><input value={now[key]} onChange={(e) => set({ ...now, [key]: e.target.value.trim() })} placeholder="Address" spellCheck={false} autoComplete="off" /></label>
        {key === "stream" && now.stream && <input type="password" style={{ width: 190 }} value={now.stream_password ?? ""} onChange={(e) => set({ ...now, stream_password: e.target.value })} placeholder="Password, blank if unchanged" aria-label="OBS password" autoComplete="new-password" />}
        {key === "desk" && now.desk && <label className="row"><span className="soft">MIDI channel</span><input style={{ width: 50 }} inputMode="numeric" value={now.desk_midi || 1} onChange={(e) => set({ ...now, desk_midi: Math.min(16, Number(e.target.value.replace(/\D/g, "")) || 1) })} /></label>}</div>
        {!view.gear_setup[key] && <span className="dim" style={{ paddingLeft: 118 }}>{hint}</span>}</div>)}
      <div className="col"><span>PTZ cameras</span>{now.cameras.map((c, i) => <div key={i} className="col" style={{ gap: 6, paddingLeft: 12, borderLeft: "2px solid var(--line)" }}>
        <div className="row"><input value={c.name} onChange={(e) => camera(i, { name: e.target.value })} placeholder="Name" aria-label="Camera name" /><input value={c.host} onChange={(e) => camera(i, { host: e.target.value.trim() })} placeholder="Address" aria-label="Camera address" />{sources.length > 0 ? <select value={c.input} onChange={(e) => camera(i, { input: Number(e.target.value) })} aria-label="Switcher input"><option value={0}>Which input?</option>{sources.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select> : <input inputMode="numeric" value={c.input || ""} onChange={(e) => camera(i, { input: Number(e.target.value.replace(/\D/g, "")) })} placeholder="ATEM input" aria-label="ATEM input number" />}<button type="button" className="btn bare" onClick={() => set({ ...now, cameras: now.cameras.filter((_, n) => n !== i) })}>Remove</button></div>
        <input value={c.shots.join(", ")} onChange={(e) => camera(i, { shots: e.target.value.split(",").map((x) => x.trimStart()) })} placeholder="Saved shots from 1, such as: Host, Wide, Piano" aria-label="Names of saved shots" /></div>)}
        <div><button type="button" className="btn" onClick={() => set({ ...now, cameras: [...now.cameras, { name: "", host: "", input: 0, shots: [] }] })}>Add a camera</button></div></div>
      <div className="row"><button type="submit" className="btn main" disabled={!changed}>Save</button>{changed && <button type="button" className="btn" onClick={() => set(view.gear_setup)}>Cancel</button>}</div>
      <div className="col" style={{ borderTop: "1px solid var(--line)", paddingTop: 14 }}><span>Sound level</span><Meter view={view} now={view.gear_setup} save={(g) => void save(g)} /></div>
      <div className="col" style={{ borderTop: "1px solid var(--line)", paddingTop: 14 }}><span>Camera pictures</span><Pictures view={view} save={(g) => void save(g)} /></div>
      <div className="col" style={{ borderTop: "1px solid var(--line)", paddingTop: 14 }}><span>Follow the singing</span><Singing view={view} save={(g) => void save(g)} /></div>
      <div className="col" style={{ borderTop: "1px solid var(--line)", paddingTop: 14 }}><span>Follow Playback</span><FromPlayback view={view} save={(g) => void save(g)} /></div>
    </form>
  );
}

export function GearScreen({ view }: { view: View }) {
  const [limit, setLimit] = useState(String(view.booth.sound_limit ?? USUAL_LIMIT));
  return (
    <div className="scroll"><div className="page" style={{ gap: 0, margin: "0 auto", maxWidth: 820 }}>
      <section className="group"><h2>All gear</h2><div className="col" style={{ gap: 14 }}><Allowed view={view} /></div></section>
      {view.role === "clock" && <section className="group"><h2>Sound limit</h2><form className="row" onSubmit={(e) => { e.preventDefault(); void act({ do: "sound_limit", db: Number(limit) }); }}><input style={{ width: 70 }} inputMode="numeric" value={limit} onChange={(e) => setLimit(e.target.value.replace(/\D/g, ""))} aria-label="Sound limit in decibels" /><span className="soft grow">dB, over 10 seconds</span>{Number(limit) !== (view.booth.sound_limit ?? USUAL_LIMIT) && <button type="submit" className="btn main">Save</button>}</form></section>}
      <section className="group"><h2>On this computer</h2><Here view={view} /></section>
    </div></div>
  );
}
