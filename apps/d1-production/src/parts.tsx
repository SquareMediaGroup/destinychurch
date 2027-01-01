// Pieces every screen shares.

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon, StationIcon, type IconName } from "./icons.tsx";
import { act, inApp, onMac } from "./lib/bridge.ts";
import { kindOf, tidy } from "./lib/kinds.ts";
import { asksReady, clock, clockSeconds, cueFor, lateWords, minutes, readyOf, ridingWith, roughly, stays, type Now } from "./lib/time.ts";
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

/** Keys do nothing while typing: a message must never press Go. */
export function useKeys(keys: Record<string, (() => void) | undefined>) {
  const now = useRef(keys);
  now.current = keys;
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && e.target.matches("input:not([type=range]):not([type=checkbox]), select, textarea");
      if (e.repeat || e.altKey || typing) return;
      const f = now.current[`${e.metaKey || e.ctrlKey ? "mod+" : ""}${e.key.toLowerCase()}`];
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
export const SizeSlider = ({ size }: { size: TextSize }) => <input type="range" min={0} max={SIZES.length - 1} value={size[0]} onChange={(e) => size[1](Number(e.target.value))} aria-label="Text size" title="Text size" />;

export interface Tab { id: string; name: string; icon: IconName }

export function TopBar({ view, t, tabs, tab, size, onTab, onStation }: { view: View; t: number; tabs: Tab[]; tab: string; size: TextSize; onTab: (id: string) => void; onStation: () => void }) {
  const here = view.booth.devices.filter((d) => d.online).length;
  return (
    <div className={`top${inApp && onMac ? " mac" : ""}`} data-tauri-drag-region>
      <nav className="tools" aria-label="Screens">{tabs.map((x) => <button key={x.id} type="button" aria-current={x.id === tab ? "page" : undefined} onClick={() => onTab(x.id)}><Icon name={x.icon} size={18} />{x.name}</button>)}</nav>
      <span className="grow" data-tauri-drag-region />
      {view.link.problem ? <State tone="act" icon="cross">{view.role === "clock" ? view.link.problem : "Not connected"}</State>
        : view.link.up ? <span className="dim">{here === 1 ? "Only this computer" : `${here} connected`}</span>
        : <State tone="act" icon="cross">Not connected</State>}
      <label className="row" title="Text size"><span className="soft" aria-hidden="true">Text</span><SizeSlider size={size} /></label>
      <button type="button" className="btn bare" onClick={onStation} title="Change station">{view.station && <StationIcon station={view.station} size={15} />}<span style={{ color: "var(--text)" }}>{stationName(view.station)}</span>{view.person}</button>
      <span className="name num">{clockSeconds(t)}</span>
    </div>
  );
}

/** The running order, down the left of each station's screen. */
export function OrderPane({ b, n }: { b: Booth; n: Now }) {
  const here = useRef<HTMLDivElement>(null);
  useEffect(() => void here.current?.scrollIntoView({ block: "center" }), [n.now?.id, b.plan?.id]);
  const done = new Map(b.at.done.map((d) => [d.item_id, d]));
  return (
    <section className="pane" aria-label="Running order">
      <header className="label"><span className="grow clip">{b.plan?.name ?? "Running order"}</span>{n.stops.length > 0 && <span className="dim">{n.stops.length}</span>}</header>
      <div className="in">
        {!b.plan && <p className="soft" style={{ padding: "8px 12px" }}>The plan shows here once the Tech Lead opens it.</p>}
        {n.stops.map((i) => {
          const now = i.id === n.now?.id;
          const d = done.get(i.id);
          return (
            <div key={i.id} ref={now || (!n.now && i.id === n.next?.id) ? here : undefined} title={i.name}>
              <div className={`item${now ? " now" : ""}${d ? " done" : ""}`} style={{ "--kind": kindOf(i).colour } as React.CSSProperties}><span className="t num">{clock(i.planned_ms)}</span><span className="grow clip">{tidy(i.name).name}</span><span className="dim num">{d?.skipped ? "skipped" : i.seconds ? minutes(i.seconds) : ""}</span></div>
              {ridingWith(b, i).map((c) => <div key={c.id} className="rider clip">{c.name}</div>)}
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** What is on, how long is left, and how the service is doing. */
export function Head({ n, b, t, tight }: { n: Now; b: Booth; t: number; tight?: boolean }) {
  const phase = b.at.phase;
  const over = n.left !== null && n.left < 0;
  const until = n.next ? (n.next.planned_ms - t) / 1000 : 0;
  const soon = phase === "before" && until > 0 && until < 24 * 3600;
  return (
    <div className={tight ? "part-of" : "head"} style={tight ? { flexDirection: "row", alignItems: "flex-end", gap: 12 } : undefined}>
      <div className="col grow" style={{ gap: 2 }}>
        <span className="label">{phase === "ended" ? "Finished" : n.now ? "Now" : "Not started"}{phase === "running" && (b.rehearsal ? ", rehearsal" : b.at.shift_ms !== 0 ? ", practice" : "")}</span>
        <span className={`name${tight ? "" : " clip"}`}>{n.now ? tidy(n.now.name).name : (b.plan?.name ?? "No plan yet")}</span>
        <span className="soft">{n.now && !n.now.after ? <><span className={n.late >= 30 ? "soon" : ""}>{lateWords(n.late)}</span>, finishes {n.finish === null ? "" : clock(n.finish)}</> : n.now ? "After the service" : n.next && !soon ? (until < 0 && until > -6 * 3600 ? <span className="soon">{`Was due to start at ${clock(n.next.planned_ms)}`}</span> : `Starts ${clock(n.next.planned_ms)}`) : soon ? `until ${tidy(n.next?.name ?? "").name}` : ""}</span>
      </div>
      {(n.now ? n.left !== null : soon) && <div className="col" style={{ gap: 2, alignItems: "flex-end" }}>
        <span className={`clock num${over ? " soon" : ""}`}>{minutes(Math.abs(n.now ? n.left! : until))}</span>
        <span className="soft">{!n.now ? "to go" : b.at.paused_at ? "paused" : over ? "over" : "left"}</span>
      </div>}
    </div>
  );
}

/** What a station does for an item. */
export function cueWords(booth: Booth, item: Item | null, station: Station): { text: string; known: boolean; stay: boolean } {
  if (!item) return { text: "", known: true, stay: false };
  if (stays(booth, item, station)) return { text: "Stay as you are", known: true, stay: true };
  const cue = cueFor(booth, item, station);
  return cue ? { text: cue.text || "No photos", known: true, stay: false } : { text: "No cue", known: false, stay: false };
}

/** Under an item's name: its type, length and who is on. */
export const details = (i: Item) => [i.kind, i.seconds ? roughly(i.seconds) : null, i.people.join(", ")].filter(Boolean).join(", ");

/** Five lamps beside Go. Always about the next item, whatever is selected. */
export function Lamps({ b, n }: { b: Booth; n: Now }) {
  const here = stationsHere(b);
  const asked = asksReady(b, n);
  return (
    <div className="lamps" role="group" aria-label={`Ready for ${n.next?.name ?? "nothing"}`}>
      {TEAMS.map((s) => {
        const r = readyOf(b, n, s);
        const [cls, word] = r === "yes" ? ["yes", "Ready"] : r === "no" ? ["ask", "Not ready"] : !here.includes(s) ? ["", "Not here"] : asked ? ["ask", "Waiting"] : ["", "Here"];
        return <div key={s} className={`lamp ${cls}`} title={STATION_NAME[s]}><StationIcon station={s} size={17} />{word}</div>;
      })}
    </div>
  );
}

const CALLS = ["Last verse twice", "Chorus again", "Straight on", "Wrap up"];

export const callIsFor = (b: Booth, s: Station) => !!b.call && (b.call.to.length === 0 || b.call.to.includes(s));

/** Messages, and for the Tech Lead the calls that fill people's screens. */
export function Messages({ view, station }: { view: View; station: Station }) {
  const [text, set] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLInputElement>(null);
  const b = view.booth;
  const lead = station === "lead";
  useEffect(() => void end.current?.scrollIntoView({ block: "nearest" }), [b.messages.length]);
  useKeys({ m: () => box.current?.focus() });
  const call = (words: string) => act({ do: "call", text: words, to: [] });
  const say = (words: string) => act({ do: "say", station, text: words });
  const send = async (f: (words: string) => Promise<boolean>) => {
    if (text.trim() && (await f(text))) set("");
  };
  const here = stationsHere(b);
  const meant = TEAMS.filter((s) => callIsFor(b, s));
  const waiting = b.call ? meant.filter((s) => here.includes(s) && !b.call!.seen.includes(s)) : [];
  // Someone who isn't connected can't have seen it. Say so, don't count them in.
  const missed = b.call ? meant.filter((s) => !here.includes(s)) : [];
  const names = (l: readonly Station[]) => l.map((s) => STATION_NAME[s]).join(", ");
  return (
    <section className={lead ? "col grow" : "pane"} style={lead ? { gap: 0, minHeight: 160 } : undefined} aria-label="Messages">
      <header className="label" style={lead ? { background: "var(--l0)", padding: "0 12px", minHeight: 30, display: "flex", alignItems: "center" } : undefined}>{lead ? "Calls and messages" : "Messages"}</header>
      {lead && b.call && (
        <div className="part-of" style={{ gap: 3, background: "var(--l4)" }}>
          <div className="row"><b className="grow lines">{b.call.text}</b><button type="button" className="btn bare" onClick={() => act({ do: "clear_call" })}>Clear</button></div>
          {waiting.length > 0 ? <span className="soon">Not seen by {names(waiting)}</span> : here.length > 0 && <span className="fine">Seen by everyone connected</span>}
          {missed.length > 0 && <span className="soft">Not connected, tell them: {names(missed)}</span>}
        </div>
      )}
      <div className="in" style={lead ? { flex: 1, minHeight: 0, overflow: "auto" } : undefined}>
        {b.messages.map((m) => (
          <div key={m.id} className="msg"><div className="row label"><span className="grow clip">{m.from ? (m.who ? `${m.who}, ${STATION_NAME[m.from]}` : STATION_NAME[m.from]) : m.who}</span><span className="dim num">{clock(m.at_ms)}</span></div>{m.text}</div>
        ))}
        <div ref={end} />
      </div>
      <form className="col" style={{ padding: "8px 12px 10px", borderTop: "1px solid var(--l0)", gap: 7 }} onSubmit={(e) => { e.preventDefault(); void send(lead ? call : say); }}>
        <div className="chips">{(lead ? CALLS : ["Need a minute", "Need help", "All fixed"]).map((q) => <button key={q} type="button" className="btn" onClick={() => void (lead ? call(q) : say(q))}>{q}</button>)}</div>
        <input ref={box} value={text} maxLength={280} onChange={(e) => set(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") box.current?.blur(); }} placeholder={lead ? "Call to everyone" : "Message everyone"} aria-label={lead ? "Call to everyone" : "Message everyone"} />
        <div className="row"><button type="submit" className="btn grow main" disabled={!text.trim()}>{lead ? "Fill screens" : "Send"}</button>{lead && <button type="button" className="btn" disabled={!text.trim()} onClick={() => void send(say)}>Just a message</button>}</div>
      </form>
    </section>
  );
}

/** Teams that should answer: someone is at that station now. */
export const stationsHere = (b: Booth): Station[] => TEAMS.filter((s) => b.devices.some((d) => d.online && d.station === s));
