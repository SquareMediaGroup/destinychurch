// The Tech Lead's live screen: what is on, what is next, who is ready, and the
// only Go in the building. At this stage Go moves the plan and fires nothing.

import { useState } from "react";
import { Icon, StationIcon } from "../icons.tsx";
import { act, ask } from "../lib/bridge.ts";
import { clock, lateWords, minutes, reckon, ridingWith, roughly, shortened, type Now } from "../lib/time.ts";
import { STATION_NAME, TEAMS, type Booth, type Station, type View } from "../lib/types.ts";
import { cueWords, Messages, MOD, NowPanel, Progress, State, stationsHere, useKeys } from "../parts.tsx";

function TeamCard({ view, n, station }: { view: View; n: Now; station: Station }) {
  const b = view.booth;
  const at = b.devices.filter((d) => d.station === station && d.online);
  const ready = b.ready[station];
  const cue = cueWords(b, n.next, station);
  const who = at.map((d) => d.person).filter(Boolean).join(", ") || b.plan?.people[station]?.join(", ");
  return (
    <div className={`team${at.length && ready !== "yes" ? " ask" : ""}`}>
      <div className="row" style={{ gap: 6 }}><StationIcon station={station} /><span className="small strong">{STATION_NAME[station]}</span></div>
      {ready === "yes" ? <State tone="fine" icon="tick">Ready</State>
        : ready === "no" ? <State tone="soon" icon="warn">Not ready</State>
        : at.length ? <State tone="soon" icon="wait">No answer</State>
        : <State icon="none">Not here</State>}
      <p className={cue.known ? "" : "soft"}>{cue.text}</p>
      <div className="row small soft" style={{ gap: 5 }}><Icon name="hand" size={15} /><span className="clip">{who ? `${who}, by hand` : "By hand"}</span></div>
    </div>
  );
}

function GoButton({ view, n, t, go }: { view: View; n: Now; t: number; go: () => void }) {
  const b = view.booth;
  const locked = t < b.go_locked_until;
  const here = stationsHere(b);
  const waiting = here.filter((s) => b.ready[s] !== "yes");
  const label = b.at.phase === "before" ? "Start with" : n.next ? "Go to" : "Finish";
  const last = b.at.phase === "running" && !n.next;
  if (b.at.phase === "ended") return <div className="go" style={{ background: "var(--card)", color: "var(--text)" }}><small>Service finished</small><b>Well done, everyone</b></div>;
  return (
    <button type="button" className="go" disabled={locked || (!n.next && !last)} onClick={go}>
      <span className="row" style={{ width: "100%" }}><small className="grow">{locked ? "Locked for 2 seconds" : label}</small>{!locked && <span className="key">{MOD} Enter</span>}</span>
      <b>{last ? "The service" : (n.next?.name ?? "No plan")}</b>
      <small>{last ? "This is the last item." : waiting.length === 0 ? (here.length ? "Everyone here is ready." : "Moves the plan on.") : waiting.length === 1 ? `${STATION_NAME[waiting[0]!]} ${waiting[0] === "lights" || waiting[0] === "cameras" ? "are" : "is"} not ready.` : `${waiting.length} teams not ready.`}</small>
    </button>
  );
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
      <Icon name="warn" className="soon" />
      <div className="grow"><div className="strong">{talk.name} will start {roughly(n.late)} late. How long should it be?</div><div className="soft small">Screen is told which timer to set in ProPresenter when you press Go.</div></div>
      <button type="button" className={`btn${choice === "full" ? " on" : ""}`} aria-pressed={choice === "full"} onClick={() => pick("full")}>Full {minutes(talk.seconds)}, finish {clock(planned + n.late * 1000)}</button>
      <button type="button" className={`btn${choice === "on_time" ? " on" : ""}`} aria-pressed={choice === "on_time"} onClick={() => pick("on_time")}>Shorten to about {roughly(short)}, finish {clock(planned + (n.late - (talk.seconds - short)) * 1000)}</button>
    </div>
  );
}

