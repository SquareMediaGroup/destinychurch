// The Tech Lead's screen: the service as tiles, the next item's cues, who is
// ready, and the only Go in the building.

import { useEffect, useState } from "react";
import { Grid } from "../Grid.tsx";
import { loudTone, USUAL_LIMIT } from "../gear/Desk.tsx";
import { LivePicture, pictureOf } from "../gear/LivePicture.tsx";
import { health, may } from "../gear/shared.tsx";
import { Icon, StationIcon } from "../icons.tsx";
import { act, ask, work } from "../lib/bridge.ts";
import { tidy } from "../lib/kinds.ts";
import { sameName } from "../lib/names.ts";
import { clock, lateWords, minutes, reckon, roughly, shortened, today, ukDate, type Now } from "../lib/time.ts";
import { STATION_NAME, SYSTEM_NAME, TEAMS, type Booth, type Item, type View } from "../lib/types.ts";
import { cueWords, details, Head, Lamps, Messages, MOD, useKeys } from "../parts.tsx";

/** The talk, if it is on or within the next three items. */
const talkAhead = (n: Now) => n.stops.slice(n.index + 1, n.index + 4).find((i) => i.talk) ?? null;

/** A talk that will start late: give it all its time, or finish on time. */
function TalkChoice({ b, n }: { b: Booth; n: Now }) {
  const talk = talkAhead(n);
  if (!talk?.seconds || n.late < 60 || b.at.phase !== "running" || b.at.shift_ms === undefined) return null;
  const choice = b.talk_choice[talk.id] ?? "full";
  const short = shortened(talk, n.late);
  const planned = n.plannedFinish ?? 0;
  const pick = (c: "full" | "on_time") => act({ do: "talk_length", item_id: talk.id, choice: c });
  return (
    <div className="strip soon" role="group" aria-label="How long is the talk?">
      <Icon name="warn" size={15} /><span className="grow">{talk.name} looks like starting {roughly(n.late)} late.</span>
      <button type="button" className={`btn${choice === "full" ? " on" : ""}`} aria-pressed={choice === "full"} onClick={() => pick("full")}>Full {minutes(talk.seconds)}, finish {clock(planned + n.late * 1000)}</button>
      <button type="button" className={`btn${choice === "on_time" ? " on" : ""}`} aria-pressed={choice === "on_time"} onClick={() => pick("on_time")}>About {roughly(short)}, finish {clock(planned + (n.late - (talk.seconds - short)) * 1000)}</button>
    </div>
  );
}

/** The sermon is nearly up, or over: somebody has to tell the preacher. */
function Overrun({ view, b, n }: { view: View; b: Booth; n: Now }) {
  const [done, setDone] = useState<string | null>(null);
  const i = n.now;
  if (!i?.talk || n.left === null || n.left > 300) return null;
  const over = n.left <= 0;
  const key = `${i.id}-${over}`;
  const length = b.lengths[i.id] ?? i.seconds ?? 0;
  // With ProPresenter linked it goes straight on the stage screen. Without, Screen is asked.
  const direct = may(b, "slides") && !!view.gear.slides?.up;
  const words = over ? "Wrap up" : "5 minutes left";
  const show = () => (direct ? work({ system: "slides", act: { slides: "stage_message", text: words } }) : act({ do: "call", text: `Stage screen: ${words.toLowerCase()}`, to: ["screen"] }));
  const more = <button type="button" className="btn" onClick={() => act({ do: "set_length", item_id: i.id, seconds: length + 300 })}>Give 5 more minutes</button>;
  if (done === key) return null;
  return (
    <div className="strip soon" role="alert">
      <Icon name="wait" size={15} /><span className="grow">{over ? `${i.name} is over its time.` : `${i.name} has 5 minutes left.`}</span>
      <button type="button" className="btn main" onClick={async () => { if (await show()) setDone(key); }}>{direct ? `Show "${words}" on the stage screen` : `Ask Screen to show "${words}"`}</button>
      {over && more}
      <button type="button" className="btn bare" onClick={() => setDone(key)}>Leave it</button>
    </div>
  );
}

