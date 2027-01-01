// A station's own screen: the change it has coming, and the one big question,
// "are you ready?".

import { Icon, StationIcon } from "../icons.tsx";
import { act } from "../lib/bridge.ts";
import { clock, lengthOf, minutes, noteFor, reckon, ridingWith } from "../lib/time.ts";
import { STATION_NAME, type Booth, type Item, type Station, type View } from "../lib/types.ts";
import { cueWords, Messages, NowPanel, Progress, State, useKeys } from "../parts.tsx";

/** Extra lines a station needs that aren't in the cue itself. */
function extras(b: Booth, item: Item, station: Station): string[] {
  const out: string[] = [];
  const note = noteFor(item, station);
  if (note) out.push(note);
  if (station === "screen" && item.talk) {
    const length = lengthOf(b, item);
    const onTime = b.lengths[item.id] === undefined && b.talk_choice[item.id] === "on_time";
    if (onTime) out.push("The Tech Lead is shortening this. The new length shows here at Go.");
    else if (length) out.push(`Set the ProPresenter timer to ${minutes(length)}${b.lengths[item.id] === undefined ? "" : ", shortened to finish on time"}.`);
  }
  if (station === "sound" && item.people.length) out.push(`On mic: ${item.people.join(", ")}`);
  return out;
}

function BigCue({ b, item, station, tag, when }: { b: Booth; item: Item | null; station: Station; tag: string; when: string }) {
  const cue = cueWords(b, item, station);
  return (
    <div className={`bigcue${tag === "NOW" && item ? " now" : ""}`}>
      <div className="row"><span className={`tag ${tag === "NOW" ? "now" : "next"}`}>{tag}</span><span className="soft small clip">{item ? item.name : when}</span></div>
      <b className={cue.known ? "" : "soft"}>{item ? cue.text : "Nothing"}</b>
      {item && extras(b, item, station).map((x) => <span key={x} className="small lines">{x}</span>)}
      {item && <span className="small soft">{when}</span>}
    </div>
  );
}

export function StationScreen({ view, station, t }: { view: View; station: Station; t: number }) {
  const b = view.booth;
  const n = reckon(b, t);
  const ready = b.ready[station];
  const open = b.at.phase !== "ended" && !!n.next && (view.link.up || view.role === "clock");
  const say = (state: "yes" | "no" | null) => act({ do: "ready", station, state });
  useKeys({ r: open ? () => void say(ready === "yes" ? null : "yes") : undefined });
  const next = cueWords(b, n.next, station);
  return (
    <>
      <div className="nowbar">
        <div className="row">
          <div style={{ flex: "0 0 240px" }}><NowPanel n={n} booth={b} t={t} /></div>
          <div style={{ width: 1, background: "var(--raised)" }} />
          <div className="col grow" style={{ gap: 2, justifyContent: "center" }}>
            <div className="row small soft"><span className="strong">Your next change</span>{n.next && <span>at {n.next.name}, when the Tech Lead presses Go</span>}</div>
            <div className={`strong ${next.known ? "" : "soft"}`} style={{ fontSize: 21, lineHeight: 1.15 }}>{n.next ? next.text : "Nothing after this"}</div>
            <span className="small soft">You do this by hand.</span>
          </div>
          {ready === "yes"
            ? <div className="row"><State tone="fine" icon="tick">You said ready</State><button type="button" className="btn" disabled={!open} onClick={() => say("no")}>Not ready after all</button></div>
            : <div className="row">{ready !== "no" && <button type="button" className="btn" disabled={!open} onClick={() => say("no")}>Not ready</button>}{ready === "no" && <State tone="soon" icon="warn">You said not ready</State>}<button type="button" className="btn big on" disabled={!open} onClick={() => say("yes")}><Icon name="tick" />I'm ready<span className="key">R</span></button></div>}
        </div>
        <Progress n={n} booth={b} />
      </div>
      <main>
        <div className="col grow" style={{ gap: 9 }}>
          <div className="cards">
            <BigCue b={b} item={n.now} station={station} tag="NOW" when={b.at.phase === "before" ? "Before the service" : "On now"} />
            <BigCue b={b} item={n.next} station={station} tag="NEXT" when="When the Tech Lead presses Go" />
            <BigCue b={b} item={n.then} station={station} tag="THEN" when={n.then ? `Planned ${clock(n.then.planned_ms)}` : "Nothing after that"} />
          </div>
          {station === "lights" && b.bsl && <div className="strip" style={{ margin: 0 }}><Icon name="hand" /><span className="grow"><span className="strong">BSL today.</span> Keep the interpreter's light on, and check it after every look change.</span></div>}
          <section className="panel grow" aria-label="Your cues">
            <header><StationIcon station={station} /><h2>{STATION_NAME[station]} through the service</h2></header>
            <div className="in">
              {n.stops.slice(Math.max(0, n.index)).map((i) => {
                const cue = cueWords(b, i, station);
                return (
                  <div key={i.id} className="col" style={{ gap: 4 }}>
                    <div className={`item${i.id === n.now?.id ? " now" : i.id === n.next?.id ? " next" : ""}`}>
                      <span className="t num">{clock(i.planned_ms)}</span><span className="strong clip" style={{ width: "34%" }}>{i.name}</span>
                      <span className={`grow ${cue.known ? "" : "soft"}`}>{cue.text}</span><span className="small soft clip" style={{ maxWidth: "30%" }}>{noteFor(i, station) ?? i.comment.split("\n")[0]}</span>
                    </div>
                    {ridingWith(b, i).map((c) => <div key={c.id} className="rider"><Icon name="cue" size={14} /><span className="clip">{c.name}</span></div>)}
                  </div>
                );
              })}
              {!b.plan && <span className="soft">The plan shows here as soon as the Tech Lead's computer has it.</span>}
            </div>
          </section>
        </div>
        <Messages view={view} station={station} />
      </main>
    </>
  );
}
