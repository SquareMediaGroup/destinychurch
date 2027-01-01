// Setup, on the computer that runs the clock.

import { QRCodeSVG } from "qrcode.react";
import { useState } from "react";
import { Icon, StationIcon } from "../icons.tsx";
import { act, ask, openPlan } from "../lib/bridge.ts";
import { clock, minutes } from "../lib/time.ts";
import type { View } from "../lib/types.ts";
import { Hold, State, stationName } from "../parts.tsx";

function ChurchSuite({ view }: { view: View }) {
  const s = view.source;
  const [id, setId] = useState("");
  const [secret, setSecret] = useState("");
  const [busy, setBusy] = useState(false);
  const [changing, setChanging] = useState(false);
  const [link, setLink] = useState("");
  const open = async (l: string) => { setBusy(true); if (await openPlan(l)) setLink(""); setBusy(false); };
  const running = view.booth.at.phase === "running";
  const plan = view.booth.plan;
  return (
    <section className="panel">
      <header><Icon name="link" /><h2>The plan, from ChurchSuite</h2>{s.reading ? <State icon="wait">Reading</State> : s.problem ? <State tone="act" icon="cross">Problem</State> : s.connected && <State tone="fine" icon="tick">Connected</State>}</header>
      <div className="in">
        {s.problem && <span className="act">{s.problem}</span>}
        {s.rota_problem && <span className="soon">The plan is fine, but names from the rota are missing. {s.rota_problem}</span>}
        {!s.connected && !changing && (
          <>
            {plan && <span><b>{plan.name}</b>, {plan.date.split("-").reverse().join("/")}, {plan.items.filter((i) => !i.cue).length} items. Read {clock(plan.read_ms)}.</span>}
            {plan && Object.keys(plan.people).length === 0 && <span className="soon">This plan doesn't list the tech team, so people type their name at their station.</span>}
            <form className="col" onSubmit={(e) => { e.preventDefault(); void open(link); }}>
              <label className="field">Plan link<input value={link} disabled={running || busy} onChange={(e) => setLink(e.target.value)} placeholder="https://destinytees.churchsuite.com/-/plans/..." spellCheck={false} autoComplete="off" /></label>
              <span className="soft small">In ChurchSuite, open the published plan, choose Go to plan page and copy its address. The page opens in a window here, and closes once the plan is read.</span>
              <div className="row"><button type="submit" className="btn main" disabled={running || busy || !link.trim()}>{busy ? "Opening it" : "Use this plan"}</button>{s.link && <button type="button" className="btn" disabled={running || busy} onClick={() => void open(s.link!)}>Check for changes</button>}</div>
            </form>
            {running && <span className="soft small">Locked while the service is running.</span>}
            <div><button type="button" className="tab" style={{ paddingLeft: 0 }} disabled={running} onClick={() => setChanging(true)}>Connect with API keys instead</button></div>
          </>
        )}
        {!s.connected && !changing ? null : s.connected && !changing ? (
          <>
            {plan && <span><b>{plan.name}</b>, {plan.items.filter((i) => !i.cue).length} items. Read {clock(plan.read_ms)}.</span>}
            {s.plans.length > 0 && <label className="field">Plan to run<select disabled={running} value={plan?.id ?? ""} onChange={(e) => ask({ ask: "choose_plan", id: Number(e.target.value) })}>{!s.plans.some((p) => p.id === plan?.id) && <option value={plan?.id ?? ""}>{plan?.name ?? "Choose a plan"}</option>}{s.plans.map((p) => <option key={p.id} value={p.id}>{p.date.split("-").reverse().join("/")} {p.time} {p.name}</option>)}</select></label>}
            <span className="soft small">{running ? "Locked while the service is running." : "Read again every 5 minutes until the service starts. Everyone is told if it changes."}</span>
            <div className="row"><button type="button" className="btn" disabled={running || s.reading} onClick={() => ask({ ask: "refresh_plan" })}>Read it again now</button><button type="button" className="btn" disabled={running} onClick={() => setChanging(true)}>Change the keys</button></div>
          </>
        ) : (
          <form className="col" onSubmit={async (e) => { e.preventDefault(); setBusy(true); if (await ask({ ask: "connect_churchsuite", id, secret })) { setId(""); setSecret(""); setChanging(false); } setBusy(false); }}>
            <span className="soft small">In ChurchSuite, go to Account, then OAuth Apps, and add one called D1 Production. Allow planning.read and rotas.read, add a secret, and paste both here. They stay on this computer.</span>
            <label className="field">Client Identifier<input value={id} onChange={(e) => setId(e.target.value)} autoComplete="off" spellCheck={false} /></label>
            <label className="field">Client Secret<input type="password" value={secret} onChange={(e) => setSecret(e.target.value)} autoComplete="off" /></label>
            <div className="row"><button type="submit" className="btn main" disabled={busy || !id.trim() || !secret.trim()}>{busy ? "Trying them" : "Connect"}</button>{changing && <button type="button" className="btn" onClick={() => setChanging(false)}>Cancel</button>}</div>
          </form>
        )}
      </div>
    </section>
  );
}

export function Setup({ view, t }: { view: View; t: number }) {
  const b = view.booth;
  const link = view.address ? `http://${view.address}/` : null;
  const left = view.code ? (view.code.until_ms - t) / 1000 : 0;
  return (
    <div className="scroll"><div className="page">
      <h1>Setup</h1>
      <div className="cols">
        <ChurchSuite view={view} />
        <section className="panel">
          <header><Icon name="lead" /><h2>This service</h2></header>
          <div className="in">
            <label className="switch"><input type="checkbox" checked={b.bsl} onChange={(e) => act({ do: "bsl", on: e.target.checked })} /><span><b>BSL interpreter today</b><br /><span className="soft small">Lights is reminded to keep their light on.</span></span></label>
            <span className="soft small">After a rehearsal, put the clock back to the start. Cues and messages stay.</span>
            <div><Hold disabled={b.at.phase === "before"} onHeld={() => void act({ do: "start_again" })}>Hold to start again</Hold></div>
          </div>
        </section>
        <section className="panel">
          <header><Icon name="screen" /><h2>Booth computers</h2></header>
          <div className="in">
            {view.code && left > 0 ? <><span className="code num">{view.code.code}</span><span className="soft">Type this on the new computer in the next {minutes(left)}. It works once.{view.address && <> If it can't find this computer, the address is <b style={{ color: "var(--text)" }}>{view.address}</b>.</>}</span></>
              : <><span className="soft small">Each computer needs a code once. After that it opens by itself.</span><div><button type="button" className="btn main" onClick={() => ask({ ask: "new_code" })}>Add a computer</button></div></>}
            {b.devices.filter((d) => !d.phone).map((d) => <div key={d.id} className="item">{d.station && <StationIcon station={d.station} />}<span className="grow clip"><b>{d.name}</b> <span className="soft">{[stationName(d.station), d.person].filter(Boolean).join(", ")}</span></span>{d.online ? <State tone="fine" icon="tick">Here</State> : <State icon="none">Off</State>}{d.online && d.id !== view.device && <Hold onHeld={() => void ask({ ask: "hand_over", device: d.id })}>Hold to give it Go</Hold>}</div>)}
          </div>
        </section>
        <section className="panel">
          <header><Icon name="phone" /><h2>Photographers' phones</h2></header>
          <div className="in">
            {link ? <><span className="soft small">With the phone on the production network, scan this or open {link} The guest Wi-Fi can't reach it.</span><div className="qr"><QRCodeSVG value={link} size={148} /></div></> : <span className="soon">This computer isn't on a private network, so phones can't reach it.</span>}
            {view.waiting.map((w) => <div key={w.number} className="item"><span className="grow"><b>{w.name}</b> <span className="num">{w.number}</span></span><button type="button" className="btn" onClick={() => ask({ ask: "answer_phone", number: w.number, yes: false })}>No</button><button type="button" className="btn main" onClick={() => ask({ ask: "answer_phone", number: w.number, yes: true })}>Yes</button></div>)}
            {view.phones.map(([id, name]) => <div key={id} className="item"><span className="grow strong">{name}</span>{b.devices.some((d) => d.id === id && d.online) ? <State tone="fine" icon="tick">Here</State> : <State icon="none">Away</State>}<button type="button" className="btn" onClick={() => ask({ ask: "remove_phone", id })}>Sign out</button></div>)}
          </div>
        </section>
        <section className="panel">
          <header><Icon name="lock" /><h2>This computer</h2></header>
          <div className="in"><span className="soft small">Takes this computer out of the booth and removes the plan, the names and the ChurchSuite keys from it. Every other computer then needs a new code.</span><div><Hold disabled={b.at.phase === "running"} onHeld={() => void ask({ ask: "leave" })}>Hold to forget this booth</Hold></div></div>
        </section>
      </div>
    </div></div>
  );
}
