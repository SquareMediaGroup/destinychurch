// The whole service as one connected strip: a segment for each item, and the
// looks running from one into the next. Ideas from Daslight's timeline, but
// this one waits for Go instead of running to a clock.

import { useEffect, useRef, useState } from "react";
import { act } from "../lib/bridge.ts";
import { clock, cueFor, minutes, type Now } from "../lib/time.ts";
import { COLOURS, lookColour, timeline } from "../lib/timeline.ts";
import type { Booth, Item } from "../lib/types.ts";

const KEY = "lights-zoom";

function LookEditor({ b, item, locked, close }: { b: Booth; item: Item; locked: boolean; close: () => void }) {
  const cue = cueFor(b, item, "lights");
  const [name, setName] = useState(cue?.text ?? "");
  const [fade, setFade] = useState(cue?.fade?.toString() ?? "");
  const seconds = fade.trim() === "" ? null : Math.min(600, Math.max(0, Math.round(Number(fade)) || 0));
  const changed = name.trim() !== (cue?.text ?? "") || seconds !== (cue?.fade ?? null);
  const colour = name.trim() ? lookColour(b, name) : -1;
  const known = [...new Set((b.plan?.items ?? []).map((i) => cueFor(b, i, "lights")?.text).filter(Boolean))];
  return (
    <form className="editor" onSubmit={(e) => { e.preventDefault(); if (changed) void act({ do: "set_cue", item_id: item.id, station: "lights", cue: { text: name.trim(), no_photos: false, fade: seconds } }); }}>
      <div className="row"><b className="grow clip">{item.name}</b><span className="soft num">{clock(item.planned_ms)}{item.seconds ? `, ${minutes(item.seconds)}` : ""}</span><button type="button" className="btn bare" onClick={close}>Close</button></div>
      <div className="row" style={{ alignItems: "flex-end", gap: 12 }}>
        <label className="field grow">Look<input value={name} disabled={locked} maxLength={160} onChange={(e) => setName(e.target.value)} placeholder="No look yet" list="looks" /></label>
        <datalist id="looks">{known.map((k) => <option key={k} value={k} />)}</datalist>
        <label className="field" style={{ width: 84 }}>Fade (s)<input value={fade} disabled={locked} inputMode="numeric" onChange={(e) => setFade(e.target.value.replace(/\D/g, "").slice(0, 3))} placeholder="None" /></label>
        <div className="row swatches" role="group" aria-label="Colour of this look">{COLOURS.map((c, i) => <button key={c} type="button" aria-label={`Colour ${i + 1}`} aria-pressed={i === colour} disabled={!name.trim()} style={{ background: c }} onClick={() => act({ do: "look_colour", look: name, colour: i })} />)}</div>
        <button type="submit" className="btn main" disabled={locked || !changed}>Save</button>
      </div>
      {locked && <span className="soft">Looks are locked while the service is running. Colours aren't.</span>}
    </form>
  );
}

export function LightsTimeline({ b, n, t, locked, bsl }: { b: Booth; n: Now; t: number; locked: boolean; /** What Titan says: null when it has no such look. */ bsl: boolean | null }) {
  const [zoom, setZoom] = useState(() => Number(localStorage.getItem(KEY)) || 26);
  const [picked, pick] = useState<number | null>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const line = timeline(b, n, t, zoom, 46);
  const item = n.stops.find((i) => i.id === picked);
  const cue = item && cueFor(b, item, "lights");
  const onId = n.now?.id ?? n.next?.id;

  // Keeps now a third of the way in, and lets go while someone looks ahead.
  const looking = useRef(0);
  const focus = line.head ?? line.segments.find((s) => s.item.id === onId)?.x ?? 0;
  const place = Math.round(focus / 4);
  useEffect(() => {
    const box = scroll.current;
    if (box && Date.now() - looking.current > 8000) box.scrollTo({ left: focus - box.clientWidth / 3, behavior: "auto" });
  }, [place, zoom]); // eslint-disable-line react-hooks/exhaustive-deps
  const touched = () => { looking.current = Date.now(); };

  const after = line.segments.find((s) => s.item.after)?.x ?? line.width;
  if (!n.stops.length) return null;
  return (
    <section className="tl" aria-label="Lights through the service">
      <div className="tl-head"><span className="label grow">Looks</span><span className="dim">Zoom</span>
        <input type="range" min={4} max={90} value={zoom} aria-label="Zoom" onChange={(e) => { const z = Number(e.target.value); setZoom(z); localStorage.setItem(KEY, String(z)); looking.current = 0; }} /></div>
      <div className="tl-scroll" ref={scroll} onWheel={touched} onPointerDown={touched}>
        <div className="tl-strip" style={{ width: line.width }}>
          <div className="tl-segs">{line.segments.map((s, i) => (
            <button key={s.item.id} type="button" title={s.item.name} aria-pressed={picked === s.item.id} className={`${i === n.index ? "now" : ""}${b.at.phase === "ended" || i < n.index ? " done" : ""}`} style={{ left: s.x, width: s.w }} onClick={() => pick(picked === s.item.id ? null : s.item.id)}>
              <span className="clip">{s.item.name}</span><span className="dim num clip">{s.item.seconds ? minutes(s.item.seconds) : ""}</span>
            </button>
          ))}</div>
          <div className="tl-looks">{line.looks.map((l, i) => {
            const from = line.looks[i - 1];
            const own = COLOURS[l.colour]!;
            return (
              <button key={l.first.id} type="button" className={l.name ? "" : "none"} title={l.name ?? "No look yet"} style={{ left: l.x, width: l.w, background: l.name ? own : undefined }} onClick={() => pick(l.first.id)}>
                {l.fadeW > 0 && <svg width={l.fadeW} height="100%" viewBox="0 0 10 10" preserveAspectRatio="none" aria-hidden="true">
                  <rect width="10" height="10" fill={from?.name ? COLOURS[from.colour] : "#232325"} /><path d="M0 10L10 0V10Z" fill={own} /><path d="M0 10L10 0" stroke="#fff" strokeWidth="1.5" vectorEffect="non-scaling-stroke" /></svg>}
                <span className="clip" style={{ paddingLeft: Math.min(l.fadeW, l.w / 3) }}>{l.name ?? "No look"}{l.fade ? <small> {l.fade} s fade</small> : null}</span>
              </button>
            );
          })}</div>
          <div className="tl-bsl">{b.bsl && <div className={bsl === false ? "off" : ""} style={{ width: after }}><span>{bsl === false ? "BSL light is OFF" : bsl ? "BSL light is on" : "Keep the BSL light on"}</span></div>}</div>
          {line.head !== null && <div className="tl-now" style={{ left: line.head }} />}
        </div>
      </div>
      {item && <LookEditor key={`${item.id}|${cue?.text}|${cue?.fade}`} b={b} item={item} locked={locked} close={() => pick(null)} />}
    </section>
  );
}
