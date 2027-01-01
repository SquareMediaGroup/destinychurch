// The GLD and the room's loudness, for the Sound station.

import { useEffect, useRef, useState } from "react";
import { act, work } from "../lib/bridge.ts";
import type { Channel, Desk, Part, View } from "../lib/types.ts";
import { Hold } from "../parts.tsx";
import { Panel, Seg } from "./shared.tsx";

export const USUAL_LIMIT = 98;
const COLOURS = ["#5c5c63", "#e0524d", "#4fb477", "#e3c04b", "#4b86d9", "#9a67d6", "#63c3e6", "#e8e8ea"];

/** Green, then amber within 3 of the limit, then red over it. Always with words. */
export function loudTone(average: number, limit: number): "fine" | "soon" | "act" {
  return average >= limit ? "act" : average >= limit - 3 ? "soon" : "fine";
}

export function LoudnessPanel({ view }: { view: View }) {
  const r = view.gear.loudness;
  const limit = view.booth.sound_limit ?? USUAL_LIMIT;
  const past = useRef<number[]>([]);
  const db = r?.up ? r.data.average : null;
  const latest = useRef(db);
  latest.current = db;
  const [, redraw] = useState(0);
  useEffect(() => {
    // One point every 5 seconds: the last 10 minutes.
    const i = setInterval(() => {
      if (latest.current === null) return;
      past.current = [...past.current.slice(-119), latest.current];
      redraw((n) => n + 1);
    }, 5000);
    return () => clearInterval(i);
  }, []);
  if (!r) return null;
  if (!r.up) return <div className="strip soon"><span>{r.problem ?? "Starting the measuring microphone."}</span></div>;
  if (!r.data.checked) return <div className="strip soon"><span>The measuring microphone works, but hasn't been lined up with a real meter yet. Do that once in Gear, and the level shows here.</span></div>;
  const tone = loudTone(r.data.average, limit);
  const low = limit - 40;
  const y = (v: number) => 36 - Math.min(36, Math.max(0, ((v - low) / 48) * 36));
  return (
    <div className="loud">
      <div className="row" style={{ alignItems: "baseline" }}><span className={`clock num ${tone}`}>{r.data.average}</span><span className="soft">dB over 10 seconds. {tone === "act" ? `Over the limit of ${limit}. Bring it down.` : tone === "soon" ? `Close to the limit of ${limit}.` : `The limit is ${limit}.`}</span></div>
      <svg viewBox="0 0 240 36" preserveAspectRatio="none" role="img" aria-label="The last 10 minutes"><line x1="0" x2="240" y1={y(limit)} y2={y(limit)} /><polyline points={past.current.map((v, i) => `${(120 - past.current.length + i) * 2},${y(v)}`).join(" ")} /></svg>
      <span className="soft num">Now {r.data.now}</span>
      {r.data.clipping && <span className="soon">The microphone's input is too hot, so this reads low. Turn its gain down and line it up again.</span>}
    </div>
  );
}

/** Steps in the order that finds it fastest. What the desk already tells us is ticked off for them. */
function NoSound({ view, n, c }: { view: View; n: number; c: Channel }) {
  const from = view.booth.patch[n];
  const steps: [string, boolean | null][] = [
    [c.muted === true ? "It is muted. Unmute it." : c.muted === false ? "It isn't muted." : "Is its mute light off?", c.muted === null ? null : !c.muted],
    [c.db === null ? "Is its fader up?" : c.db <= -40 ? `Its fader is down at ${c.db} dB. Bring it up.` : `Its fader is up, at ${c.db} dB.`, c.db === null ? null : c.db > -40],
    ["Is the group it belongs to up and unmuted?", null],
    ["Radio mic: is the pack or handheld on, unmuted and charged? Does the receiver show a signal?", null],
    [from ? `Is the cable firmly in ${from}?` : "Is the cable firmly in, at both ends?", null],
    ["Condenser mic or DI box: does its socket have 48 volts? See 48 volts above.", null],
    ["Swap the cable for one that works. Then swap the mic.", null],
    ["Still nothing? Use a spare channel and tell the Tech Lead.", null],
  ];
  return <ol className="steps">{steps.map(([words, ok]) => <li key={words} className={ok === true ? "dim" : ok === false ? "soon" : ""}>{words}</li>)}</ol>;
}

const PARTS: [Part, keyof Desk & ("inputs" | "dcas" | "mixes" | "fx_returns"), string][] = [["input", "inputs", "Channel"], ["dca", "dcas", "DCA"], ["mix", "mixes", "Mix"], ["fx_return", "fx_returns", "Effect"]];
const TABS = [["inputs", "Channels"], ["groups", "Groups and mixes"], ["scenes", "Scenes"], ["power", "48 volts"]] as const;

export function DeskPanel({ view }: { view: View }) {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("inputs");
  const [picked, pick] = useState<[Part, number] | null>(null);
  const [help, setHelp] = useState(false);
  const [scene, setScene] = useState({ number: "", name: "" });
  const r = view.gear.desk;
  if (!r) return null;
  const b = view.booth;
  const strips = (d: Desk, kinds: Part[]) => PARTS.filter(([p]) => kinds.includes(p)).flatMap(([part, key, word]) => Object.entries(d[key]).filter(([, c]) => c.name).map(([n, c]) => ({ part, n: Number(n), c, word })));
  return (
    <section className="gear" aria-label="GLD-80">
      <Panel view={view} system="desk" reading={r}>{(d, can) => {
        const shown = strips(d, tab === "inputs" ? ["input"] : ["dca", "mix", "fx_return"]);
        const on = picked ? strips(d, [picked[0]]).find((x) => x.n === picked[1]) : undefined;
        return (
          <>
            <header><Seg of={TABS} now={tab} pick={(x) => { setTab(x); pick(null); }} /><span className="grow" />{d.scene !== null && <span className="soft">Scene {d.scene}{b.scenes[d.scene] ? `, ${b.scenes[d.scene]}` : ""}</span>}</header>
            {(tab === "inputs" || tab === "groups") && <>
              <div className="strips">{shown.map(({ part, n, c, word }) => <button key={`${part}${n}`} type="button" className={`chan${c.muted ? " muted" : ""}`} aria-pressed={on?.part === part && on.n === n} onClick={() => { pick(on?.part === part && on.n === n ? null : [part, n]); setHelp(false); }} title={b.patch[n] && part === "input" ? b.patch[n] : undefined}>
                <i style={{ background: COLOURS[c.colour] }} /><span className="label dim">{part === "input" ? n : `${word} ${n}`}</span><b className="clip">{c.name}</b><span className="num">{c.muted === null && c.db === null ? <span className="dim">Not moved yet</span> : <>{c.muted && <span className="act">Muted </span>}{c.db === null ? "" : c.db <= -54 ? "Down" : `${c.db} dB`}</>}</span>
              </button>)}{shown.length === 0 && <span className="dim">Nothing named here on the desk.</span>}</div>
              {on && <div className="under col">
                <div className="row"><b className="name grow clip">{on.c.name}</b>
                  <button type="button" className="btn big" disabled={!can} onClick={() => work({ system: "desk", act: { gld: "mute", part: on.part, number: on.n, on: !on.c.muted } })}>{on.c.muted ? "Unmute" : "Mute"}</button>
                  {[-3, -1, 1].map((by) => <button key={by} type="button" className="btn big" disabled={!can || on.c.db === null || (by > 0 && on.c.db >= 0)} onClick={() => work({ system: "desk", act: { gld: "fader", part: on.part, number: on.n, db: on.c.db! + by } })}>{by > 0 ? `+${by}` : `−${-by}`} dB</button>)}
                  {on.part === "input" && <button type="button" className={`btn big${help ? " on" : ""}`} onClick={() => setHelp(!help)}>No sound?</button>}</div>
                {on.c.db === null && <span className="soft">The desk only says where a fader or mute is once it moves. Move it there once to see it here.</span>}
                {on.part === "input" && <Patch key={on.n} n={on.n} was={b.patch[on.n] ?? ""} />}
                {help && on.part === "input" && <NoSound view={view} n={on.n} c={on.c} />}
              </div>}
            </>}
            {tab === "scenes" && <div className="body"><span className="soft">A scene can change the whole desk at once. Use them before or between services.</span>
              {Object.entries(b.scenes).map(([n, name]) => <div key={n} className="row"><span className="num dim" style={{ width: 34 }}>{n}</span><span className="grow">{name}{d.scene === Number(n) && <span className="fine"> Last used</span>}</span><Hold disabled={!can} onHeld={() => void work({ system: "desk", act: { gld: "scene", number: Number(n) } })}>Hold to recall</Hold><button type="button" className="btn bare" onClick={() => act({ do: "scene", number: Number(n), name: "" })}>Remove</button></div>)}
              <form className="row" onSubmit={(e) => { e.preventDefault(); void act({ do: "scene", number: Number(scene.number), name: scene.name }).then((ok) => ok && setScene({ number: "", name: "" })); }}><input style={{ width: 90 }} inputMode="numeric" value={scene.number} onChange={(e) => setScene({ ...scene, number: e.target.value.replace(/\D/g, "") })} placeholder="Number" aria-label="Scene number" /><input value={scene.name} onChange={(e) => setScene({ ...scene, name: e.target.value })} placeholder="What it is for" aria-label="What it is for" /><button type="submit" className="btn" disabled={!scene.number || !scene.name.trim()}>Add</button></form></div>}
            {tab === "power" && <div className="body"><span className="soft">Shown only. Switch 48 volts on the desk, with the channel muted: it bangs through the speakers.</span>
              <div className="strips" style={{ padding: 0 }}>{Object.entries(d.sockets).map(([n, s]) => <div key={n} className="chan"><b>{s.name}</b><span className={s.phantom ? "soon" : "dim"}>{s.phantom === null ? "Asking" : s.phantom ? "48 V on" : "Off"}{s.pad ? ", pad on" : ""}</span></div>)}</div></div>}
          </>
        );
      }}</Panel>
    </section>
  );
}

function Patch({ n, was }: { n: number; was: string }) {
  const [from, set] = useState(was);
  return <form className="row" onSubmit={(e) => { e.preventDefault(); void act({ do: "patch", channel: n, from }); }}><span className="soft">Comes from</span><input className="grow" value={from} maxLength={80} onChange={(e) => set(e.target.value)} placeholder="Such as: snake 7, pulpit mic" aria-label="Where this channel comes from" />{from !== was && <button type="submit" className="btn main">Save</button>}</form>;
}