/** ProPresenter is showing a later item: somebody may have forgotten Go. */
function MovedOn({ view, n, go, jump }: { view: View; n: Now; go: () => void; jump: (i: Item) => void }) {
  const [left, leave] = useState("");
  const s = view.gear.slides;
  const p = view.gear.tracks;
  // Playback says so first: its song starts before the first slide changes.
  const song = p?.up && p.data.song && p.data.at > view.booth.at.started_ms ? p.data.song : null;
  const open = s?.up && s.data.showing ? s.data.open_name : "";
  const name = song && !(n.now && sameName(n.now.name, song)) ? song : open;
  if (view.booth.at.phase !== "running" || !name || left === name) return null;
  if (n.now && sameName(n.now.name, name)) return null;
  const at = n.stops.slice(n.index + 1, n.index + 5).find((i) => sameName(i.name, name));
  if (!at) return null;
  return <div className="strip"><Icon name="screen" size={15} /><span className="grow">{name === song ? "Playback has started" : "ProPresenter is already on"} <b>{tidy(at.name).name}</b>.</span><button type="button" className={`btn${at.id === n.next?.id ? " main" : ""}`} onClick={() => (at.id === n.next?.id ? go() : jump(at))}>{at.id === n.next?.id ? "Go to it" : "Jump to it"}</button><button type="button" className="btn bare" onClick={() => leave(name)}>Not yet</button></div>;
}

