// A station's own screen. What to do this moment, then what is coming, and
// one question: are you ready?

import { CamerasPanel } from "../gear/Cameras.tsx";
import { DeskPanel, LoudnessPanel } from "../gear/Desk.tsx";
import { LightsPanel } from "../gear/Lights.tsx";
import { SlidesPanel } from "../gear/Slides.tsx";
import { Icon } from "../icons.tsx";
import { act } from "../lib/bridge.ts";
import { asksReady, cueFor, lengthOf, minutes, noteFor, readyOf, reckon, roughly, shortened } from "../lib/time.ts";
import { tidy } from "../lib/kinds.ts";
import type { Item, Station, System, View } from "../lib/types.ts";
import { Checklist, doneOf } from "./Checklist.tsx";
import { LightsTimeline } from "./LightsTimeline.tsx";
import { callIsFor, cueWords, Head, Messages, OrderPane, State, useKeys } from "../parts.tsx";

/** What Go works for this station, and how it says so afterwards. */
const ITS: Partial<Record<Station, System>> = { screen: "slides", cameras: "switcher", lights: "lights" };

/** Long enough to look over, read it and do it. */
const DO_NOW_MS = 12_000;

export function StationScreen({ view, station, t }: { view: View; station: Station; t: number }) {
  const b = view.booth;
  const n = reckon(b, t);
  const lights = station === "lights";
  const next = n.next;
  const ready = readyOf(b, n, station);
  const asked = asksReady(b, n);
  const open = b.at.phase !== "ended" && !!next && (view.link.up || view.role === "clock");
  const say = (state: "yes" | "no" | null) => next && act({ do: "ready", station, state, item_id: next.id });
  useKeys({ r: open ? () => void say(ready === "yes" ? null : "yes") : undefined });

  /** Extra lines a station needs that aren't in the cue itself. */
  const extras = (item: Item): string[] => {
    const out: string[] = [];
    const note = noteFor(item, station);
    if (note) out.push(note);
    if (station === "screen" && item.talk) {
      const length = lengthOf(b, item);
      if (b.lengths[item.id] === undefined && b.talk_choice[item.id] === "on_time" && item.seconds) out.push(`The Tech Lead is shortening this to about ${roughly(shortened(item, n.late))}. The exact length shows here at Go.`);
      else if (length) out.push(`Set the ProPresenter timer to ${minutes(length)}${b.lengths[item.id] === undefined ? "" : ", changed from the plan"}.`);
    }
    const fade = lights ? cueFor(b, item, station)?.fade : null;
    if (fade) out.push(`${fade} second fade`);
    if (lights && b.bsl && !item.after) out.push("Keep the BSL light on.");
    if (station === "sound" && item.people.length) out.push(`On mic: ${item.people.join(", ")}`);
    return out;
  };
  const its = ITS[station];
  const will = view.go_will.filter(([s]) => s === its).map(([, w]) => w);
  const hand = view.by_hand.filter(([s]) => s === its).map(([, w]) => w);
  const went = b.fired.filter((f) => f.system === its);
  const part = (label: string, item: Item, big: boolean) => {
    const cue = cueWords(b, item, station);
    return (
      <div className="col" style={{ gap: 3 }}>
        <span className="label">{label}, {tidy(item.name).name}</span>
        <span className={`${big ? "cue" : "name"}${!cue.known ? " soon" : cue.stay ? " dim" : ""}`} style={big ? undefined : { fontWeight: 400 }}>{cue.text}</span>
        {!cue.stay && extras(item).map((x) => <span key={x} className="lines">{x}</span>)}
        {item === n.next && will.map((w) => <span key={w} className="soft">Go does this: {w}</span>)}
        {item === n.next && hand.map((w) => <span key={w} className="soon">By hand: Go can't do &quot;{w}&quot;</span>)}
        {item === n.now && went.map((f) => <span key={f.id} className={f.state === "failed" ? "act" : "fine"}>{f.state === "failed" ? `By hand: ${f.what}. ${f.why}` : f.state === "done" ? `Go has done this: ${f.what}` : `Go is doing this: ${f.what}`}</span>)}
        {big && item.comment && <span className="note lines">{item.comment}</span>}
      </div>
    );
  };

  const now = n.now;
  const doNow = !!now && t - b.at.started_ms < DO_NOW_MS && !cueWords(b, now, station).stay;
  // A few-second item isn't a change. Show the one after it, which is.
  const coming = next && cueWords(b, next, station).stay && n.then ? n.then : next;
  const call = b.call && callIsFor(b, station) && b.call.seen.includes(station) ? b.call : null;
  const g = view.gear;
  const bsl = g.lights?.up ? (g.lights.data.looks.find((l) => /\bbsl\b/i.test(l.name))?.on ?? null) : null;
  const panel = station === "screen" && g.slides ? <SlidesPanel view={view} t={t} />
    : station === "sound" && g.desk ? <DeskPanel view={view} />
    : station === "cameras" && (g.switcher || g.cameras || g.stream) ? <CamerasPanel view={view} />
    : lights && g.lights ? <LightsPanel view={view} /> : null;
  const lists = b.checklists[station];
  const todo = doneOf(b, station, b.at.phase === "ended" ? "after" : "before");
  const quiet = b.at.phase === "ended" || (b.at.phase === "before" && !b.rehearsal);

  return (
    <main>
      <OrderPane b={b} n={n} />
      <div className="centre">
        <Head n={n} b={b} t={t} />
        {call && <div className="strip"><Icon name="warn" size={15} /><b>{call.text}</b></div>}
        {lights && b.bsl && bsl === false && b.at.phase === "running" && <div className="strip act" role="alert"><Icon name="warn" size={15} /><span>The BSL light is off. Deaf people can't follow the service without it.</span></div>}
        {lights && <LightsTimeline bsl={bsl} b={b} n={n} t={t} locked={view.role !== "clock" && !b.rehearsal && (b.at.phase === "running" || !view.link.up)} />}
        {station === "sound" && <LoudnessPanel view={view} />}
        <div className={`body${panel ? " brief" : ""}`} style={panel ? undefined : { gap: 24 }}>
          {now && <div className={doNow ? "do now" : "do"}>{part(doNow ? "Do now" : "Now", now, true)}</div>}
          {coming && part(coming === next ? "Next" : `After ${tidy(next?.name ?? "").name}`, coming, !now)}
          {!panel && !lights && n.then && n.then !== coming && part("Then", n.then, false)}
          {quiet && lists && !panel && <Checklist b={b} station={station} when={b.at.phase === "ended" ? "after" : "before"} />}
        </div>
        {panel}
        <div className="foot">
          <span className="grow">{quiet && panel && lists && todo[1] > 0 && <span className={todo[0] === todo[1] ? "fine" : "soon"}>{todo[0]} of {todo[1]} done on your checklist</span>}</span>
          {ready === "yes" ? <><State tone="fine" icon="tick">You said ready</State><button type="button" className="btn big" disabled={!open} onClick={() => say("no")}>Not ready after all</button></>
            : asked ? <>{ready === "no" ? <State tone="soon" icon="warn">You said not ready</State> : <button type="button" className="btn big" disabled={!open} onClick={() => say("no")}>Not ready</button>}
              <button type="button" className="btn big main" style={{ minWidth: 190, minHeight: 50 }} disabled={!open} onClick={() => say("yes")}>I'm ready<span className="key">R</span></button></>
            : next && <><span className="dim">No need to answer for this one.</span>{ready === "no" ? <State tone="soon" icon="warn">You said not ready</State> : <button type="button" className="btn big" disabled={!open} onClick={() => say("no")}>Not ready</button>}</>}
        </div>
      </div>
      <Messages view={view} station={station} />
    </main>
  );
}
