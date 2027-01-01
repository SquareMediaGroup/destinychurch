// The way to this computer's node: through Tauri in the app, or through the
// development bridge (crates/engine/examples/bridge.rs) in a browser.

import { useEffect, useState } from "react";
import type { Ask, Command, GearAct, View } from "./types.ts";

type Listener = (v: View) => void;
interface Bridge {
  ask(a: Ask): Promise<void>;
  openPlan(link: string): Promise<void>;
  /** A slide's picture, as something an img can show. */
  picture(deck: string, at: number): Promise<string>;
  /** A camera's latest picture over NDI. */
  camera(source: string): Promise<string>;
  watch(on: Listener): void;
  onClosing(f: () => void): void;
  closeAnyway(): void;
}

export const inApp = "__TAURI_INTERNALS__" in window;
export const onMac = navigator.userAgent.includes("Mac");

function tauri(): Bridge {
  const core = import("@tauri-apps/api/core");
  const events = import("@tauri-apps/api/event");
  return {
    async ask(a) {
      const { invoke } = await core;
      await invoke("ask_node", { askFor: a }).catch((e: unknown) => {
        throw new Error(String(e));
      });
    },
    async openPlan(link) {
      await (await core).invoke("open_plan_link", { link }).catch((e: unknown) => {
        throw new Error(String(e));
      });
    },
    async picture(deck, at) {
      const bytes = await (await core).invoke<ArrayBuffer>("slide_picture", { deck, at });
      return URL.createObjectURL(new Blob([bytes], { type: "image/jpeg" }));
    },
    async camera(source) {
      const bytes = await (await core).invoke<ArrayBuffer>("camera_picture", { source }).catch((e: unknown) => {
        throw new Error(String(e));
      });
      return URL.createObjectURL(new Blob([bytes], { type: "image/jpeg" }));
    },
    async watch(on) {
      const { listen } = await events;
      await listen<View>("view", (e) => on(e.payload));
      on(await (await core).invoke<View>("view"));
    },
    async onClosing(f) {
      await (await events).listen("closing", f);
    },
    async closeAnyway() {
      await (await core).invoke("close_anyway");
    },
  };
}

function development(): Bridge {
  const port = Number(new URLSearchParams(location.search).get("bridge")) || 5001;
  const waiting = new Map<number, (error: string | null, data?: string) => void>();
  let ws: WebSocket;
  let listener: Listener = () => {};
  let last: View | null = null; // can arrive before anyone is listening
  let n = 0;
  const open = () => {
    ws = new WebSocket(`ws://127.0.0.1:${port}`);
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data as string) as { view?: View; id?: number; error?: string | null; data?: string };
      if (m.view) listener((last = m.view));
      else if (m.id !== undefined) {
        waiting.get(m.id)?.(m.error ?? null, m.data);
        waiting.delete(m.id);
      }
    };
    ws.onclose = () => setTimeout(open, 1000);
  };
  open();
  return {
    ask: (a) =>
      new Promise((yes, no) => {
        waiting.set(++n, (error) => (error ? no(new Error(error)) : yes()));
        ws.send(JSON.stringify({ id: n, ask: a }));
      }),
    picture: (deck, at) =>
      new Promise((yes, no) => {
        waiting.set(++n, (error, data) => (error || !data ? no(new Error(error ?? "")) : yes(`data:image/jpeg;base64,${data}`)));
        ws.send(JSON.stringify({ id: n, picture: { deck, at } }));
      }),
    camera: (source) =>
      new Promise((yes, no) => {
        waiting.set(++n, (error, data) => (error || !data ? no(new Error(error ?? "")) : yes(`data:image/jpeg;base64,${data}`)));
        ws.send(JSON.stringify({ id: n, picture: { source } }));
      }),
    openPlan: () => Promise.reject(new Error("Plan links open in the app, not in a browser.")),
    watch: (on) => {
      listener = on;
      if (last) on(last);
    },
    onClosing: () => {},
    closeAnyway: () => {},
  };
}

export const bridge: Bridge = inApp ? tauri() : development();

// ── A small line at the bottom for anything that didn't work ────────────────

let sayProblem: (words: string) => void = () => {};
export function useProblem() {
  const [problem, set] = useState<string | null>(null);
  useEffect(() => {
    sayProblem = set;
  }, []);
  useEffect(() => {
    if (!problem) return;
    const t = setTimeout(() => set(null), 6000);
    return () => clearTimeout(t);
  }, [problem]);
  return [problem, () => set(null)] as const;
}

/** Asks, and shows why if the answer is no. Resolves to whether it worked. */
export const ask = (a: Ask) => attempt(() => bridge.ask(a));
export const openPlan = (link: string) => attempt(() => bridge.openPlan(link));
async function attempt(f: () => Promise<void>): Promise<boolean> {
  try {
    await f();
    return true;
  } catch (e) {
    sayProblem(e instanceof Error ? e.message : String(e));
    return false;
  }
}
/** Works a piece of gear, wherever it is plugged in. */
export const work = (a: GearAct) => ask({ ask: "gear", act: a });
export const act = (cmd: Command) => ask({ ask: "do", cmd });

export function useView(): View | null {
  const [view, set] = useState<View | null>(null);
  useEffect(() => void bridge.watch(set), []);
  return view;
}

/** The clock's time, ticking four times a second so no second is skipped. */
export function useTime(offset: number): number {
  const [t, set] = useState(() => Date.now());
  useEffect(() => {
    const i = setInterval(() => set(Date.now()), 250);
    return () => clearInterval(i);
  }, []);
  return t + offset;
}
