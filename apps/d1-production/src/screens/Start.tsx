// First run, and choosing a station.

import { useState } from "react";
import { Icon, StationIcon } from "../icons.tsx";
import { ask, inApp, onMac } from "../lib/bridge.ts";
import { STATION_NAME, type Station, type View } from "../lib/types.ts";
import { Hold, State } from "../parts.tsx";

const Strip = () => (inApp && onMac ? <div data-tauri-drag-region style={{ height: 30, flex: "none" }} /> : null);

/** A computer that isn't in a booth yet. */
export function FirstRun({ view }: { view: View }) {
  const [joining, setJoining] = useState(false);
  const [address, setAddress] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const to = address || (view.found.length === 1 ? view.found[0]!.address : "");
  return (
    <div className="frame"><Strip /><div className="scroll"><div className="page" style={{ maxWidth: 860 }}>
      <h1>{joining ? "Join the booth" : "Set up this computer"}</h1>
      {!joining ? (
        <div className="stations" style={{ gridTemplateColumns: "1fr 1fr" }}>
          <button type="button" className="station" onClick={() => ask({ ask: "start_booth" })}><div className="row"><StationIcon station="lead" size={20} /><h2>Tech Lead</h2></div>This computer runs the clock and has Go. Set this one up first, and only one.</button>
          <button type="button" className="station" onClick={() => setJoining(true)}><div className="row"><Icon name="link" size={20} /><h2>Any other station</h2></div>Sound, Screen, Cameras or Lights. You need a code from the Tech Lead's computer.</button>
        </div>
      ) : (
        <form className="col" style={{ gap: 14, maxWidth: 440 }} onSubmit={async (e) => { e.preventDefault(); setBusy(true); await ask({ ask: "join", address: to, code }); setBusy(false); }}>
          <span className="soft">On the Tech Lead's computer, open Setup and press Add a computer.</span>
          {view.found.map((f) => <button key={f.address} type="button" className={`item${to === f.address ? " picked" : ""}`} aria-pressed={to === f.address} onClick={() => setAddress(f.address)}><Icon name="screen" /><span className="grow strong">{f.name}</span><State tone="fine" icon="tick">Found</State></button>)}
          {view.found.length === 0 && <State icon="wait">Looking for the Tech Lead's computer</State>}
          <label className="field">{view.found.length ? "Or type its address" : "Its address, if it isn't found"}<input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="192.168.1.20" spellCheck={false} /></label>
          <label className="field">Setup code<input value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" maxLength={7} autoFocus /></label>
          <div className="row"><button type="submit" className="btn main big" disabled={busy || !to || code.replace(/\D/g, "").length !== 6}>{busy ? "Joining" : "Join"}</button><button type="button" className="btn big" onClick={() => setJoining(false)}>Back</button></div>
        </form>
      )}
    </div></div></div>
  );
}

const WHAT: Record<Station, string> = {
  lead: "Runs the service. The only one with Go, Pause and Jump.",
  sound: "What to mute, what to turn on, and who has a mic.",
  screen: "Slides and timers. Takes over the clock if the Tech Lead's computer stops.",
  cameras: "The stream and the shots.",
  lights: "Which look is next, and the BSL light.",
  photography: "Opens on a phone. Scan the code on the Tech Lead's Setup page.",
};

export function ChooseStation({ view, close }: { view: View; close: () => void }) {
  const clock = view.role === "clock";
  const [station, setStation] = useState<Station | null>(view.station);
  const [person, setPerson] = useState(view.person);
  const names = (station && view.booth.plan?.people[station]) || [];
  const can = (s: Station) => s !== "photography" && (s === "lead" ? clock : !clock || view.station === "screen" || s === "screen");
  const open = async () => {
    if (station && (await ask({ ask: "set_me", station, person }))) close();
  };
  return (
    <div className="frame"><Strip /><div className="scroll"><div className="page">
      <div className="col" style={{ gap: 5 }}><h1>Who is on this computer?</h1><span className="soft">{view.computer}. {clock ? "This computer runs the clock." : "The Tech Lead's computer runs the clock."}</span></div>
      <div className="stations">
        {(Object.keys(WHAT) as Station[]).map((s) => (
          <button key={s} type="button" className="station" aria-pressed={station === s} disabled={!can(s)} onClick={() => { setStation(s); setPerson(view.booth.plan?.people[s]?.[0] ?? ""); }}>
            <div className="row"><StationIcon station={s} size={20} /><h2 className="grow">{STATION_NAME[s]}</h2><span className="soft small clip">{view.booth.plan?.people[s]?.join(", ")}</span></div>{WHAT[s]}
          </button>
        ))}
      </div>
      <form className="row" style={{ flexWrap: "wrap", gap: 12 }} onSubmit={(e) => { e.preventDefault(); void open(); }}>
        {names.map((n) => <button key={n} type="button" className={`btn${person === n ? " on" : ""}`} aria-pressed={person === n} onClick={() => setPerson(n)}>{n}</button>)}
        <input style={{ width: 220 }} value={person} maxLength={40} onChange={(e) => setPerson(e.target.value)} placeholder="First name" aria-label="First name" />
        <button type="submit" className="btn main big" disabled={!station}>{station ? `Open ${STATION_NAME[station]}` : "Pick a station"}</button>
        <span className="grow" />
        {!clock && <Hold onHeld={() => void ask({ ask: "leave" })}>Hold to forget this booth</Hold>}
      </form>
    </div></div></div>
  );
}
