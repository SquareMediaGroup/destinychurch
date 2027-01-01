// Titan's looks, for the Lights station. They are made and changed in Titan.

import { work } from "../lib/bridge.ts";
import type { Look, View } from "../lib/types.ts";
import { Panel } from "./shared.tsx";

export function LightsPanel({ view }: { view: View }) {
  const r = view.gear.lights;
  if (!r) return null;
  const play = (l: Look) => work({ system: "lights", act: { titan: "play", id: l.id, fade: null } });
  const release = (l: Look) => work({ system: "lights", act: { titan: "release", id: l.id, fade: null } });
  const step = (l: Look, back: boolean) => work({ system: "lights", act: { titan: "step", id: l.id, back } });
  return (
    <section className="gear" aria-label="Avolites">
      <Panel view={view} system="lights" reading={r}>{(d, can) => (
        <>
          <header><span className="label">Looks in {d.show || "Titan"}</span><span className="grow" />{d.dark && <span className="act">The desk is blacked out</span>}{d.master !== null && d.master < 0.98 && <span className="soon">Grand master at {Math.round(d.master * 100)}%</span>}</header>
          <div className="strips">{d.looks.map((l) => (
            <div key={l.id} className={`look${l.on ? " now" : ""}`}>
              <button type="button" disabled={!can} onClick={() => (l.on ? release(l) : play(l))}><b className="clip">{l.name}</b><span className={l.on ? "" : "dim"}>{l.on ? "On. Press to release" : "Press to play"}</span></button>
              {l.kind === "list" && <div className="row"><button type="button" className="btn grow" disabled={!can || !l.on} onClick={() => step(l, true)}>Back</button><button type="button" className="btn grow" disabled={!can} onClick={() => step(l, false)}>Next</button></div>}
            </div>
          ))}{d.looks.length === 0 && <span className="dim">Titan has no looks with names yet.</span>}</div>
        </>
      )}</Panel>
    </section>
  );
}