function CallPanel({ b }: { b: Booth }) {
  const [text, set] = useState("");
  const here = stationsHere(b);
  const call = (words: string) => act({ do: "call", text: words });
  return (
    <section className="panel" aria-label="Call to everyone" style={{ flex: "none" }}>
      <header><Icon name="warn" /><h2>Call to everyone</h2><span className="soft small">Fills every screen until they press Got it</span></header>
      <div className="in" style={{ overflow: "visible" }}>
        {b.call && (
          <div className="row" style={{ flexWrap: "wrap", gap: 12 }}>
            <span className="strong" style={{ fontSize: 20 }}>{b.call.text}</span>
            {here.map((s) => b.call!.seen.includes(s) ? <State key={s} tone="fine" icon="tick">{STATION_NAME[s]}</State> : <State key={s} tone="soon" icon="wait">{STATION_NAME[s]}</State>)}
            <span className="grow" /><button type="button" className="btn" onClick={() => act({ do: "clear_call" })}>Clear it</button>
          </div>
        )}
        <form className="row" onSubmit={async (e) => { e.preventDefault(); if (text.trim() && (await call(text))) set(""); }}>
          <input value={text} maxLength={120} onChange={(e) => set(e.target.value)} placeholder="Such as: put John 3:16 up" aria-label="Call to everyone" />
          <button type="submit" className="btn main" disabled={!text.trim()}>Call it</button>
          {["Last verse twice", "Chorus again", "Straight on"].map((q) => <button key={q} type="button" className="btn" onClick={() => void call(q)}>{q}</button>)}
        </form>
      </div>
    </section>
  );
}

