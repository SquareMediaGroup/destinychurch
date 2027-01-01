// What every gear panel starts with: is it there, and may we touch it?

import type { ReactNode } from "react";
import { Icon } from "../icons.tsx";
import { SYSTEM_NAME, SYSTEMS, type Booth, type Gear, type Reading, type System, type View } from "../lib/types.ts";

export const may = (b: Booth, s: System) => b.control.includes(s);

/** Is each system that is set up answering? Cameras count as one. */
export function health(g: Gear): { system: System | "sound"; name: string; up: boolean; problem: string }[] {
  const out: { system: System | "sound"; name: string; up: boolean; problem: string }[] = [];
  for (const s of SYSTEMS) {
    if (s === "cameras") {
      if (!g.cameras) continue;
      const off = g.cameras.filter((c) => !c.reading.up);
      out.push({ system: s, name: SYSTEM_NAME[s], up: off.length === 0, problem: off.map((c) => c.reading.problem ?? `${c.name} isn't answering.`).join(" ") });
    } else if (g[s]) out.push({ system: s, name: SYSTEM_NAME[s], up: g[s].up, problem: g[s].problem ?? "Connecting." });
  }
  if (g.loudness) out.push({ system: "sound", name: "Sound level", up: g.loudness.up, problem: g.loudness.problem ?? "Connecting." });
  return out;
}

export function Panel<T>({ view, system, reading, children }: { view: View; system: System; reading: Reading<T>; children: (data: T, can: boolean) => ReactNode }) {
  const can = may(view.booth, system);
  return (
    <>
      {!reading.up && <div className="strip act" role="status"><Icon name="warn" size={15} /><span className="grow">{reading.problem ?? `Connecting to ${SYSTEM_NAME[system]}.`}</span></div>}
      {reading.up && !can && <div className="strip"><Icon name="lock" size={15} /><span className="grow soft">Watch only. The Tech Lead can allow control of {SYSTEM_NAME[system]} in Gear.</span></div>}
      {children(reading.data, can && reading.up)}
    </>
  );
}

export function Seg<T extends string>({ of, now, pick }: { of: readonly (readonly [T, string])[]; now: T; pick: (t: T) => void }) {
  return <div className="seg" role="group">{of.map(([id, name]) => <button key={id} type="button" aria-pressed={id === now} onClick={() => pick(id)}>{name}</button>)}</div>;
}
