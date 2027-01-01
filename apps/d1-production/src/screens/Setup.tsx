// Setup, on the computer that runs the clock.

import { QRCodeSVG } from "qrcode.react";
import { useState } from "react";
import { StationIcon } from "../icons.tsx";
import { act, ask, openPlan } from "../lib/bridge.ts";
import { clock, minutes, ukDate } from "../lib/time.ts";
import type { View } from "../lib/types.ts";
import { Hold, State, stationName } from "../parts.tsx";

function Plan({ view }: { view: View }) {
  const s = view.source;
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const plan = view.booth.plan;
  const open = async (l: string) => {
    setBusy(true);
    if (await openPlan(l)) setLink("");
    setBusy(false);
  };
  return (
    <>
      {plan && <span><b>{plan.name}</b>, {ukDate(plan.date)}, {plan.items.filter((i) => !i.cue).length} items. Read {clock(plan.read_ms)}.</span>}
      {view.booth.at.phase === "running" && !view.booth.rehearsal ? <span className="soft">Locked while the service is running.</span> : (
        <form className="col" onSubmit={(e) => { e.preventDefault(); void open(link); }}>
          {plan && Object.keys(plan.people).length === 0 && <span className="soft">This plan doesn't list the tech team, so people type their name at their station.</span>}
          <input value={link} disabled={busy} onChange={(e) => setLink(e.target.value)} placeholder="Paste the plan's ChurchSuite link" aria-label="Plan link" spellCheck={false} autoComplete="off" />
          <div className="row"><button type="submit" className="btn main" disabled={busy || !link.trim()}>{busy ? "Opening it" : "Use this plan"}</button>{s.link && plan && <button type="button" className="btn" disabled={busy} onClick={() => void open(s.link!)}>Check for changes</button>}</div>
          {!plan && <span className="soft">In ChurchSuite, open the published plan, choose Go to plan page and copy its address.</span>}
        </form>
      )}
    </>
  );
}

export function Setup({ view, t }: { view: View; t: number }) {
  const b = view.booth;
  const link = view.address ? `http://${view.address}/` : null;
  const left = view.code ? (view.code.until_ms - t) / 1000 : 0;
  const running = b.at.phase === "running";
  return (
    <div className="scroll"><div className="page" style={{ gap: 0, margin: "0 auto" }}>
      <section className="group"><h2>Plan</h2><div className="col"><Plan view={view} /></div></section>
      <section className="group"><h2>This service</h2><div className="col">
        <label className="switch"><input type="checkbox" checked={b.bsl} onChange={(e) => act({ do: "bsl", on: e.target.checked })} /><span>BSL interpreter today. <span className="soft">Lights is reminded to keep their light on.</span></span></label>
        {b.at.phase === "ended" && <div className="row"><Hold onHeld={() => void act({ do: "start_again" })}>Hold to run it again</Hold><span className="soft">Cues and messages stay.</span></div>}
        {running && <div className="row"><Hold onHeld={() => void act({ do: "start_again" })}>Hold to stop and start again</Hold><span className="soft">Puts the clock back to the beginning.</span></div>}
      </div></section>
      <section className="group"><h2>Computers</h2><div className="col">
        {view.code && left > 0 ? <><span className="code num">{view.code.code}</span><span className="soft">Type this on the new computer in the next {minutes(left)}. It works once.{view.address && <> If it can't find this computer, the address is <b style={{ color: "var(--text)" }}>{view.address}</b>.</>}</span></>
          : <div className="row"><button type="button" className="btn" onClick={() => ask({ ask: "new_code" })}>Add a computer</button><span className="soft">Each one needs a code once.</span></div>}
        {b.devices.filter((d) => !d.phone).map((d) => <div key={d.id} className="row" style={{ minHeight: 30 }}>{d.station && <StationIcon station={d.station} size={15} />}<span className="grow clip">{d.name} <span className="soft">{[stationName(d.station), d.person].filter(Boolean).join(", ")}</span></span>{d.online ? <State tone="fine" icon="tick">Here</State> : <State icon="none">Off</State>}{d.online && d.id !== view.device && <Hold onHeld={() => void ask({ ask: "hand_over", device: d.id })}>Hold to give it Go</Hold>}</div>)}
      </div></section>
      <section className="group"><h2>Phones</h2><div className="col">
        {link ? <><div className="qr"><QRCodeSVG value={link} size={132} /></div><span className="soft">On the production network, scan this or open {link} The guest Wi-Fi can't reach it.</span></> : <span className="soon">This computer isn't on a private network, so phones can't reach it.</span>}
        {view.phones.map(([id, name]) => <div key={id} className="row" style={{ minHeight: 30 }}><span className="grow">{name}</span>{b.devices.some((d) => d.id === id && d.online) ? <State tone="fine" icon="tick">Here</State> : <State icon="none">Away</State>}<button type="button" className="btn" onClick={() => ask({ ask: "remove_phone", id })}>Sign out</button></div>)}
      </div></section>
      {!running && <section className="group"><h2>This computer</h2><div className="col"><span className="soft">Takes it out of the booth and removes the plan and the names. Every other computer then needs a new code.</span><div><Hold onHeld={() => void ask({ ask: "leave" })}>Hold to forget this booth</Hold></div></div></section>}
    </div></div>
  );
}
