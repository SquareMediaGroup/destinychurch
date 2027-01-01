// Pieces every screen shares.

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon, StationIcon, type IconName } from "./icons.tsx";
import { act, inApp, onMac } from "./lib/bridge.ts";
import { clock, clockSeconds, cueFor, lateWords, minutes, ridingWith, roughly, type Now } from "./lib/time.ts";
import { STATION_NAME, TEAMS, type Booth, type Item, type Station, type View } from "./lib/types.ts";

export const MOD = onMac ? "Cmd" : "Ctrl";
export const stationName = (s: Station | null) => (s ? STATION_NAME[s] : "No station yet");

export function State({ tone, icon, children }: { tone?: "fine" | "soon" | "act"; icon: IconName; children: ReactNode }) {
  return <span className={`state ${tone ?? "dim"}`}><Icon name={icon} size={14} />{children}</span>;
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
      const typing = e.target instanceof HTMLElement && e.target.matches("input:not([type=range]), select, textarea");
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

// ── Text size ───────────────────────────────────────────────────────────────
// Everything grows together, like ProPresenter's slider. Kept on each computer,
// because how far away people sit differs.

const SIZES = [0.9, 1, 1.1, 1.25, 1.4, 1.6];
const readSize = () => Math.min(SIZES.length - 1, Math.max(0, Number(localStorage.getItem("text-size") ?? 1) || 0));
export function useTextSize() {
  const [size, set] = useState(readSize);
  useEffect(() => {
    localStorage.setItem("text-size", String(size));
    document.documentElement.style.setProperty("--k", String(SIZES[size]));
  }, [size]);
  const by = (n: number) => set((s) => Math.min(SIZES.length - 1, Math.max(0, s + n)));
  useKeys({ "mod+=": () => by(1), "mod++": () => by(1), "mod+-": () => by(-1), "mod+0": () => set(1) });
  return [size, set] as const;
}
export type TextSize = ReturnType<typeof useTextSize>;

export interface Tab { id: string; name: string }

export function TopBar({ view, t, tabs, tab, onTab, onStation }: { view: View; t: number; tabs: Tab[]; tab: string; onTab: (id: string) => void; onStation: () => void }) {
  const here = view.booth.devices.filter((d) => d.online).length;
  return (
    <div className={`top${inApp && onMac ? " mac" : ""}`} data-tauri-drag-region>
      <div className="row"><button type="button" className="btn bare" onClick={onStation} title="Change station">{view.station && <StationIcon station={view.station} size={15} />}<span style={{ color: "var(--text)" }}>{stationName(view.station)}</span>{view.person}</button></div>
      <nav className="seg" aria-label="Screens">{tabs.map((x) => <button key={x.id} type="button" aria-current={x.id === tab ? "page" : undefined} onClick={() => onTab(x.id)}>{x.name}</button>)}</nav>
      <div className="row" style={{ justifyContent: "flex-end", gap: 14 }}>
        {view.link.problem && view.role === "clock" ? <State tone="act" icon="cross">{view.link.problem}</State>
          : view.link.up ? <span className="dim">{here === 1 ? "Only this computer" : `${here} connected`}</span>
          : <State tone="act" icon="cross">Not connected</State>}
        <span className="num">{clockSeconds(t)}</span>
      </div>
    </div>
  );
}

/** The one running order, down the left of every screen. */
export function OrderPane({ b, n, size, picked, onPick }: { b: Booth; n: Now; size: TextSize; picked?: number | null; onPick?: (id: number | null) => void }) {
  const here = useRef<HTMLDivElement>(null);
  useEffect(() => void here.current?.scrollIntoView({ block: "center" }), [n.now?.id, b.plan?.id]);
  const done = new Map(b.at.done.map((d) => [d.item_id, d]));
  return (
    <section className="pane" aria-label="Running order">
      <header className="label"><span className="grow clip">{b.plan?.name ?? "Running order"}</span>{n.stops.length > 0 && <span className="dim">{n.stops.length}</span>}</header>
      <div className="in">
        {!b.plan && <p className="soft" style={{ padding: "4px 12px" }}>The plan shows here once the Tech Lead opens it.</p>}
        {n.stops.map((i) => {
          const now = i.id === n.now?.id;
          const d = done.get(i.id);
          const body = <><span className="t num">{clock(i.planned_ms)}</span><span className="grow clip">{i.name}</span><span className="dim num">{d?.skipped ? "skipped" : i.seconds ? minutes(i.seconds) : ""}</span></>;
          const cls = `item${now ? " now" : ""}${d ? " done" : ""}${picked === i.id ? " picked" : ""}`;
          return (
            <div key={i.id} ref={now || (!n.now && i.id === n.next?.id) ? here : undefined} title={i.name}>
              {onPick ? <button type="button" className={cls} aria-pressed={picked === i.id} aria-current={now || undefined} onClick={() => onPick(picked === i.id ? null : i.id)}>{body}</button> : <div className={cls}>{body}</div>}
              {ridingWith(b, i).map((c) => <div key={c.id} className="rider clip">{c.name}</div>)}
            </div>
          );
        })}
      </div>
      <footer><span className="dim grow">Text size</span><input type="range" min={0} max={SIZES.length - 1} value={size[0]} onChange={(e) => size[1](Number(e.target.value))} aria-label="Text size" /></footer>
    </section>
  );
}

/** What is on, how long is left, and how the service is doing. */
export function Head({ n, b, t }: { n: Now; b: Booth; t: number }) {
  const phase = b.at.phase;
  const over = n.left !== null && n.left < 0;
  const until = n.next ? (n.next.planned_ms - t) / 1000 : 0;
  const soon = phase === "before" && until > 0 && until < 24 * 3600;
  return (
    <>
      <div className="head">
        <div className="col grow" style={{ gap: 2 }}>
          <span className="label">{phase === "ended" ? "Finished" : n.now ? <>Now{b.at.shift_ms !== 0 && ", practice"}</> : "Not started"}</span>
          <span className="name clip">{n.now?.name ?? b.plan?.name ?? "No plan yet"}</span>
          <span className="soft">{n.now && !n.now.after ? <><span className={n.late >= 30 ? "soon" : ""}>{lateWords(n.late)}</span>, finishes {n.finish === null ? "" : clock(n.finish)}</> : n.now ? "After the service" : n.next && !soon ? `Starts ${clock(n.next.planned_ms)}` : soon ? `until ${n.next?.name}` : ""}</span>
        </div>
        {(n.now ? n.left !== null : soon) && <div className="col" style={{ gap: 2, alignItems: "flex-end" }}>
          <span className={`clock num${over ? " soon" : ""}`}>{minutes(Math.abs(n.now ? n.left! : until))}</span>
          <span className="soft">{!n.now ? "to go" : b.at.paused_at ? "paused" : over ? "over" : "left"}</span>
        </div>}
      </div>
      <div className="bar" aria-hidden="true">{n.stops.map((s, i) => <i key={s.id} className={phase === "ended" || i < n.index ? "done" : i === n.index ? "now" : ""} style={{ flex: `${Math.max(1, (s.seconds ?? 60) / 60)} 1 0` }} />)}</div>
    </>
  );
}

/** What a station does for an item. */
export function cueWords(booth: Booth, item: Item | null, station: Station): { text: string; known: boolean } {
  const cue = cueFor(booth, item, station);
  if (!item) return { text: "", known: true };
  return cue ? { text: cue.text || "No photos", known: true } : { text: "No cue", known: false };
}

/** Under an item's name: its type, length and who is on. */
export const details = (i: Item) => [i.kind, i.seconds ? roughly(i.seconds) : null, i.people.join(", ")].filter(Boolean).join(", ");

export function Messages({ view, station }: { view: View; station: Station }) {
  const [text, set] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLInputElement>(null);
  const { messages, call } = view.booth;
  const lead = station === "lead";
  useEffect(() => void end.current?.scrollIntoView({ block: "nearest" }), [messages.length]);
  useKeys({ m: () => box.current?.focus() });
  const send = async (asCall: boolean) => {
    if (text.trim() && (await act(asCall ? { do: "call", text } : { do: "say", station, text }))) set("");
  };
  const waiting = call ? stationsHere(view.booth).filter((s) => !call.seen.includes(s)) : [];
  return (
    <section className="pane" aria-label="Messages">
      <header className="label">Messages</header>
      {lead && call && (
        <div className="col" style={{ padding: "8px 12px 10px", gap: 4, background: "var(--bar)" }}>
          <div className="row"><b className="grow lines">{call.text}</b><button type="button" className="btn bare" onClick={() => act({ do: "clear_call" })}>Clear</button></div>
          {waiting.length ? <span className="soon">Waiting for {waiting.map((s) => STATION_NAME[s]).join(", ")}</span> : <span className="fine">Everyone has seen it</span>}
        </div>
      )}
      <div className="in">
        {messages.map((m) => (
          <div key={m.id} className="msg"><div className="row label"><span className="grow clip">{m.from ? (m.who ? `${m.who}, ${STATION_NAME[m.from]}` : STATION_NAME[m.from]) : m.who}</span><span className="dim num">{clock(m.at_ms)}</span></div>{m.text}</div>
        ))}
        <div ref={end} />
      </div>
      <form className="col" style={{ padding: "8px 12px", borderTop: "1px solid var(--line)" }} onSubmit={(e) => { e.preventDefault(); void send(false); }}>
        <input ref={box} value={text} maxLength={280} onChange={(e) => set(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") box.current?.blur(); }} placeholder="Message everyone" aria-label="Message everyone" list="quick" />
        <datalist id="quick">{(lead ? ["Last verse twice", "Chorus again", "Ready?", "Stand by", "5 min left", "Wrap up"] : ["Need a minute", "Need help", "All fixed"]).map((q) => <option key={q} value={q} />)}</datalist>
        <div className="row"><button type="submit" className="btn grow" disabled={!text.trim()}>Send</button>{lead && <button type="button" className="btn grow" disabled={!text.trim()} title="Fills every screen until each station presses Got it" onClick={() => void send(true)}>Fill screens</button>}</div>
      </form>
    </section>
  );
}

/** Teams that should answer: someone is at that station now. */
export const stationsHere = (b: Booth): Station[] => TEAMS.filter((s) => b.devices.some((d) => d.online && d.station === s));
