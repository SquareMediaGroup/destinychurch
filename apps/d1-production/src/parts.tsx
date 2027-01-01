// Pieces every screen shares.

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon, StationIcon, type IconName } from "./icons.tsx";
import { act, inApp, onMac } from "./lib/bridge.ts";
import { clock, clockSeconds, cueFor, lateWords, minutes, type Now } from "./lib/time.ts";
import { STATION_NAME, TEAMS, type Booth, type Item, type Station, type View } from "./lib/types.ts";

export const MOD = onMac ? "Cmd" : "Ctrl";
export const stationName = (s: Station | null) => (s ? STATION_NAME[s] : "No station yet");

export function State({ tone, icon, children }: { tone?: "fine" | "soon" | "act"; icon: IconName; children: ReactNode }) {
  return <span className={`state ${tone ?? "soft"}`}><Icon name={icon} size={16} />{children}</span>;
}

/** For anything that hurts if pressed by mistake: hold it for a second. */
export function Hold({ onHeld, children, disabled }: { onHeld: () => void; children: ReactNode; disabled?: boolean }) {
  const [held, set] = useState(false);
  const timer = useRef(0);
  const start = () => {
    if (disabled || held) return;
    set(true);
    timer.current = window.setTimeout(() => {
      set(false);
      onHeld();
    }, 1000);
  };
  const stop = () => {
    clearTimeout(timer.current);
    set(false);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <button type="button" className={`btn hold${held ? " held" : ""}`} disabled={disabled} onPointerDown={start} onPointerUp={stop} onPointerLeave={stop} onBlur={stop}
      onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); start(); } }} onKeyUp={stop}>
      <i /><span>{children}</span>
    </button>
  );
}

/** Keys work anywhere except while typing. Keys are "mod+enter", "r" and so on. */
export function useKeys(keys: Record<string, (() => void) | undefined>) {
  const now = useRef(keys);
  now.current = keys;
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && e.target.matches("input, select, textarea");
      const mod = e.metaKey || e.ctrlKey;
      if (e.repeat || e.altKey || (typing && !(mod && e.key === "Enter"))) return;
      const f = now.current[`${mod ? "mod+" : ""}${e.key.toLowerCase()}`];
      if (!f) return;
      e.preventDefault();
      f();
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, []);
}

export interface Tab { id: string; name: string; icon?: IconName }

export function TopBar({ view, t, tabs, tab, onTab, onStation }: { view: View; t: number; tabs: Tab[]; tab: string; onTab: (id: string) => void; onStation: () => void }) {
  const here = view.booth.devices.filter((d) => d.online);
  const computers = here.filter((d) => !d.phone).length;
  const phones = here.length - computers;
  return (
    <div className={`top${inApp && onMac ? " mac" : ""}`} data-tauri-drag-region>
      <button type="button" className="tab" onClick={onStation} title="Change station">
        <span className="name" style={{ color: "var(--text)" }}>{view.station && <StationIcon station={view.station} />}{stationName(view.station)}</span>
        {view.person}
      </button>
      <nav aria-label="Screens">
        {tabs.map((x) => <button key={x.id} type="button" className="tab" aria-current={x.id === tab ? "page" : undefined} onClick={() => onTab(x.id)}>{x.icon && <Icon name={x.icon} size={16} />}{x.name}</button>)}
      </nav>
      {view.link.problem && view.role === "clock" ? <State tone="act" icon="cross">{view.link.problem}</State>
        : view.link.up ? <State tone="fine" icon="tick">{computers === 1 ? "1 computer" : `${computers} computers`} here{phones ? `, ${phones} ${phones === 1 ? "phone" : "phones"}` : ""}</State>
        : <State tone="act" icon="cross">On our own copy</State>}
      <span className="time num">{clockSeconds(t)}</span>
    </div>
  );
}

export function Progress({ n, booth }: { n: Now; booth: Booth }) {
  return (
    <div className="bar" aria-hidden="true">
      {n.stops.map((s, i) => <i key={s.id} className={booth.at.phase === "ended" || i < n.index ? "done" : i === n.index ? "now" : ""} style={{ flex: `${Math.max(1, (s.seconds ?? 60) / 60)} 1 0` }} />)}
    </div>
  );
}

