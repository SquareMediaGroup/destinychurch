// A station's list: before, during and after. They start as the church's own
// lists from Destiny One, and the Tech Lead can change them here.

import { useState } from "react";
import { act } from "../lib/bridge.ts";
import { StationIcon } from "../icons.tsx";
import { STATION_NAME, type Booth, type Station, type When } from "../lib/types.ts";

const WHEN: Record<When, string> = { before: "Before the service", during: "During the service", after: "After the service" };
export const doneOf = (b: Booth, s: Station, w: When) => {
  const lines = b.checklists[s]?.[w] ?? [];
  const ticked = new Set(b.ticks[s] ?? []);
  return [lines.filter((l) => ticked.has(l)).length, lines.length] as const;
};

export function Checklist({ b, station, when, edit }: { b: Booth; station: Station; when: When; edit?: boolean }) {
  const [editing, setEditing] = useState<string | null>(null);
  const lines = b.checklists[station]?.[when] ?? [];
  const ticked = new Set(b.ticks[station] ?? []);
  const [done, all] = doneOf(b, station, when);
  return (
    <section aria-label={WHEN[when]} style={{ maxWidth: 760 }}>
      <div className="row" style={{ minHeight: 30 }}><span className="label grow">{WHEN[when]}</span>{all > 0 && <span className={done === all ? "fine" : "dim"}>{done} of {all}</span>}
        {edit && editing === null && <button type="button" className="btn bare" onClick={() => setEditing(lines.join("\n"))}>Edit</button>}</div>
      {editing !== null ? (
        <div className="col"><textarea value={editing} autoFocus onChange={(e) => setEditing(e.target.value)} aria-label="One thing to do on each line" /><div className="row"><span className="dim grow">One thing to do on each line.</span><button type="button" className="btn" onClick={() => setEditing(null)}>Cancel</button><button type="button" className="btn main" onClick={async () => { if (await act({ do: "set_checklist", station, when, lines: editing.split("\n") })) setEditing(null); }}>Save</button></div></div>
      ) : (
        <div className="list">
          {lines.map((l) => <label key={l} className={`tick${ticked.has(l) ? " on" : ""}`}><input type="checkbox" checked={ticked.has(l)} onChange={(e) => act({ do: "tick", station, line: l, on: e.target.checked })} /><span>{l}</span></label>)}
          {lines.length === 0 && <span className="dim">Nothing on this list yet.</span>}
        </div>
      )}
    </section>
  );
}

export function Checklists({ b, station, lead }: { b: Booth; station: Station; lead: boolean }) {
  const all: Station[] = ["lead", "sound", "screen", "cameras", "lights", "photography"];
  const [shown, show] = useState<Station>(station);
  return (
    <main>
      {lead && <section className="pane" aria-label="Teams"><header className="label">Teams</header><div className="in">
        {all.map((s) => { const [d, n] = doneOf(b, s, b.at.phase === "ended" ? "after" : "before"); return <button key={s} type="button" className={`item${shown === s ? " picked" : ""}`} style={{ minHeight: 34 }} aria-pressed={shown === s} onClick={() => show(s)}><StationIcon station={s} size={15} /><span className="grow">{STATION_NAME[s]}</span><span className={n > 0 && d === n ? "fine" : "dim"}>{n ? `${d} of ${n}` : "No list"}</span></button>; })}
      </div></section>}
      <div className="centre"><div className="body" style={{ gap: 26 }}>{(["before", "during", "after"] as When[]).map((w) => <Checklist key={`${shown}-${w}`} b={b} station={lead ? shown : station} when={w} edit={lead} />)}</div></div>
    </main>
  );
}
