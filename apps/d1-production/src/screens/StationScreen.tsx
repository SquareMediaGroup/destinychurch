// A station's own screen. One question: are you ready for your next change?

import { act } from "../lib/bridge.ts";
import { cueFor, lengthOf, minutes, noteFor, reckon } from "../lib/time.ts";
import type { Booth, Item, Station, View } from "../lib/types.ts";
import { LightsTimeline } from "./LightsTimeline.tsx";
import { cueWords, Head, Messages, OrderPane, State, useKeys, type TextSize } from "../parts.tsx";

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
  const fade = station === "lights" ? cueFor(b, item, station)?.fade : null;
  if (fade) out.push(`${fade} second fade`);
  if (station === "sound" && item.people.length) out.push(`On mic: ${item.people.join(", ")}`);
  return out;
}

export function StationScreen({ view, station, t, size }: { view: View; station: Station; t: number; size: TextSize }) {
  const b = view.booth;
  const n = reckon(b, t);
  const ready = b.ready[station];
  const lights = station === "lights";
  const open = b.at.phase !== "ended" && !!n.next && (view.link.up || view.role === "clock");
  const say = (state: "yes" | "no" | null) => act({ do: "ready", station, state });
  useKeys({ r: open ? () => void say(ready === "yes" ? null : "yes") : undefined });
  const part = (label: string, item: Item, big: boolean) => {
    const cue = cueWords(b, item, station);
    return (
      <div className="col" style={{ gap: 3 }}>
        <span className="label">{label}, {item.name}</span>
        <span className={`${big ? "cue" : "name"}${cue.known ? "" : " dim"}`} style={big ? undefined : { fontWeight: 400 }}>{cue.text}</span>
        {extras(b, item, station).map((x) => <span key={x} className="lines">{x}</span>)}
        {big && item.comment && <span className="note lines">{item.comment}</span>}
      </div>
    );
  };
  return (
    <main>
      <OrderPane b={b} n={n} size={size} />
      <div className="centre">
        <Head n={n} b={b} t={t} />
        {lights && <LightsTimeline b={b} n={n} t={t} locked={view.role !== "clock" && (b.at.phase === "running" || !view.link.up)} />}
        <div className="body" style={{ gap: 26 }}>
          {n.next && part("Next", n.next, true)}
          {/* The timeline already shows these. */}
          {!lights && n.now && part("Now", n.now, false)}
          {!lights && n.then && part("Then", n.then, false)}
        </div>
        <div className="foot">
          <span className="grow" />
          {ready === "yes" ? <><State tone="fine" icon="tick">You said ready</State><button type="button" className="btn big" disabled={!open} onClick={() => say("no")}>Not ready after all</button></>
            : <>{ready === "no" ? <State tone="soon" icon="warn">You said not ready</State> : <button type="button" className="btn big" disabled={!open} onClick={() => say("no")}>Not ready</button>}
              <button type="button" className="btn big main" style={{ minWidth: 180, minHeight: 48 }} disabled={!open} onClick={() => say("yes")}>I'm ready<span className="key">R</span></button></>}
        </div>
      </div>
      <Messages view={view} station={station} />
    </main>
  );
}
