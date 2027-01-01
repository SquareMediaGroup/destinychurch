// Each team's cues. Saving for this service is the plain choice; changing every
// service asks first, and only the Tech Lead can.

import { useEffect, useState } from "react";
import { StationIcon } from "../icons.tsx";
import { act } from "../lib/bridge.ts";
import { cueFor, noteFor, ownCue, reckon } from "../lib/time.ts";
import { STATION_NAME, TEAMS, type Booth, type Item, type Station, type View } from "../lib/types.ts";
import { details, OrderPane, type TextSize } from "../parts.tsx";

function CueRow({ b, item, station, lead, locked }: { b: Booth; item: Item; station: Station; lead: boolean; locked: boolean }) {
  const cue = cueFor(b, item, station);
  const was = { text: cue?.text ?? "", no_photos: cue?.no_photos ?? false };
  const [text, setText] = useState(was.text);
  const [noPhotos, setNoPhotos] = useState(was.no_photos);
  const [sure, setSure] = useState(false);
  useEffect(() => {
    setText(was.text);
    setNoPhotos(was.no_photos);
    setSure(false);
    // Only when what is saved changes, so typing is never wiped.
  }, [item.id, was.text, was.no_photos]); // eslint-disable-line react-hooks/exhaustive-deps
  const now = { text: text.trim(), no_photos: noPhotos, fade: cue?.fade ?? null };
  const changed = now.text !== was.text || now.no_photos !== was.no_photos;
  const own = ownCue(b, item, station);
  const note = noteFor(item, station);
  const reset = () => act({ do: "set_cue", item_id: item.id, station, cue: null });
  return (
    <form style={{ gridTemplateColumns: "calc(112px * var(--k)) minmax(0, 1fr)", alignItems: "start", padding: "10px 0", display: "grid", gap: 12, borderBottom: "1px solid var(--line)" }} onSubmit={(e) => { e.preventDefault(); if (changed) void act({ do: "set_cue", item_id: item.id, station, cue: now }); }}>
      <span className="row" style={{ minHeight: 28 }}><StationIcon station={station} size={15} />{STATION_NAME[station]}</span>
      <div className="col" style={{ gap: 6 }}>
        <input value={text} disabled={locked} maxLength={160} onChange={(e) => setText(e.target.value)} placeholder="No cue" aria-label={`${STATION_NAME[station]} cue`} />
        {station === "photography" && <label className="switch"><input type="checkbox" disabled={locked} checked={noPhotos} onChange={(e) => setNoPhotos(e.target.checked)} />No photos</label>}
        {note && <span className="soft lines">In ChurchSuite: {note}</span>}
        {sure ? <div className="row"><span className="grow">Change every {item.kind}, in every service?</span><button type="button" className="btn" onClick={() => setSure(false)}>Cancel</button><button type="button" className="btn main" onClick={async () => { await act({ do: "set_standard_cue", kind: item.kind, station, cue: now }); if (own) await reset(); setSure(false); }}>Change every {item.kind}</button></div>
          : changed ? <div className="row"><button type="submit" className="btn main">Save for this service</button>{lead && item.kind && <button type="button" className="btn" onClick={() => setSure(true)}>Every {item.kind}</button>}</div>
          : own && !locked && <div className="row"><span className="dim grow">Changed for this service</span><button type="button" className="btn bare" onClick={reset}>Use the usual cue</button></div>}
      </div>
    </form>
  );
}

export function Cues({ view, station, lead, t, size }: { view: View; station: Station; lead: boolean; t: number; size: TextSize }) {
  const b = view.booth;
  const n = reckon(b, t);
  const [id, pick] = useState<number | null>(null);
  const item = n.stops.find((i) => i.id === id) ?? n.next ?? n.stops[0];
  const locked = !lead && (b.at.phase === "running" || !view.link.up);
  return (
    <main>
      <OrderPane b={b} n={n} size={size} picked={item?.id ?? null} onPick={(i) => i && pick(i)} />
      <div className="centre"><div className="body">
        {!item ? <p className="soft">Cues go with a plan, and there isn't one yet.</p> : <>
          <div className="col" style={{ gap: 2 }}><span className="name">{item.name}</span><span className="soft">{details(item)}</span></div>
          {locked && <p className="soft">{view.link.up ? "Cues are locked while the service is running." : "Waiting for the Tech Lead's computer."}</p>}
          <div style={{ borderTop: "1px solid var(--line)", maxWidth: 720 }}>{(lead ? TEAMS : ([station] as const)).map((s) => <CueRow key={s} b={b} item={item} station={s} lead={lead} locked={locked} />)}</div>
          {item.comment && <p className="note lines">{item.comment}</p>}
        </>}
      </div></div>
    </main>
  );
}
