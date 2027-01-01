// The ATEM, the PTZ cameras and the stream, for the Cameras station. Pick what
// is next, frame it, then take it live: a live camera never swings.

import { useEffect, useRef, useState } from "react";
import { work } from "../lib/bridge.ts";
import { minutes } from "../lib/time.ts";
import type { GearAct, SwitcherAct, View } from "../lib/types.ts";
import { Icon } from "../icons.tsx";
import { Hold, State } from "../parts.tsx";
import { LivePicture, pictureOf } from "./LivePicture.tsx";
import { Panel } from "./shared.tsx";

const press = (act: SwitcherAct) => work({ system: "switcher", act });
type CameraAct = Extract<GearAct, { system: "cameras" }>["act"][1];

/** Colour bars and the switcher's own outputs aren't pictures to cut to. */
export const pickable = (sources: Record<string, { name: string }>) => Object.entries(sources).filter(([id, s]) => Number(id) > 0 && (Number(id) < 1000 || (Number(id) >= 3010 && Number(id) < 4000 && !/key/i.test(s.name)))).map(([id, s]) => ({ id: Number(id), name: s.name || `Input ${id}` }));

/** Moves for as long as it is held. The camera also stops by itself if the link drops. */
function Nudge({ at, can, move, label, children }: { at: number; can: boolean; move: [number, number, number]; label: string; children: React.ReactNode }) {
  const timer = useRef(0);
  const send = ([pan, tilt, zoom]: [number, number, number]) => work({ system: "cameras", act: [at, { ptz: "move", pan, tilt, zoom }] });
  const stop = () => {
    if (!timer.current) return;
    clearInterval(timer.current);
    timer.current = 0;
    void send([0, 0, 0]);
  };
  const start = () => {
    if (!can || timer.current) return;
    void send(move);
    timer.current = window.setInterval(() => void send(move), 300);
  };
  const last = useRef(stop);
  last.current = stop;
  useEffect(() => () => last.current(), []);
  return <button type="button" className="btn" disabled={!can} aria-label={label} title={label} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); start(); }} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop} onBlur={stop} onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); start(); } }} onKeyUp={stop}>{children}</button>;
}

