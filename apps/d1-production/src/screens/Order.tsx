// The whole running order. The Tech Lead can jump from here, in two steps.

import { useState } from "react";
import { Icon } from "../icons.tsx";
import { act } from "../lib/bridge.ts";
import { clock, lateWords, reckon, ridingWith, roughly } from "../lib/time.ts";
import type { View } from "../lib/types.ts";
import { State, useKeys } from "../parts.tsx";

export function Order({ view, t, lead, done }: { view: View; t: number; lead: boolean; done: () => void }) {
  const [picked, pick] = useState<number | null>(null);
  const b = view.booth;
  const n = reckon(b, t);
  useKeys({ escape: () => pick(null) });
  if (!b.plan) return <main><p className="soft" style={{ padding: 20 }}>No plan yet.</p></main>;
  const third = Math.max(1, Math.ceil(n.stops.length / 3));
  const target = n.stops.find((i) => i.id === picked);
  const to = target ? n.stops.indexOf(target) : -1;
  const skipped = to > n.index + 1 ? n.stops.slice(n.index + 1, to) : [];
  const record = new Map(b.at.done.map((d) => [d.item_id, d]));
  return (
    <main>
      <div className="col grow" style={{ gap: 9 }}>
        <div className="strip" style={{ margin: 0 }}>
          <span className="strong" style={{ fontSize: 17 }}>{b.plan.name}</span><span className="grow" />
          <span className="soft">Service <b className={n.late >= 30 ? "soon" : ""} style={{ color: n.late >= 30 ? undefined : "var(--text)" }}>{n.now ? lateWords(n.late) : b.at.phase === "ended" ? "finished" : "not started"}</b></span>
          {n.finish && <span className="soft num">Finish <b style={{ color: "var(--text)" }}>{clock(n.finish)}</b>, planned {clock(n.plannedFinish!)}</span>}
        </div>
        <div className="order" style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}>
          {[0, 1, 2].map((c) => (
            <div key={c}>
              {n.stops.slice(c * third, (c + 1) * third).map((i) => {
                const d = record.get(i.id);
                const isNow = i.id === n.now?.id;
                const isNext = i.id === n.next?.id;
                return (
                  <div key={i.id} className="col" style={{ gap: 5 }}>
                    <button type="button" disabled={!lead || isNow} className={`item${isNow ? " now" : isNext ? " next" : d ? " done" : ""}${picked === i.id ? " picked" : ""}`} aria-pressed={picked === i.id} onClick={() => pick(picked === i.id ? null : i.id)}>
                      <span className="t num">{clock(d && !d.skipped ? d.started_ms : i.planned_ms)}</span><span className="grow strong clip">{i.name}</span>
                      {isNow ? <span className="tag now">NOW</span> : isNext ? <span className="tag next">NEXT</span> : d ? (d.skipped ? <State icon="none">Skipped</State> : <State tone="fine" icon="tick">Done</State>) : <span className="soft small">{[i.kind, i.seconds ? roughly(i.seconds) : ""].filter(Boolean).join(" ")}</span>}
                    </button>
                    {ridingWith(b, i).map((r) => <div key={r.id} className="rider"><Icon name="cue" size={14} /><span className="clip grow">{r.name}</span>cue</div>)}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
      {lead && (
        <section className="panel" style={{ flex: "0 0 280px" }} aria-label="Jump">
          <header><Icon name="lead" /><h2>{target ? `${target.name}, selected` : "Jump to an item"}</h2></header>
          <div className="in">
            {target ? (
              <>
                <span className="soft">Nothing has moved yet. Jump only if you are sure.</span>
                <span>{skipped.length ? <>Skips <b>{skipped.map((s) => s.name).join(", ")}</b>.</> : to < n.index ? "Goes back to this item and starts its clock again." : "Skips nothing."}</span>
                <span className="grow" />
                <button type="button" className="go" style={{ flex: "0 0 96px" }} disabled={t < b.go_locked_until} onClick={async () => { if (await act({ do: "jump", item_id: target.id })) { pick(null); done(); } }}>
                  <small>Jump to</small><b>{target.name}</b><small>{skipped.length ? `Skips ${skipped.length} ${skipped.length === 1 ? "item" : "items"}` : ""}</small>
                </button>
                <button type="button" className="btn" onClick={() => pick(null)}>Cancel<span className="key">Esc</span></button>
              </>
            ) : <span className="soft">Press an item to see what a jump would skip. It takes a second press to move.</span>}
          </div>
        </section>
      )}
    </main>
  );
}
