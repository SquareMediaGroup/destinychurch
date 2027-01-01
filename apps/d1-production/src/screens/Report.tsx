// How services went against the plan. About the service, never about people.

import { useState } from "react";
import { clock, lateWords, minutes, roughly, ukDate } from "../lib/time.ts";
import { USUAL_LIMIT } from "../gear/Desk.tsx";
import type { Booth, Report as R } from "../lib/types.ts";

/** One thing to change, if the numbers support one. */
function suggestion(all: R[]): string | null {
  if (all.length < 2) return null;
  const recent = all.slice(-6);
  const over = new Map<string, number[]>();
  for (const r of recent) for (const x of r.rows) if (x.planned && !x.skipped) over.set(x.kind, [...(over.get(x.kind) ?? []), x.took - x.planned]);
  const worst = [...over].map(([kind, d]) => ({ kind, often: d.filter((s) => s >= 120).length, n: d.length, by: d.reduce((a, c) => a + c, 0) / d.length })).filter((w) => w.n >= 2 && w.often * 2 >= w.n).sort((a, b) => b.by - a.by)[0];
  return worst ? `${worst.kind || "Items with no type"} ran 2 minutes or more over in ${worst.often} of the last ${worst.n}, by about ${roughly(worst.by)} each time. Plan longer, or plan less.` : null;
}

export function Report({ b }: { b: Booth }) {
  const [at, set] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const r = b.reports.find((x) => x.plan_id === at) ?? b.reports.at(-1);
  if (!r) return <main><div className="centre"><div className="body"><span className="name">No reports yet</span><p className="soft">After a real service finishes, this shows how long each item took against the plan. Rehearsals and practice aren't counted.</p></div></div></main>;
  const late = (r.finished_ms - r.planned_finish_ms) / 1000;
  const rows = r.rows.filter((x) => !x.skipped);
  const most = Math.max(60, ...rows.map((x) => Math.abs(x.took - (x.planned ?? x.took))));
  const tip = suggestion(b.reports);
  const loud = rows.some((x) => x.loudest !== null);
  const limit = b.sound_limit ?? USUAL_LIMIT;
  const words = [`${r.name}, ${ukDate(r.date)}`, `Finished ${clock(r.finished_ms)}, ${lateWords(late).toLowerCase()}. Planned ${clock(r.planned_finish_ms)}.`, "", ...rows.map((x) => `${x.name}: ${x.planned ? `planned ${minutes(x.planned)}, ` : ""}took ${minutes(x.took)}${x.loudest !== null ? `, loudest ${x.loudest} dB` : ""}`)].join("\n");
  return (
    <main>
      <section className="pane" aria-label="Services"><header className="label">Services</header><div className="in">{[...b.reports].reverse().map((x) => <button key={x.plan_id} type="button" className={`item${x === r ? " picked" : ""}`} style={{ minHeight: 34 }} onClick={() => { set(x.plan_id); setCopied(false); }}><span className="grow clip">{x.name}</span><span className="dim num">{ukDate(x.date)}</span></button>)}</div></section>
      <div className="centre"><div className="body">
        <div className="row" style={{ alignItems: "flex-start" }}><div className="col grow" style={{ gap: 2 }}><span className="name">{r.name}</span><span className="soft">Finished {clock(r.finished_ms)}, {lateWords(late).toLowerCase()}. Planned {clock(r.planned_finish_ms)}.</span></div><button type="button" className="btn" onClick={() => void navigator.clipboard.writeText(words).then(() => setCopied(true))}>{copied ? "Copied" : "Copy report"}</button></div>
        {tip && <div className="strip" style={{ borderRadius: 6 }}><span>{tip}</span></div>}
        <div>
          <div className={`took label${loud ? " loudest" : ""}`}><span>Item</span><span>Planned</span><span>Took</span><span>Over or under</span>{loud && <span>Loudest</span>}</div>
          {rows.map((x, i) => { const d = x.planned === null ? 0 : x.took - x.planned; return <div key={i} className={`took${loud ? " loudest" : ""}`}><span className="clip">{x.name}</span><span className="num dim">{x.planned ? minutes(x.planned) : ""}</span><span className="num">{minutes(x.took)}</span><span className="row" style={{ gap: 6 }}>{Math.abs(d) >= 10 && <><i className={d > 0 ? "over" : "under"} style={{ width: `${(Math.abs(d) / most) * 60}%` }} /><span className="num dim">{d > 0 ? "+" : "−"}{minutes(Math.abs(d))}</span></>}</span>{loud && <span className={`num ${x.loudest !== null && x.loudest >= limit ? "act" : "dim"}`}>{x.loudest !== null ? `${x.loudest} dB` : ""}</span>}</div>; })}
        </div>
        {r.calls.length > 0 && <div className="col" style={{ gap: 4 }}><span className="label">Called on the spot</span>{r.calls.map(([ms, c], i) => <span key={i}><span className="dim num">{clock(ms)}</span> {c}</span>)}</div>}
      </div></div>
    </main>
  );
}