function Camera({ view, at, can }: { view: View; at: number; can: boolean }) {
  const [saving, setSaving] = useState(false);
  const c = view.gear.cameras![at]!;
  const r = view.gear.switcher;
  const sw = r?.data ?? null;
  const live = !!sw && (sw.live === c.input || sw.on_air.includes(c.input));
  // With the ATEM gone nobody can tell which camera is live.
  const unsure = !!r && !r.up;
  const ok = can && c.reading.up;
  const send = (act: CameraAct) => work({ system: "cameras", act: [at, act] });
  return (
    <div className={`camera${live ? " now" : ""}`}>
      <div className="row"><b className="grow clip">{c.name}</b>{live ? <State icon="cameras">{unsure ? "Live when last heard" : "Live, moves slowly"}</State> : sw?.next === c.input ? <State tone="fine" icon="next">Next</State> : null}{!c.reading.up && <State tone="act" icon="cross">Not answering</State>}</div>
      {!r && pictureOf(view, c.input) && <LivePicture source={pictureOf(view, c.input)!} label={c.name} />}
      <div className="chips">{c.shots.map((name, i) => name && (saving
        ? <Hold key={i} disabled={!ok} onHeld={() => { void send({ ptz: "save_shot", number: i + 1 }); setSaving(false); }}>{name}</Hold>
        : <button key={i} type="button" className={`btn${c.reading.data.shot === i + 1 ? " on" : ""}`} disabled={!ok || live || unsure} onClick={() => send({ ptz: "shot", number: i + 1 })}>{name}</button>))}
        {c.shots.some(Boolean) ? <button type="button" className="btn bare" disabled={!ok} onClick={() => setSaving(!saving)}>{saving ? "Cancel" : "Save a shot"}</button> : <span className="dim">Name this camera's saved shots in Gear.</span>}</div>
      {unsure && <span className="soon">Saved shots are off until the ATEM answers, in case this camera is live.</span>}
      {saving && <span className="soft">Frame the camera, then hold the shot to replace.</span>}
      <div className="row moves">
        <div className="pad"><i /><Nudge at={at} can={ok} move={[0, 0.5, 0]} label="Tilt up"><Icon name="next" size={14} turn={-90} /></Nudge><i /><Nudge at={at} can={ok} move={[-0.5, 0, 0]} label="Pan left"><Icon name="back" size={14} /></Nudge><i /><Nudge at={at} can={ok} move={[0.5, 0, 0]} label="Pan right"><Icon name="next" size={14} /></Nudge><i /><Nudge at={at} can={ok} move={[0, -0.5, 0]} label="Tilt down"><Icon name="next" size={14} turn={90} /></Nudge><i /></div>
        <div className="col"><Nudge at={at} can={ok} move={[0, 0, 0.5]} label="Zoom in">Zoom in</Nudge><Nudge at={at} can={ok} move={[0, 0, -0.5]} label="Zoom out">Zoom out</Nudge><button type="button" className="btn" disabled={!ok} onClick={() => send({ ptz: "auto_focus", on: true })}>Auto focus</button></div>
      </div>
    </div>
  );
}

function StreamRow({ view }: { view: View }) {
  const r = view.gear.stream;
  if (!r) return null;
  return (
    <Panel view={view} system="stream" reading={r}>{(s, can) => !r.up ? <div className="row under"><b>Stream</b><span className="soft">Not known until OBS answers.</span></div> : (
      <div className="row under">
        <b>Stream</b>
        {s.live ? <State tone={s.reconnecting ? "act" : "fine"} icon={s.reconnecting ? "warn" : "play"}>{s.reconnecting ? "Lost the internet, trying again" : `Live ${minutes(s.live_seconds)}`}</State> : <State icon="none">Not live</State>}
        {s.live && <span className={`num ${s.lost > 2 ? "soon" : "soft"}`}>{(s.kbps / 1000).toFixed(1)} Mb/s{s.lost > 0.1 ? `, ${s.lost.toFixed(1)}% of frames lost` : ""}</span>}
        {s.recording ? <State tone="fine" icon="play">Recording {minutes(s.record_seconds)}</State> : <span className="soft">Not recording</span>}
        {s.disk_gb < 20 && <span className="soon">Only {s.disk_gb} GB left on the disk</span>}
        <span className="grow" />
        <Hold disabled={!can} onHeld={() => void work({ system: "stream", act: { obs: s.recording ? "stop_recording" : "start_recording" } })}>{s.recording ? "Hold to stop recording" : "Hold to record"}</Hold>
        <Hold disabled={!can} onHeld={() => void work({ system: "stream", act: { obs: s.live ? "end_stream" : "start_stream" } })}>{s.live ? "Hold to end the stream" : "Hold to go live"}</Hold>
      </div>
    )}</Panel>
  );
}

export function CamerasPanel({ view }: { view: View }) {
  // A second press, or one just after Go has cut, would put the old picture back.
  const [held, hold] = useState(false);
  const liveNow = view.gear.switcher?.data.live;
  useEffect(() => {
    hold(true);
    const t = setTimeout(() => hold(false), 700);
    return () => clearTimeout(t);
  }, [liveNow]);
  const r = view.gear.switcher;
  const canMove = view.booth.control.includes("cameras");
  if (!r && !view.gear.cameras && !view.gear.stream) return null;
  return (
    <section className="gear" aria-label="Cameras and stream">
      {r && <Panel view={view} system="switcher" reading={r}>{(s, can) => {
        const name = (id: number) => s.sources[id]?.name ?? "Nothing";
        const over = Object.entries(s.over);
        const keys = Object.entries(s.keys);
        return (
          <>
            {s.black && <div className="strip act"><Icon name="warn" size={15} /><span className="grow">The stream is faded to black.</span><button type="button" className="btn main" disabled={!can} onClick={() => press({ atem: "fade_to_black" })}>Bring the picture back</button></div>}
            <div className={`sources${view.gear.pictures ? " seen" : ""}`}>{pickable(s.sources).map((x) => <button key={x.id} type="button" className={`source${x.id === s.live ? " live" : x.id === s.next ? " next" : ""}`} disabled={!can} onClick={() => press({ atem: "next", source: x.id })}>{pictureOf(view, x.id) && <LivePicture source={pictureOf(view, x.id)!} label={x.name} />}<b className="clip">{x.name}</b><span className="label">{x.id === s.live ? "Live" : x.id === s.next ? "Next" : ""}</span></button>)}</div>
            <div className="row under"><span className="grow">Live <b>{name(s.live)}</b>, next <b>{name(s.next)}</b></span>
              <button type="button" className="btn big" disabled={!can || s.fading !== null} onClick={() => press({ atem: "fade", frames: null })}>{s.fading !== null ? `Fading ${Math.round(s.fading * 100)}%` : "Fade"}</button><button type="button" className="btn big main" style={{ minWidth: 120 }} disabled={!can || held || s.fading !== null} onClick={() => { hold(true); setTimeout(() => hold(false), 700); void press({ atem: "cut" }); }}>Cut</button></div>
            {(over.length > 0 || keys.length > 0 || Object.keys(s.macros).length > 0 || Object.keys(s.stills).length > 0) && <div className="row under wrap">
              {over.map(([k, on]) => <button key={`o${k}`} type="button" className={`btn${on ? " on" : ""}`} aria-pressed={on} disabled={!can} onClick={() => press({ atem: "fade_over", key: Number(k), on: !on })}>Overlay {Number(k) + 1}{on ? ", on" : ""}</button>)}
              {keys.map(([k, on]) => <button key={`k${k}`} type="button" className={`btn${on ? " on" : ""}`} aria-pressed={on} disabled={!can} onClick={() => press({ atem: "key", key: Number(k), on: !on })}>Key {Number(k) + 1}{on ? ", on" : ""}</button>)}
              {Object.entries(s.macros).map(([i, n]) => <button key={`m${i}`} type="button" className={`btn${s.running === Number(i) ? " on" : ""}`} disabled={!can} onClick={() => press(s.running === Number(i) ? { atem: "stop_macro" } : { atem: "macro", index: Number(i) })}>{s.running === Number(i) ? `Stop ${n}` : n}</button>)}
              {Object.entries(s.players).map(([p, still]) => <label key={`p${p}`} className="row"><span className="soft">Still {Number(p) + 1}</span><select style={{ width: 170 }} disabled={!can} value={still} onChange={(e) => press({ atem: "still", player: Number(p), still: Number(e.target.value) })}>{!s.stills[still] && <option value={still}>Empty</option>}{Object.entries(s.stills).map(([i, n]) => <option key={i} value={i}>{n}</option>)}</select></label>)}
              {s.recording !== null && <Hold disabled={!can} onHeld={() => void press({ atem: "record", on: !s.recording })}>{s.recording ? "Hold to stop ATEM recording" : "Hold to record on the ATEM"}</Hold>}
            </div>}
          </>
        );
      }}</Panel>}
      <StreamRow view={view} />
      {view.gear.cameras && <>{!canMove && <div className="strip"><Icon name="lock" size={15} /><span className="soft">Watch only. The Tech Lead can allow control of the PTZ cameras in Gear.</span></div>}<div className="cams">{view.gear.cameras.map((c, i) => <Camera key={`${c.name}${i}`} view={view} at={i} can={canMove} />)}</div></>}
    </section>
  );
}
