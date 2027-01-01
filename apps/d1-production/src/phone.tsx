// The page a photographer or the online host opens, on a phone or a laptop.
// The computer that runs the clock serves it over the production network. It
// is sent shots and times only.

import "@fontsource-variable/geist";
import { StrictMode, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Icon, type IconName } from "./icons.tsx";
import { tidy } from "./lib/kinds.ts";
import { clock, minutes } from "./lib/time.ts";
import type { Command, PhoneItem, PhoneView } from "./lib/types.ts";
import "./styles.css";
import "./phone.css";

type FromClock =
  | { t: "hello" }
  | { t: "beat"; now: number }
  | { t: "wait"; number: string }
  | { t: "phone_in"; pass: string }
  | { t: "phone_state"; view: PhoneView; now: number }
  | { t: "done"; id: number; error: string | null }
  | { t: "no"; why: string };

const KEY = "d1p-phone";
interface Saved { name: string; pass: string; host?: boolean; view: PhoneView | null }
const read = (): Saved | null => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "null") as Saved | null;
  } catch {
    return null;
  }
};
const write = (s: Saved | null) => {
  try {
    if (s) localStorage.setItem(KEY, JSON.stringify(s));
    else localStorage.removeItem(KEY);
  } catch {
    // Private browsing: the phone just has to ask again next time.
  }
};

function useClock() {
  const first = useRef(read());
  const [name, setName] = useState(first.current?.name ?? "");
  const [host, setHost] = useState(first.current?.host ?? new URLSearchParams(location.search).has("host"));
  const [asking, setAsking] = useState(!!first.current);
  const [number, setNumber] = useState<string | null>(null);
  // The last thing we were told survives a reload: "No photos" must not
  // disappear because the page did.
  const [view, setView] = useState<PhoneView | null>(first.current?.view ?? null);
  const [told, setTold] = useState(0);
  const [up, setUp] = useState(false);
  const [why, setWhy] = useState<string | null>(null);
  const ws = useRef<WebSocket | null>(null);
  const pass = useRef(first.current?.pass ?? null);

  useEffect(() => {
    if (!asking) return;
    let stop = false;
    let quiet = 0;
    let again = 0;
    let tries = 0;
    let others = first.current?.view?.others ?? [];
    const connect = () => {
      // Every other try goes to another booth computer, in case one took over.
      const k = tries++;
      const where = pass.current && others.length && k % 2 === 1 ? others[((k - 1) / 2) % others.length]! : location.host;
      const s = new WebSocket(`ws://${where}/ws`);
      ws.current = s;
      const listen = () => {
        clearTimeout(quiet);
        // Say so at once: a browser can take a long time to admit a dead link is closed.
        quiet = window.setTimeout(() => { setUp(false); s.close(); }, 5000);
      };
      listen();
      const beat = window.setInterval(() => s.readyState === WebSocket.OPEN && s.send('{"t":"beat"}'), 2000);
      s.onmessage = (e) => {
        listen();
        const m = JSON.parse(e.data as string) as FromClock;
        if (m.t === "hello") s.send(JSON.stringify({ t: "phone", name, pass: pass.current, host }));
        else if (m.t === "wait") setNumber(m.number);
        else if (m.t === "phone_in") {
          pass.current = m.pass;
          setNumber(null);
        } else if (m.t === "phone_state") {
          others = m.view.others;
          setView(m.view);
          setTold(Date.now());
          setUp(true);
          if (pass.current) write({ name, pass: pass.current, host, view: m.view });
        } else if (m.t === "no") {
          stop = true;
          pass.current = null;
          write(null);
          setWhy(m.why);
          setNumber(null);
          setView(null);
          setAsking(false);
        }
      };
      s.onclose = () => {
        clearTimeout(quiet);
        clearInterval(beat);
        setUp(false);
        setNumber(null);
        if (!stop) again = window.setTimeout(connect, 1200);
      };
    };
    connect();
    return () => {
      stop = true;
      clearTimeout(again);
      clearTimeout(quiet);
      ws.current?.close();
    };
  }, [asking]); // eslint-disable-line react-hooks/exhaustive-deps

  const act = (cmd: Command) => ws.current?.readyState === WebSocket.OPEN && ws.current.send(JSON.stringify({ t: "do", id: Date.now(), cmd }));
  const ask = () => {
    setWhy(null);
    setAsking(true);
  };
  return { name, setName, host, setHost, asking, number, view, told, up, why, act, ask };
}

