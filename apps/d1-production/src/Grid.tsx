// The whole service as tiles you can see and press, the way ProPresenter
// shows slides. Pressing one only selects it: nothing here moves the service.

import { useEffect, useRef, useState } from "react";
import { Icon } from "./icons.tsx";
import { kindOf, tidy } from "./lib/kinds.ts";
import { clock, cueFor, minutes, ridingWith, stays, type Now } from "./lib/time.ts";
import { TEAMS, type Booth, type Item, type Station } from "./lib/types.ts";

const LOOKING_MS = 10_000;

export function Grid({ b, n, picked, onPick, teams = TEAMS }: { b: Booth; n: Now; picked: number | null; onPick: (id: number | null) => void; teams?: readonly Station[] }) {
  const box = useRef<HTMLDivElement>(null);
  const live = useRef<HTMLButtonElement>(null);
  const looking = useRef(0);
  const [away, setAway] = useState(false);
  const mark = n.now?.id ?? n.next?.id;
  const goBack = () => {
    looking.current = 0;
    live.current?.scrollIntoView({ block: "center" });
    setAway(false);
  };
  useEffect(() => {
    if (Date.now() - looking.current > LOOKING_MS) live.current?.scrollIntoView({ block: "center" });
  }, [mark, b.plan?.id]);
  useEffect(() => {
    // A smaller window can push the live tile out of sight without a scroll.
    const o = new ResizeObserver(() => Date.now() - looking.current > LOOKING_MS && live.current?.scrollIntoView({ block: "nearest" }));
    if (box.current) o.observe(box.current);
    return () => o.disconnect();
  }, []);
  const check = () => {
    const [r, l] = [box.current?.getBoundingClientRect(), live.current?.getBoundingClientRect()];
    setAway(!!r && !!l && (l.bottom < r.top + 20 || l.top > r.bottom - 20));
  };
  const done = new Map(b.at.done.map((d) => [d.item_id, d]));

  const tile = (i: Item) => {
    const k = kindOf(i);
    const t = tidy(i.name);
    const d = done.get(i.id);
    const now = i.id === n.now?.id;
    const next = i.id === n.next?.id;
    const ended = b.at.phase === "ended";
    const missing = d || ended ? 0 : teams.filter((s) => !cueFor(b, i, s) && !stays(b, i, s)).length;
    const part = now && n.left !== null ? Math.min(1, Math.max(0, 1 - n.left / Math.max(1, b.lengths[i.id] ?? i.seconds ?? 1))) : 0;
    const riders = ridingWith(b, i);
    return (
      <button key={i.id} type="button" ref={i.id === mark ? live : undefined} title={i.name} aria-pressed={picked === i.id} aria-current={now || undefined}
        className={`tile${now ? " now" : ""}${next ? " next" : ""}${d || ended ? " done" : ""}`} style={{ "--kind": k.colour, "--ink-on-kind": k.ink } as React.CSSProperties} onClick={() => onPick(picked === i.id ? null : i.id)}>
        <span className="face">
          <b>{t.name}</b>
          <span className="low"><span className="num">{clock(i.planned_ms)}</span>{riders.length > 0 && <span className="clip">+ {riders.map((r) => r.name).join(", ")}</span>}<span className="grow" />
            {missing > 0 && <span className="soon">{missing === teams.length ? "No cues" : missing === 1 ? "1 no cue" : `${missing} no cue`}</span>}{next && <span className="tag">Next</span>}</span>
        </span>
        {now && <i className="part" style={{ width: `${part * 100}%` }} />}
        <span className="band"><Icon name={k.icon} size={13} /><span className="clip">{i.kind || "Item"}{t.key ? `, ${t.key}` : ""}</span><span className="grow" />
          <span className="num">{d?.skipped ? "Skipped" : now && n.left !== null ? (n.left < 0 ? `+${minutes(-n.left)}` : minutes(n.left)) : i.seconds ? minutes(i.seconds) : ""}</span></span>
      </button>
    );
  };
  return (
    <div className="gridwrap">
      <div className="grid" ref={box} onWheel={() => { looking.current = Date.now(); }} onScroll={check}>{n.stops.map(tile)}</div>
      {away && <button type="button" className="btn main backto" onClick={goBack}>Back to {n.now ? "now" : "the start"}</button>}
    </div>
  );
}