export function Lead({ view, t, openOrder }: { view: View; t: number; openOrder: () => void }) {
  const b = view.booth;
  const n = reckon(b, t);
  const go = () => {
    if (b.at.phase !== "ended" && t >= b.go_locked_until && (n.next || b.at.phase === "running")) void act({ do: "go", from: b.at.item_id });
  };
  const canUndo = !!b.undo && t <= b.undo.until_ms;
  const pause = () => act({ do: "pause", on: !b.at.paused_at });
  const running = b.at.phase === "running";
  useKeys({ "mod+enter": go, "mod+z": canUndo ? () => void act({ do: "undo_go" }) : undefined, p: running ? () => void pause() : undefined });
  const here = stationsHere(b);
  const cols = [["NOW", n.now], ["NEXT", n.next], ["THEN", n.then]] as const;
  return (
    <>
      <div className="nowbar">
        <div className="row">
          <div style={{ flex: "0 0 250px" }}><NowPanel n={n} booth={b} t={t} big /></div>
          <div className="col" style={{ flex: "0 0 150px" }}>
            {canUndo ? <button type="button" className="btn main grow" onClick={() => act({ do: "undo_go" })}>Undo Go<span className="key">{MOD} Z</span></button>
              : <button type="button" className="btn grow" disabled={!b.at.done.some((d) => !d.skipped)} onClick={() => act({ do: "back" })}><Icon name="back" />Back</button>}
            <button type="button" className="btn grow" disabled={!running} onClick={pause}><Icon name={b.at.paused_at ? "play" : "pause"} size={16} />{b.at.paused_at ? "Start clock" : "Pause clock"}</button>
          </div>
          <div className="col grow" style={{ gap: 7 }}>
            <div className="row">
              <span className="strong soft">Next</span><span className="strong clip" style={{ fontSize: 17 }}>{n.next?.name ?? "Nothing after this"}</span>
              {n.next && <span className="soft small clip">{[n.next.kind, n.next.seconds ? minutes(n.next.seconds) : null, `planned ${clock(n.next.planned_ms)}`].filter(Boolean).join(", ")}</span>}
              <span className="grow" />
              {here.length > 0 && <span className={`strong ${here.every((s) => b.ready[s] === "yes") ? "fine" : "soon"}`}>{here.filter((s) => b.ready[s] === "yes").length} of {here.length} teams ready</span>}
            </div>
            <div className="row grow" style={{ gap: 7, alignItems: "stretch" }}>{TEAMS.map((s) => <TeamCard key={s} view={view} n={n} station={s} />)}</div>
          </div>
          <GoButton view={view} n={n} t={t} go={go} />
        </div>
        <Progress n={n} booth={b} />
      </div>

      {view.waiting.map((w) => (
        <div className="strip" key={w.number}>
          <Icon name="phone" /><div className="grow"><span className="strong">{w.name}</span> wants to join. Their phone should show <span className="strong num">{w.number}</span>.</div>
          <button type="button" className="btn" onClick={() => ask({ ask: "answer_phone", number: w.number, yes: false })}>No</button>
          <button type="button" className="btn main" onClick={() => ask({ ask: "answer_phone", number: w.number, yes: true })}>Yes, let them in</button>
        </div>
      ))}
      <TalkChoice b={b} n={n} />

      <main>
        <section className="panel" aria-label="Running order" style={{ flex: "0 0 262px" }}>
          <header><Icon name="lead" /><h2>Running order</h2></header>
          <div className="in">
            {n.stops.slice(Math.max(0, n.index), Math.max(0, n.index) + 7).map((i) => (
              <div key={i.id} className="col" style={{ gap: 4 }}>
                <div className={`item${i.id === n.now?.id ? " now" : i.id === n.next?.id ? " next" : ""}`}><span className="t num">{clock(i.planned_ms)}</span><span className="grow strong clip">{i.name}</span>{i.id === n.now?.id ? <span className="tag now">NOW</span> : i.id === n.next?.id ? <span className="tag next">NEXT</span> : <span className="soft small">{i.seconds ? roughly(i.seconds) : ""}</span>}</div>
                {ridingWith(b, i).map((c) => <div key={c.id} className="rider"><span className="clip">{c.name}</span></div>)}
              </div>
            ))}
            <span className="grow" />
            <button type="button" className="btn" onClick={openOrder}>Whole running order</button>
          </div>
        </section>

        <div className="col grow" style={{ gap: 9 }}>
          <CallPanel b={b} />
          <section className="panel grow" aria-label="What each team is doing">
            <header><Icon name="people" /><h2>What each team is doing</h2>
              <label className="switch small strong" style={{ minHeight: 0 }}><input type="checkbox" checked={b.photos_held} onChange={(e) => act({ do: "hold_photos", on: e.target.checked })} />Stop all photos</label>
            </header>
            <div className="in">
              <div className="matrix">
                <div className="head" />
                {cols.map(([tag, i]) => <div key={tag} className="head">{i && <><span className={`tag ${tag === "NOW" ? "now" : "next"}`}>{tag}</span><span className="clip">{i.name}</span></>}</div>)}
                {TEAMS.map((s) => [
                  <div key={s} className="row strong" style={{ gap: 7 }}><StationIcon station={s} />{STATION_NAME[s]}</div>,
                  ...cols.map(([tag, i]) => { const c = cueWords(b, i, s); return <div key={s + tag} className={`cell${tag === "NOW" && i ? " now" : ""}${c.known ? "" : " soft"}`}>{c.text}</div>; }),
                ])}
              </div>
              {[n.now, n.next].map((i) => i && (i.comment || i.people.length > 0) ? (
                <div key={i.id} className="msg app lines"><span className="strong">{i.name}</span>{i.people.length > 0 && <span className="soft">, {i.people.join(", ")}</span>}{i.comment && `\n${i.comment}`}</div>
              ) : null)}
              {b.at.phase === "ended" && n.plannedFinish && b.at.done.length > 0 && <div className="soft">Finished {clock(b.at.done.at(-1)!.ended_ms)}, {lateWords((b.at.done.at(-1)!.ended_ms - n.plannedFinish) / 1000).toLowerCase()}.</div>}
            </div>
          </section>
        </div>
        <Messages view={view} station="lead" />
      </main>
    </>
  );
}
