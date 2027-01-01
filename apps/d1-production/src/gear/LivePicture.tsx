// A camera's picture over NDI, straight from the network to this computer.

import { useEffect, useState } from "react";
import { bridge } from "../lib/bridge.ts";
import type { View } from "../lib/types.ts";

/** The NDI source that shows the same picture as a switcher input. */
export const pictureOf = (view: View, input: number): string | null => view.gear.pictures?.find((p) => p.input === input && p.source)?.source ?? null;

export function LivePicture({ source, label }: { source: string; label: string }) {
  const [src, set] = useState<string | null>(null);
  const [why, setWhy] = useState("Waiting for the picture.");
  useEffect(() => {
    let gone = false;
    let timer = 0;
    let last: string | null = null;
    const drop = (u: string | null) => u?.startsWith("blob:") && URL.revokeObjectURL(u);
    const next = async () => {
      // One at a time: a slow picture is late, never a queue.
      let wait = 120;
      try {
        const u = await bridge.camera(source);
        if (gone) return void drop(u);
        // The old one goes only once the new one has had time to be drawn.
        const old = last;
        setTimeout(() => drop(old), 500);
        set((last = u));
      } catch (e) {
        if (gone) return;
        set(null);
        setWhy(e instanceof Error ? e.message : String(e));
        wait = 1000;
      }
      timer = window.setTimeout(() => void next(), wait);
    };
    void next();
    return () => {
      gone = true;
      clearTimeout(timer);
      setTimeout(() => drop(last), 500);
    };
  }, [source]);
  return <span className="livepic">{src ? <img src={src} alt={label} /> : <span className="dim">{why}</span>}</span>;
}
