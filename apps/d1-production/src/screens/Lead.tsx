// The Tech Lead's screen: the running order, what each team does next, and the
// only Go in the building. At this stage Go moves the plan and fires nothing.

import { useEffect, useState } from "react";
import { Icon, StationIcon } from "../icons.tsx";
import { act, ask } from "../lib/bridge.ts";
import { clock, lateWords, minutes, reckon, roughly, shortened, type Now } from "../lib/time.ts";
import { STATION_NAME, TEAMS, type Booth, type Station, type View } from "../lib/types.ts";
import { cueWords, details, Head, Messages, MOD, OrderPane, State, stationsHere, useKeys, type TextSize } from "../parts.tsx";

function ReadyState({ b, station }: { b: Booth; station: Station }) {
  const ready = b.ready[station];
  if (ready === "yes") return <State tone="fine" icon="tick">Ready</State>;
  if (ready === "no") return <State tone="soon" icon="warn">Not ready</State>;
  return stationsHere(b).includes(station) ? <State tone="soon" icon="wait">Waiting</State> : <span className="dim">Not here</span>;
}

/** Before a talk that will start late: give it all its time, or finish on time. */
function TalkChoice({ b, n }: { b: Booth; n: Now }) {
  const talk = n.next;
  if (!talk?.talk || !talk.seconds || n.late < 60 || b.at.phase !== "running") return null;
  const choice = b.talk_choice[talk.id] ?? "full";
  const short = shortened(talk, n.late);
  const planned = n.plannedFinish ?? 0;
  const pick = (c: "full" | "on_time") => act({ do: "talk_length", item_id: talk.id, choice: c });
  return (
    <div className="strip soon" role="group" aria-label="How long is the talk?">
      <Icon name="warn" size={15} /><span className="grow">{talk.name} will start {roughly(n.late)} late.</span>
      <button type="button" className={`btn${choice === "full" ? " on" : ""}`} aria-pressed={choice === "full"} onClick={() => pick("full")}>Full {minutes(talk.seconds)}, finish {clock(planned + n.late * 1000)}</button>
      <button type="button" className={`btn${choice === "on_time" ? " on" : ""}`} aria-pressed={choice === "on_time"} onClick={() => pick("on_time")}>About {roughly(short)}, finish {clock(planned + (n.late - (talk.seconds - short)) * 1000)}</button>
    </div>
  );
}

export function Lead({ view, t, size }: { view: View; t: number; size: TextSize }) {
  const b = view.booth;
  const n = reckon(b, t);
  const [picked, pick] = useState<number | null>(null);
  useEffect(() => pick(null), [b.at.item_id, b.plan?.id]);
  const running = b.at.phase === "running";
  const locked = t < b.go_locked_until;
  const go = () => {
    if (b.at.phase !== "ended" && !locked && (n.next || running)) void act({ do: "go", from: b.at.item_id });
  };
  const canUndo = !!b.undo && t <= b.undo.until_ms;
  const pause = () => act({ do: "pause", on: !b.at.paused_at });
  useKeys({ "mod+enter": go, "mod+z": canUndo ? () => void act({ do: "undo_go" }) : undefined, p: running ? () => void pause() : undefined, escape: () => pick(null) });

  const chosen = n.stops.find((i) => i.id === picked) ?? null;
  const item = chosen ?? n.next ?? n.now;
  const to = chosen ? n.stops.indexOf(chosen) : -1;
  const from = running ? n.index : n.next ? n.stops.indexOf(n.next) - 1 : -1;
  const skips = to > from + 1 ? to - from - 1 : 0;
  const canJump = chosen && chosen.id !== n.now?.id && chosen.id !== n.next?.id && b.at.phase !== "ended";
  const waiting = stationsHere(b).filter((s) => b.ready[s] !== "yes");
  const last = b.at.done.at(-1);

  return (
    <>
      {view.waiting.map((w) => (
        <div className="strip" key={w.number}><Icon name="phone" size={15} /><span className="grow">{w.name}'s phone wants to join. It should show <b className="num">{w.number}</b>.</span>
          <button type="button" className="btn" onClick={() => ask({ ask: "answer_phone", number: w.number, yes: false })}>No</button>
          <button type="button" className="btn main" onClick={() => ask({ ask: "answer_phone", number: w.number, yes: true })}>Let them in</button></div>
      ))}
      <TalkChoice b={b} n={n} />
      <main>
        <OrderPane b={b} n={n} size={size} picked={picked} onPick={pick} />
        <div className="centre">
          <Head n={n} b={b} t={t} />
          <div className="body">
            {b.at.phase === "ended" && !chosen ? <p className="soft">{last && n.plannedFinish ? `Finished ${clock(last.ended_ms)}, ${lateWords((last.ended_ms - n.plannedFinish) / 1000).toLowerCase()}.` : "The service has finished."}</p> : item && (
              <>
                <div className="row">
                  <div className="col grow" style={{ gap: 2 }}><span className="label">{chosen ? "Selected" : n.next ? "Next" : "Now"}</span><span className="name">{item.name}</span><span className="soft">{details(item)}</span></div>
                  {canJump && <div className="row">{skips > 0 && <span className="soft">Skips {skips}</span>}<button type="button" className="btn big" disabled={locked} onClick={() => act({ do: "jump", item_id: chosen.id })}>Jump here</button></div>}
                </div>
                <div className="teams">
                  {TEAMS.map((s) => {
                    const c = cueWords(b, item, s);
                    return (
                      <div key={s}><span className="row"><StationIcon station={s} size={15} />{STATION_NAME[s]}</span><span className={c.known ? "" : "dim"}>{c.text}</span>
                        <span className="row">{s === "photography" && <button type="button" className={`btn bare${b.photos_held ? " act" : ""}`} aria-pressed={b.photos_held} onClick={() => act({ do: "hold_photos", on: !b.photos_held })}>{b.photos_held ? "Photos stopped" : "Stop photos"}</button>}{!chosen && <ReadyState b={b} station={s} />}</span></div>
                    );
                  })}
                </div>
                {item.comment && <p className="note lines">{item.comment}</p>}
              </>
            )}
          </div>
          <div className="foot">
            {canUndo ? <button type="button" className="btn big" onClick={() => act({ do: "undo_go" })}>Undo Go<span className="key">{MOD} Z</span></button>
              : <button type="button" className="btn big" disabled={!b.at.done.some((d) => !d.skipped)} onClick={() => act({ do: "back" })}>Back</button>}
            <button type="button" className="btn big" disabled={!running} onClick={pause}>{b.at.paused_at ? "Start clock" : "Pause"}</button>
            <span className="grow" />
            {b.at.phase !== "ended" && <>
              {waiting.length > 0 && <span className="soft clip">{waiting.length === 1 ? `Waiting for ${STATION_NAME[waiting[0]!]}` : `Waiting for ${waiting.length} teams`}</span>}
              <button type="button" className="go" disabled={locked || (!n.next && !running)} onClick={go}><b>Go</b><span className="grow clip" style={{ textAlign: "left" }}>{n.next?.name ?? (running ? "Finish the service" : "No plan")}</span><span className="key">{MOD} Enter</span></button>
            </>}
          </div>
        </div>
        <Messages view={view} station="lead" />
      </main>
    </>
  );
}