/** What Go couldn't do, and what it will rely on next time. */
function GearStrips({ view }: { view: View }) {
  const b = view.booth;
  const stage = view.gear.slides?.up ? view.gear.slides.data.stage_message : "";
  const failed = b.fired.filter((f) => f.state === "failed");
  const down = health(view.gear).filter((h) => !h.up && b.on_go.some((s) => s === h.system));
  return (
    <>
      {failed.map((f) => <div key={f.id} className="strip act" role="alert"><Icon name="warn" size={15} /><span><b>Do this by hand:</b> {f.what}. {SYSTEM_NAME[f.system]} didn't take it. {f.why}</span></div>)}
      {stage && may(b, "slides") && <div className="strip"><Icon name="screen" size={15} /><span className="grow">The stage screen says <b>{stage}</b>.</span><button type="button" className="btn" onClick={() => work({ system: "slides", act: { slides: "clear_stage" } })}>Clear it</button></div>}
      {down.map((h) => <div key={h.system} className="strip soon"><Icon name="warn" size={15} /><span>{h.name} isn't answering, so Go won't work it. {h.problem}</span></div>)}
    </>
  );
}

/** Things worth knowing before they matter. */
function Warnings({ view, t }: { view: View; t: number }) {
  const b = view.booth;
  const others = b.devices.filter((d) => !d.phone && d.id !== view.device);
  const alone = b.at.phase === "running" && others.length > 0 && others.every((d) => !d.online);
  return (
    <>
      {view.not_saving && <div className="strip act"><Icon name="warn" size={15} /><span>This computer can't save. Check its disk isn't full. If it restarts, the service could go back.</span></div>}
      {alone && <div className="strip act"><Icon name="warn" size={15} /><span>Every other computer has dropped off. If it is the network, Screen may take over Go: agree on the headsets who has it.</span></div>}
      {view.stand_in_ready === false && <div className="strip soon"><Icon name="warn" size={15} /><span>The Screen computer couldn't be reached if it had to take over. Allow D1 Production through its firewall, for private networks.</span></div>}
      {b.plan && b.plan.date !== today(t) && b.at.phase === "before" && !b.rehearsal && <div className="strip soon"><Icon name="warn" size={15} /><span>This plan is for {ukDate(b.plan.date)}, not today. Running it is practice.</span></div>}
      {b.rehearsal && <div className="strip"><Icon name="undo" size={15} /><span className="grow">Rehearsal. Cues stay open, and everything but them is wiped when it ends.</span><button type="button" className="btn" onClick={() => act({ do: "rehearse", on: false })}>End rehearsal</button></div>}
      {view.waiting.map((w) => (
        <div className="strip" key={w.number}><Icon name="phone" size={15} /><span className="grow">{w.name} wants to join {w.host ? "as the online host" : "with a phone, for photography"}. It should show <b className="num">{w.number}</b>.</span>
          <button type="button" className="btn" onClick={() => ask({ ask: "answer_phone", number: w.number, yes: false })}>No</button>
          <button type="button" className="btn main" onClick={() => ask({ ask: "answer_phone", number: w.number, yes: true })}>Let them in</button></div>
      ))}
    </>
  );
}

export function Lead({ view, t }: { view: View; t: number }) {
  const b = view.booth;
  const n = reckon(b, t);
  const [picked, pick] = useState<number | null>(null);
  useEffect(() => pick(null), [b.at.item_id, b.plan?.id]);
  const running = b.at.phase === "running";
  // Only ever 2 seconds, even if this computer's time is put back.
  const left = b.go_locked_until - t;
  const locked = left > 0 && left <= 2000;
  const go = () => {
    if (b.at.phase !== "ended" && !locked && (n.next || running)) void act({ do: "go", from: b.at.item_id });
  };
  const onStream = view.gear.switcher?.up ? pictureOf(view, view.gear.switcher.data.live) : null;
  const loud = view.gear.loudness;
  const limit = b.sound_limit ?? USUAL_LIMIT;
  const canUndo = !!b.undo && t <= b.undo.until_ms;
  const went = b.at.done.filter((d) => !d.skipped).at(-1);
  const before = went ? (n.stops.find((i) => i.id === went.item_id) ?? null) : null;
  const pause = () => act({ do: "pause", on: !b.at.paused_at });
  const step = (by: number) => {
    const at = n.stops.findIndex((i) => i.id === (picked ?? n.now?.id ?? n.next?.id));
    pick(n.stops[Math.min(n.stops.length - 1, Math.max(0, at + by))]?.id ?? null);
  };
  useKeys({ "mod+enter": go, "mod+z": canUndo ? () => void act({ do: "undo_go" }) : undefined, p: running ? () => void pause() : undefined, escape: () => pick(null), arrowright: () => step(1), arrowleft: () => step(-1) });

  const chosen = n.stops.find((i) => i.id === picked) ?? null;
  const item = chosen ?? n.next;
  const to = chosen ? n.stops.indexOf(chosen) : -1;
  const from = running ? n.index : n.next ? n.stops.indexOf(n.next) - 1 : -1;
  const skips = to > from + 1 ? to - from - 1 : 0;
  const canJump = chosen && chosen.id !== n.now?.id && chosen.id !== n.next?.id && b.at.phase !== "ended";
  const last = b.at.done.at(-1);
  // After a take-over, this person still has their own station to run.
  const own = view.station && view.station !== "lead" ? view.station : null;

  return (
    <>
      <Warnings view={view} t={t} />
      <TalkChoice b={b} n={n} />
      <Overrun view={view} b={b} n={n} />
      <GearStrips view={view} />
      <MovedOn view={view} n={n} go={go} jump={(i) => void act({ do: "jump", item_id: i.id })} />
      <main>
        <div className="centre">
          <header className="label"><span className="clip" style={{ color: "var(--text)" }}>{b.plan?.name ?? "No plan yet"}</span>{b.plan && <span className="dim">{ukDate(b.plan.date)}, {n.stops.length} items</span>}<span className="grow" />
            {health(view.gear).map((h) => <span key={h.system} className={h.up ? "dim" : "act"} title={h.up ? `${h.name} is answering` : h.problem} style={{ display: "inline-flex", gap: 4, alignItems: "center" }}><Icon name={h.up ? "tick" : "cross"} size={12} /><span className={h.up ? "fits" : ""}>{h.name}</span></span>)}
            {b.at.phase === "before" && b.plan && !b.rehearsal && <button type="button" className="btn bare" onClick={() => act({ do: "rehearse", on: true })}>Rehearse</button>}</header>
          <Grid b={b} n={n} picked={picked} onPick={pick} />
          <div className="foot">
            <button type="button" className="btn big" disabled={!canUndo} onClick={() => act({ do: "undo_go" })}>Undo<span className="key">{MOD} Z</span></button>
            <button type="button" className="btn big back" disabled={!before || locked} title={before ? `Back to ${before.name}` : undefined} onClick={() => act({ do: "back" })}><span className="clip">{before ? `Back to ${tidy(before.name).name}` : "Back"}</span></button>
            <button type="button" className="btn big" disabled={!running} onClick={pause}>{b.at.paused_at ? "Start clock" : "Pause"}</button>
            <span className="grow" />
            {b.at.phase !== "ended" && <>
              <Lamps b={b} n={n} />
              <button type="button" className="go" disabled={locked || (!n.next && !running)} onClick={go}><b>Go</b><span className="grow clip" style={{ textAlign: "left" }}>{n.next ? tidy(n.next.name).name : running ? "Finish the service" : "No plan"}</span><span className="key">{MOD} Enter</span></button>
            </>}
          </div>
        </div>
        <aside className="pane inspect" aria-label="Details">
          <div className="upper">
          <Head n={n} b={b} t={t} tight />
          {onStream && <div className="part-of onstream"><LivePicture source={onStream} label="What is on the stream" /><span><span className="label">On the stream</span><br />{view.gear.switcher?.data.sources[view.gear.switcher.data.live]?.name}</span></div>}
          {loud?.up && loud.data.checked && <div className="part-of" style={{ flexDirection: "row", alignItems: "baseline" }}><span className={`name num ${loudTone(loud.data.average, limit)}`}>{loud.data.average} dB</span><span className="soft">{loud.data.average >= limit ? `over the limit of ${limit}` : `limit ${limit}`}</span></div>}
          {own && <div className="part-of" style={{ gap: 2, background: "var(--l4)" }}><span className="label">You're {STATION_NAME[own]} too. Next:</span><b>{cueWords(b, n.next, own).text || "Nothing"}</b></div>}
          {item ? (
            <div className="part-of">
              <div className="row" style={{ alignItems: "flex-start" }}><div className="col grow" style={{ gap: 1 }}><span className="label">{chosen ? "Selected" : "Next"}</span><span className="name" title={item.name}>{tidy(item.name).name}</span><span className="soft">{details(item)}</span></div>{chosen && <button type="button" className="btn bare" onClick={() => pick(null)}>Close</button>}</div>
              {canJump && <button type="button" className="btn big" disabled={locked} onClick={() => act({ do: "jump", item_id: chosen.id })}>{skips > 0 ? `Jump here, skips ${skips}` : "Jump here"}</button>}
              <div className="cues">{TEAMS.map((s) => { const c = cueWords(b, item, s); return <div key={s}><StationIcon station={s} size={15} /><span className="soft">{STATION_NAME[s]}</span><span className={c.known ? (c.stay ? "dim" : "") : "soon"}>{c.text}</span></div>; })}</div>
              {!chosen && view.go_will.length > 0 && <div className="col" style={{ gap: 2 }}><span className="label">Go will also</span>{view.go_will.map(([s, what]) => <span key={s + what}>{what} <span className="dim">{SYSTEM_NAME[s]}</span></span>)}</div>}
              {!chosen && view.by_hand.length > 0 && <div className="col" style={{ gap: 2 }}><span className="label soon">By hand, Go can't do these</span>{view.by_hand.map(([s, what]) => <span key={s}>{what} <span className="dim">{SYSTEM_NAME[s]}</span></span>)}</div>}
              {item.comment && <p className="note lines" style={{ maxHeight: 92, overflow: "auto" }}>{item.comment}</p>}
              <label className="switch"><input type="checkbox" checked={b.photos_held} onChange={(e) => act({ do: "hold_photos", on: e.target.checked })} />Stop all photos</label>
            </div>
          ) : b.at.phase === "ended" && <div className="part-of"><span className="soft">{last && n.plannedFinish ? `Finished ${clock(last.ended_ms)}, ${lateWords((last.ended_ms - n.plannedFinish) / 1000).toLowerCase()}.` : "The service has finished."}</span></div>}
          </div>
          <Messages view={view} station="lead" />
        </aside>
      </main>
    </>
  );
}
