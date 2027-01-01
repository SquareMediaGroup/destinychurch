// Each team's cues. Saving for this service is the main button; changing every
// service asks first, and only the Tech Lead can.

import { useEffect, useState } from "react";
import { Icon, StationIcon } from "../icons.tsx";
import { act } from "../lib/bridge.ts";
import { clock, cueFor, noteFor, ownCue } from "../lib/time.ts";
import { STATION_NAME, TEAMS, type Booth, type Item, type Station, type View } from "../lib/types.ts";

function CueBox({ b, item, station, lead, locked }: { b: Booth; item: Item; station: Station; lead: boolean; locked: boolean }) {
  const cue = cueFor(b, item, station);
  const saved = `${item.id}|${cue?.text ?? ""}|${cue?.no_photos ?? false}`;
  const [text, setText] = useState(cue?.text ?? "");
  const [noPhotos, setNoPhotos] = useState(cue?.no_photos ?? false);
  const [sure, setSure] = useState(false);
  useEffect(() => {
    setText(cue?.text ?? "");
    setNoPhotos(cue?.no_photos ?? false);
    setSure(false);
    // Only when what is saved changes, so typing is never wiped.
  }, [saved]); // eslint-disable-line react-hooks/exhaustive-deps
  const changed = text.trim() !== (cue?.text ?? "") || noPhotos !== (cue?.no_photos ?? false);
  const now = { text: text.trim(), no_photos: noPhotos };
  const own = ownCue(b, item, station);
  const note = noteFor(item, station);
  return (
    <section className="panel" aria-label={STATION_NAME[station]}>
      <header><StationIcon station={station} /><h2>{STATION_NAME[station]}</h2></header>
      <form className="in" onSubmit={(e) => { e.preventDefault(); if (changed) void act({ do: "set_cue", item_id: item.id, station, cue: now }); }}>
        <input value={text} disabled={locked} maxLength={160} onChange={(e) => setText(e.target.value)} placeholder="What you do here" aria-label={`${STATION_NAME[station]} cue`} />
        {station === "photography" && <label className="switch"><input type="checkbox" disabled={locked} checked={noPhotos} onChange={(e) => setNoPhotos(e.target.checked)} />No photos</label>}
        {note && <span className="small lines"><b>In ChurchSuite:</b> {note}</span>}
        <span className="small soft">{own ? "Changed for this service" : item.kind ? `Same as every ${item.kind}` : "This item has no type in ChurchSuite"}</span>
        {!locked && (
          <>
            <button type="submit" className="btn main" disabled={!changed}>Save for this service</button>
            {lead && item.kind && (sure
              ? <div className="col"><span className="small">This changes every {item.kind} in every service, except items changed by hand.</span><div className="row"><button type="button" className="btn" onClick={() => setSure(false)}>Cancel</button><button type="button" className="btn solid" onClick={async () => { await act({ do: "set_standard_cue", kind: item.kind, station, cue: now }); if (own) await act({ do: "set_cue", item_id: item.id, station, cue: null }); setSure(false); }}>Yes, every {item.kind}</button></div></div>
              : changed && <button type="button" className="btn" onClick={() => setSure(true)}>Change every {item.kind}</button>)}
            {own && !changed && <button type="button" className="btn" onClick={() => act({ do: "set_cue", item_id: item.id, station, cue: null })}><Icon name="undo" />Back to the standard cue</button>}
          </>
        )}
      </form>
    </section>
  );
}

export function Cues({ view, station, lead }: { view: View; station: Station; lead: boolean }) {
  const b = view.booth;
  const stops = (b.plan?.items ?? []).filter((i) => !i.cue);
  const [id, pick] = useState<number | null>(null);
  const item = stops.find((i) => i.id === id) ?? stops[0];
  const locked = !lead && (b.at.phase === "running" || !view.link.up);
  if (!item) return <main><p className="soft" style={{ padding: 20 }}>Cues go with a plan, and there isn't one yet.</p></main>;
  const shown = lead ? TEAMS : ([station] as const);
  return (
    <main>
      <section className="panel" style={{ flex: "0 0 300px" }} aria-label="Items">
        <header><Icon name="cue" /><h2>This service</h2></header>
        <div className="in">
          {stops.map((i) => (
            <button key={i.id} type="button" className={`item${i.id === item.id ? " picked" : ""}`} aria-pressed={i.id === item.id} onClick={() => pick(i.id)}>
              <span className="t num">{clock(i.planned_ms)}</span><span className="grow"><span className="strong clip" style={{ display: "block" }}>{i.name}</span>
                <span className="small soft">{[i.kind || "No type", shown.filter((s) => !cueFor(b, i, s)).length ? "cue missing" : shown.some((s) => ownCue(b, i, s)) ? "changed" : ""].filter(Boolean).join(", ")}</span></span>
            </button>
          ))}
        </div>
      </section>
      <div className="col grow" style={{ overflow: "auto", gap: 9 }}>
        <div className="strip" style={{ margin: 0 }}>
          <div className="grow"><div className="strong" style={{ fontSize: 17 }}>{item.name}</div><div className="soft small lines">{[item.people.join(", "), item.comment].filter(Boolean).join("\n") || (lead ? "Each team edits its own. You can edit all of them." : "You can edit your own team's cues until the service starts.")}</div></div>
          {locked && <span className="state soft"><Icon name="lock" size={16} />{view.link.up ? "Locked during the service" : "Waiting for the Tech Lead's computer"}</span>}
        </div>
        <div className="cuegrid">{shown.map((s) => <CueBox key={s} b={b} item={item} station={s} lead={lead} locked={locked} />)}</div>
      </div>
    </main>
  );
}