/** What the online host needs to talk people through the service. */
function Host({ c, v, t }: { c: ReturnType<typeof useClock>; v: PhoneView; t: number }) {
  const [text, setText] = useState("");
  const left = v.left_ms === null ? null : (v.left_ms - (v.paused || !c.told ? 0 : t - c.told)) / 1000;
  return (
    <div className="ph host">
      {!c.up && <div className="strip act" style={{ borderRadius: 10 }} role="alert"><Icon name="warn" /><span>This page lost the booth. What you see may be old.</span></div>}
      {v.stream === false && v.phase === "running" && <div className="strip soon" style={{ borderRadius: 10 }}><Icon name="warn" /><span>The stream isn't live.</span></div>}
      {v.call && <div className="call" style={{ borderRadius: 10 }}><b className="name">{v.call.text}</b></div>}
      <div className="row"><div className="col grow" style={{ gap: 2 }}><span className="label">{v.phase === "ended" ? "Finished" : v.now ? "Now" : "Not started yet"}</span><h1>{v.now ? tidy(v.now.name).name : ""}</h1></div>{left !== null && <span className={`clock num ${left < 0 ? "soon" : ""}`}>{minutes(Math.abs(left))}</span>}</div>
      <div className="col" style={{ gap: 6 }}>{[v.next, ...v.later].map((i, n) => i && <div key={i.id} className="item" style={{ minHeight: 44 }}><span className="t num">{clock(i.planned_ms)}</span><span className={`grow clip ${n ? "" : "strong"}`}>{tidy(i.name).name}</span><span className="dim num">{i.seconds ? minutes(i.seconds) : ""}</span></div>)}</div>
      <div className="col" style={{ gap: 4 }}><span className="label">Messages</span>{v.messages.slice(-8).map((m) => <div key={m.id}><span className="dim num">{clock(m.at_ms)}</span> <b>{m.who || "Booth"}</b> {m.text}</div>)}</div>
      <form className="row ask" onSubmit={(e) => { e.preventDefault(); if (text.trim() && c.act({ do: "say", station: "photography", text }) !== false) setText(""); }}><input value={text} maxLength={280} onChange={(e) => setText(e.target.value)} placeholder="Tell the booth" aria-label="Tell the booth" /><button type="submit" className="btn main" disabled={!text.trim() || !c.up}>Send</button></form>
    </div>
  );
}

const Shot = ({ i }: { i: PhoneItem }) => <>{i.no_photos ? "No photos" : i.shot || "Your choice"}</>;

function Phone() {
  const c = useClock();
  const [tab, setTab] = useState<"now" | "shots" | "chat">("now");
  const [text, setText] = useState("");
  const [peek, setPeek] = useState(false);
  const [t, tick] = useState(() => Date.now());
  useEffect(() => {
    const i = setInterval(() => tick(Date.now()), 500);
    return () => clearInterval(i);
  }, []);
  const v = c.view;
  const stopped = !!v?.no_photos;
  useEffect(() => setPeek(false), [stopped]);

  if (!v)
    return (
      <div className="ph">
        <h1>Join the booth</h1>
        {c.why && <span className="soon">{c.why}</span>}
        {c.number ? (
          <><span className="soft">Now wait for a yes.</span><div className="number"><span className="soft">Read this number to the Tech Lead</span><b className="num">{c.number}</b></div><div className="item" style={{ minHeight: 52 }}><Icon name="wait" /><span className="strong">Waiting for the Tech Lead</span></div></>
        ) : c.asking ? <span className="soft">Looking for the booth. Check this phone is on the production network, not the guest Wi-Fi.</span> : (
          <form className="col" style={{ gap: 12 }} onSubmit={(e) => { e.preventDefault(); if (c.name.trim()) c.ask(); }}>
            <div className="seg" role="group" aria-label="What you are doing">{([[false, "Taking photos"], [true, "Hosting online"]] as const).map(([h, words]) => <button key={words} type="button" className="grow" aria-pressed={c.host === h} onClick={() => c.setHost(h)}>{words}</button>)}</div>
            <span className="soft">The Tech Lead says yes to each person. On a phone, turn Auto-Lock off first, so the screen stays on.</span>
            <input value={c.name} maxLength={30} onChange={(e) => c.setName(e.target.value)} placeholder="Your first name" aria-label="Your first name" autoComplete="given-name" />
            <button type="submit" className="btn main" disabled={!c.name.trim()}>Ask to join</button>
          </form>
        )}
      </div>
    );

  if (v.host) return <Host c={c} v={v} t={t} />;

  if (stopped && !peek)
    return (
      <div className="nope" role="alert">
        <Icon name="nophotos" size={64} /><h1>No photos</h1>
        {c.up ? <span>{v.held ? "Camera down, please. The Tech Lead will say when." : "Camera down, please. This clears by itself."}</span> : <span>Still in place. This phone lost the booth. Look at the booth before you shoot.</span>}
        {c.up && v.next && !v.next.no_photos && <span>Next: {v.next.name}</span>}
        {c.up && v.call && !v.call.seen.includes("photography") && <span className="name" style={{ color: "var(--text)" }}>{v.call.text}</span>}
        {c.up && <button type="button" className="btn" onClick={() => setPeek(true)}>Messages</button>}
      </div>
    );

  const left = v.left_ms === null ? null : (v.left_ms - (v.paused || !c.told ? 0 : t - c.told)) / 1000;
  const tabs: [typeof tab, string, IconName][] = [["now", "Now", "photography"], ["shots", "Shots", "list"], ["chat", "Chat", "chat"]];
  const at = stopped ? "chat" : tab;
  return (
    <div className="ph">
      {!c.up && <div className="strip act" style={{ borderRadius: 10 }} role="alert"><Icon name="warn" className="act" /><span>This phone lost the booth. What you see may be old.</span></div>}
      {v.call && !v.call.seen.includes("photography") && <div className="call" role="alert" style={{ borderRadius: 10 }}><b className="cue">{v.call.text}</b><button type="button" className="btn" onClick={() => c.act({ do: "seen_call", station: "photography", call_id: v.call!.id })}>Got it</button></div>}
      {at === "now" && (
        <>
          {v.now ? <div className="item" style={{ minHeight: 48 }}><span className="tag now">NOW</span><span className="grow strong clip">{v.now.name}</span>{left !== null && <span className={`num name ${left < 0 ? "soon" : ""}`}>{minutes(Math.abs(left))}</span>}</div>
            : <h1>{v.phase === "ended" ? "Service finished" : "Not started yet"}</h1>}
          {v.now && <><span className="soft strong">Shoot now</span><div className="shot"><Shot i={v.now} /></div></>}
          <span className="grow" />
          {v.next && <div className="item" style={{ minHeight: 56 }}><span className="col grow" style={{ gap: 0 }}><span className="soft small">Next, {clock(v.next.planned_ms)}, {v.next.name}</span><span className="strong"><Shot i={v.next} /></span></span></div>}
          {v.next && <button type="button" className={`btn ${v.ready === "yes" ? "" : "main"}`} disabled={!c.up} onClick={() => c.act({ do: "ready", station: "photography", state: v.ready === "yes" ? null : "yes", item_id: v.next!.id })}>{v.ready === "yes" ? <><Icon name="tick" className="fine" />You said ready</> : "I'm ready"}</button>}
        </>
      )}
      {at === "shots" && [v.now, v.next, ...v.later].map((i) => i && (
        <div key={i.id} className={`item${i.id === v.now?.id ? " now" : ""}`} style={{ minHeight: 54 }}><span className="t num">{clock(i.planned_ms)}</span><span className="col grow" style={{ gap: 0 }}><span className="strong"><Shot i={i} /></span><span className="small soft">{i.name}</span></span>{i.no_photos && <Icon name="nophotos" />}</div>
      ))}
      {at === "chat" && (
        <>
          {stopped && <button type="button" className="btn" onClick={() => setPeek(false)}><Icon name="nophotos" />Back to No photos</button>}
          {v.messages.map((m) => <div key={m.id} className={`msg${m.from ? "" : " app"}`}><div className="row small"><span className="strong grow clip">{m.who || "Booth"}</span><span className="soft num">{clock(m.at_ms)}</span></div>{m.text}</div>)}
          {v.messages.length === 0 && <span className="soft">No messages yet.</span>}
          <form className="row" onSubmit={(e) => { e.preventDefault(); if (text.trim() && c.act({ do: "say", station: "photography", text }) !== false) setText(""); }}>
            <input value={text} maxLength={280} onChange={(e) => setText(e.target.value)} placeholder="Message everyone" aria-label="Message everyone" /><button type="submit" className="btn solid" disabled={!text.trim() || !c.up}>Send</button>
          </form>
        </>
      )}
      <div className="foot" role="navigation">{tabs.map(([id, label, icon]) => <button key={id} type="button" aria-current={at === id ? "page" : undefined} onClick={() => setTab(id)}><Icon name={icon} size={20} />{label}</button>)}</div>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<StrictMode><Phone /></StrictMode>);
