// Each team's cues, on the same tiles as Live. Saving is for this service.
// Changing every service is out of the way, asks first, and is the Tech Lead's.

import { useEffect, useRef, useState } from "react";
import { Grid } from "../Grid.tsx";
import { StationIcon } from "../icons.tsx";
import { act } from "../lib/bridge.ts";
import { cueFor, noteFor, ownCue, reckon, stays } from "../lib/time.ts";
import { STATION_NAME, TEAMS, type Booth, type Item, type Station, type View } from "../lib/types.ts";
import { details } from "../parts.tsx";
import { pickable } from "../gear/Cameras.tsx";

function CueRow({ view, b, item, station, lead, locked }: { view: View; b: Booth; item: Item; station: Station; lead: boolean; locked: boolean }) {
  const cue = cueFor(b, item, station);
  const was = { text: cue?.text ?? "", no_photos: cue?.no_photos ?? false, fade: cue?.fade ?? null, source: cue?.source ?? null };
  const [text, setText] = useState(was.text);
  const [noPhotos, setNoPhotos] = useState(was.no_photos);
  const [fade, setFade] = useState(was.fade);
  const [source, setSource] = useState(was.source);
  const [every, setEvery] = useState(false);
  useEffect(() => {
    setText(was.text);
    setNoPhotos(was.no_photos);
    setFade(was.fade);
    setSource(was.source);
    setEvery(false);
    // Only when what is saved changes, so typing is never wiped.
  }, [item.id, was.text, was.no_photos, was.fade, was.source]); // eslint-disable-line react-hooks/exhaustive-deps
  const now = { text: text.trim(), no_photos: noPhotos, fade, source };
  const changed = now.text !== was.text || now.no_photos !== was.no_photos || now.fade !== was.fade || now.source !== was.source;
  const looks = station === "lights" ? (view.gear.lights?.data.looks ?? []) : [];
  const sources = station === "cameras" ? pickable(view.gear.switcher?.data.sources ?? {}) : [];
  const fades = station === "lights" || (station === "cameras" && source !== null);
  const unknown = looks.length > 0 && now.text && !looks.some((l) => l.name.toLowerCase() === now.text.toLowerCase());
  // Picking another tile keeps what was typed, for this service.
  const leaving = useRef<() => void>(() => {});
  leaving.current = () => {
    if (changed && !locked) void act({ do: "set_cue", item_id: item.id, station, cue: now });
  };
  useEffect(() => () => leaving.current(), []);
  const own = ownCue(b, item, station);
  const note = noteFor(item, station);
  const past = b.cues.last_time[item.name.trim().toLowerCase()]?.[station];
  const reset = () => act({ do: "set_cue", item_id: item.id, station, cue: null });
  const save = () => act({ do: "set_cue", item_id: item.id, station, cue: now });
  const kind = item.cue_kind || "item like this";
  return (
    <form className="col" style={{ gap: 6, padding: "9px 0", borderTop: "1px solid var(--line)" }} onSubmit={(e) => { e.preventDefault(); if (changed) void save(); }}>
      <div className="row"><StationIcon station={station} size={15} /><span className="grow">{STATION_NAME[station]}</span>{own && !changed && !locked && <button type="button" className="btn bare" onClick={reset}>Use the usual cue</button>}</div>
      <input value={text} disabled={locked} maxLength={160} onChange={(e) => setText(e.target.value)} placeholder={stays(b, item, station) ? "Stay as you are" : "No cue"} aria-label={`${STATION_NAME[station]} cue`} list={looks.length ? "titan-looks" : undefined} />
      {looks.length > 0 && <datalist id="titan-looks">{looks.map((l) => <option key={l.id} value={l.name} />)}</datalist>}
      {unknown && <span className="dim">No look in Titan has this name, so Go won't play one.</span>}
      {(sources.length > 0 || fades) && <div className="row">
        {sources.length > 0 && <select disabled={locked} value={source ?? ""} onChange={(e) => setSource(e.target.value ? Number(e.target.value) : null)} aria-label="What Go puts on the stream"><option value="">Go doesn't cut</option>{sources.map((s) => <option key={s.id} value={s.id}>Go to {s.name}</option>)}</select>}
        {fades && <select style={{ width: 130 }} disabled={locked} value={fade ?? ""} onChange={(e) => setFade(e.target.value ? Number(e.target.value) : null)} aria-label="Fade"><option value="">{station === "lights" ? "Its own fade" : "Cut"}</option>{[1, 2, 3, 4, 5, 8, 10].map((s) => <option key={s} value={s}>{s} second fade</option>)}</select>}
      </div>}
      {stays(b, item, station) && !own && <span className="dim">Too short to change for, so Live says &quot;Stay as you are&quot;. Save a cue here to change that.</span>}
      {station === "photography" && <label className="switch"><input type="checkbox" disabled={locked} checked={noPhotos} onChange={(e) => setNoPhotos(e.target.checked)} />No photos</label>}
      {note && <span className="soft lines">In ChurchSuite: {note}</span>}
      {!locked && !own && !changed && past && past.text !== was.text && <div className="row"><span className="soft grow">Last time: {past.text}</span><button type="button" className="btn" onClick={() => act({ do: "set_cue", item_id: item.id, station, cue: past })}>Use it</button></div>}
      {changed && !locked && (every
        ? <div className="col"><span>Change it for every {kind}, in every service from now on?</span><div className="row"><button type="button" className="btn" onClick={() => setEvery(false)}>Cancel</button><button type="button" className="btn" onClick={async () => { await act({ do: "set_standard_cue", kind: item.cue_kind, station, cue: now }); if (own) await reset(); }}>Change every {kind}</button></div></div>
        : <div className="row"><button type="submit" className="btn main">Save for this service</button><span className="grow" />{lead && item.cue_kind && <button type="button" className="btn bare" onClick={() => setEvery(true)}>More</button>}</div>)}
    </form>
  );
}

export function Cues({ view, station, lead, t }: { view: View; station: Station; lead: boolean; t: number }) {
  const b = view.booth;
  const n = reckon(b, t);
  // Starts on what is next, then stays where it is put.
  const [id, pick] = useState<number | null>(n.next?.id ?? null);
  const item = n.stops.find((i) => i.id === id) ?? n.next ?? n.stops[0];
  const locked = !lead && !b.rehearsal && (b.at.phase === "running" || !view.link.up);
  const teams = lead ? TEAMS : ([station] as const);
  const gaps = n.stops.filter((i) => teams.some((s) => !cueFor(b, i, s) && !stays(b, i, s))).length;
  return (
    <main>
      <div className="centre">
        <header className="label"><span style={{ color: "var(--text)" }}>{lead ? "Every team's cues" : `${STATION_NAME[station]} cues`}</span><span className="grow" />{n.stops.length > 0 && (gaps ? <span className="soon">{gaps} {gaps === 1 ? "item needs" : "items need"} a cue</span> : <span className="fine">Every item has its cues</span>)}</header>
        <Grid b={b} n={n} picked={item?.id ?? null} onPick={(i) => i && pick(i)} teams={teams} />
      </div>
      <aside className="pane inspect" aria-label="Cues for this item">
        {!item ? <p className="soft" style={{ padding: 12 }}>Cues go with a plan, and there isn't one yet.</p> : <div className="in" style={{ padding: "10px 12px" }}>
          <div className="col" style={{ gap: 1, paddingBottom: 10 }}><span className="name">{item.name}</span><span className="soft">{details(item)}</span>{locked && <span className="soft">{view.link.up ? "Locked while the service is running." : "Waiting for the Tech Lead's computer."}</span>}</div>
          {teams.map((s) => <CueRow key={`${item.id}-${s}`} view={view} b={b} item={item} station={s} lead={lead} locked={locked} />)}
          {item.comment && <p className="note lines" style={{ borderTop: "1px solid var(--line)", paddingTop: 10 }}>{item.comment}</p>}
        </div>}
      </aside>
    </main>
  );
}