/** What is on, and how long is left. */
export function NowPanel({ n, booth, t, big }: { n: Now; booth: Booth; t: number; big?: boolean }) {
  const size = big ? "left num" : "left mid num";
  const phase = booth.at.phase;
  if (!booth.plan) return <div className="col"><span className="strong">No plan yet</span></div>;
  if (phase === "ended") return <div className="col" style={{ gap: 4 }}><span className="strong" style={{ fontSize: 19 }}>Service finished</span><span className="soft small">{booth.plan.name}</span></div>;
  if (!n.now) {
    const starts = n.next ? (n.next.planned_ms - t) / 1000 : 0;
    const soon = starts > 0 && starts < 24 * 3600;
    return (
      <div className="col" style={{ gap: 4 }}>
        <span className="soft small">{booth.plan.name}, {booth.plan.date.split("-").reverse().join("/")}</span>
        <div className="row" style={{ alignItems: "baseline" }}>{soon ? <><span className={size}>{minutes(starts)}</span><span className="soft">until {n.next?.name}</span></> : <span className="strong" style={{ fontSize: 19 }}>Not started</span>}</div>
        <span className="soft small">Starts {n.next ? clock(n.next.planned_ms) : "when the Tech Lead presses Go"}</span>
      </div>
    );
  }
  const over = n.left !== null && n.left < 0;
  return (
    <div className="col" style={{ gap: 4 }}>
      <div className="row"><span className="tag now">NOW</span><span className="soft small">Item {n.index + 1} of {n.stops.length}</span>{booth.at.shift_ms !== 0 && <span className="tag plain">Practice</span>}</div>
      <div className="strong clip" style={{ fontSize: big ? 19 : 17 }}>{n.now.name}</div>
      <div className="row" style={{ alignItems: "baseline" }}>
        {n.left === null ? <span className="soft">No length in the plan</span> : <><span className={`${size}${over ? " soon" : ""}`}>{minutes(Math.abs(n.left))}</span><span className="soft">{booth.at.paused_at ? "paused" : over ? "over" : "left"}</span></>}
      </div>
      <div className="row small" style={{ gap: 6 }}>
        {n.now.after ? <span className="soft">After the service</span> : <>
          <span className="soft">Service</span><span className={`strong ${n.late >= 30 ? "soon" : ""}`}>{lateWords(n.late)}</span>
          <span className="soft">Finish</span><span className="strong num">{n.finish === null ? "" : clock(n.finish)}</span></>}
      </div>
    </div>
  );
}

/** What a station does for an item, with the sermon length and BSL added where they matter. */
export function cueWords(booth: Booth, item: Item | null, station: Station): { text: string; known: boolean } {
  const cue = cueFor(booth, item, station);
  if (!item) return { text: "", known: true };
  return cue ? { text: cue.text || "No photos", known: true } : { text: "No cue yet", known: false };
}

export function Messages({ view, station }: { view: View; station: Station }) {
  const [text, set] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLInputElement>(null);
  const messages = view.booth.messages;
  useEffect(() => void end.current?.scrollIntoView({ block: "nearest" }), [messages.length]);
  useKeys({ m: () => box.current?.focus() });
  const say = (words: string) => act({ do: "say", station, text: words });
  const quick = station === "lead" ? ["Ready?", "Stand by", "5 min left", "Wrap up"] : ["Need a minute", "Need help", "All fixed"];
  return (
    <section className="panel" aria-label="Messages" style={{ flex: "0 0 310px" }}>
      <header><Icon name="chat" /><h2>Messages</h2><span className="soft small">Talk on the headsets</span></header>
      <div className="in">
        {messages.length === 0 && <span className="soft small">Nothing yet.</span>}
        {messages.map((m) => (
          <div key={m.id} className={`msg${m.from ? "" : " app"}`}>
            <div className="row small"><span className="strong grow clip">{m.from ? (m.who ? `${m.who}, ${STATION_NAME[m.from]}` : STATION_NAME[m.from]) : m.who}</span><span className="soft num">{clock(m.at_ms)}</span></div>
            {m.text}
          </div>
        ))}
        <div ref={end} />
      </div>
      <div className="col" style={{ padding: "0 12px 12px" }}>
        <div className="row" style={{ flexWrap: "wrap", gap: 6 }}>{quick.map((q) => <button key={q} type="button" className="btn small" onClick={() => void say(q)}>{q}</button>)}</div>
        <form className="row" onSubmit={async (e) => { e.preventDefault(); if (text.trim() && (await say(text))) set(""); }}>
          <input ref={box} value={text} maxLength={280} onChange={(e) => set(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") box.current?.blur(); }} placeholder="Message everyone" aria-label="Message everyone" />
          <button type="submit" className="btn solid" disabled={!text.trim()}>Send</button>
        </form>
      </div>
    </section>
  );
}

/** Teams that should answer: someone is at that station now. */
export const stationsHere = (b: Booth) => TEAMS.filter((s) => b.devices.some((d) => d.online && d.station === s));
