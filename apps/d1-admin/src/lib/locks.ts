// What asks for Touch ID (or the Mac's password).
//
// The app itself opens straight in. What's locked is:
//   - chats the person has locked: contents hidden until they unlock the chat
//   - the safeguarding pages (Reports, Safeguarding log)
//   - sensitive actions, checked in src/lib/api.ts so no button can skip it
// The last two can be turned off in Settings, which asks for Touch ID too.
//
// This guards against someone else using an open Mac. It's kept on this Mac
// and isn't a permission: the website still checks every request.

import { useEffect, useSyncExternalStore } from "react";
import { authenticate } from "@/lib/native";
import { getPrefs, setPrefs, usePrefs, type Protection } from "@/lib/prefs";

/** Away from the app (window hidden, another app in front, or the Mac asleep) this long, and everything locks again. */
const RELOCK_AFTER_MS = 2 * 60 * 1000;
/** One Touch ID covers the actions that follow it for this long. */
const CONFIRMED_FOR_MS = 2 * 60 * 1000;

const SAFEGUARDING = "safeguarding";
/** Unlocked for now: chat ids, and SAFEGUARDING. */
let open: ReadonlySet<string> = new Set();
let confirmedAt = 0;
const listeners = new Set<() => void>();

function setOpen(next: ReadonlySet<string>) {
  open = next;
  for (const l of listeners) l();
}

function useOpen(): ReadonlySet<string> {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => open,
  );
}

/** macOS puts "D1 Admin is trying to" in front of the reason. */
async function ask(reason: string): Promise<boolean> {
  const ok = await authenticate(reason).catch(() => false);
  if (ok) confirmedAt = Date.now();
  return ok;
}

/** Lock everything again: after time away, and on signing out. */
export function relock() {
  confirmedAt = 0;
  if (open.size) setOpen(new Set());
}

// ── Chats ──

/** Locked and not unlocked for now, so its contents mustn't be shown anywhere. */
export function isChatHidden(id: string): boolean {
  return getPrefs().lockedChats.includes(id) && !open.has(id);
}

/** Re-renders when a chat is locked or unlocked. */
export function useChatLocks() {
  const { lockedChats } = usePrefs();
  const unlocked = useOpen();
  return {
    locked: (id: string) => lockedChats.includes(id),
    hidden: (id: string) => lockedChats.includes(id) && !unlocked.has(id),
  };
}

let lastLocked = { id: "", at: 0 };

/** The person just clicked the padlock, so don't ask them to unlock it straight away. */
export function justLocked(id: string): boolean {
  return lastLocked.id === id && Date.now() - lastLocked.at < 1000;
}

/** Lock a chat, or lock one again that was unlocked for now. */
export function lockChat(id: string) {
  lastLocked = { id, at: Date.now() };
  const { lockedChats } = getPrefs();
  if (!lockedChats.includes(id)) setPrefs({ lockedChats: [...lockedChats, id] });
  setOpen(new Set([...open].filter((x) => x !== id)));
}

export async function unlockChat(id: string) {
  if (await ask("open a locked chat")) setOpen(new Set([...open, id]));
}

/** Stop locking a chat. */
export async function removeChatLock(id: string) {
  if (await ask("remove the lock from a chat")) setPrefs({ lockedChats: getPrefs().lockedChats.filter((x) => x !== id) });
}

// ── Safeguarding pages ──

export function useSafeguardingHidden(): boolean {
  const { protect } = usePrefs();
  return !useOpen().has(SAFEGUARDING) && protect.safeguarding;
}

export async function unlockSafeguarding() {
  if (await ask("open the safeguarding pages")) setOpen(new Set([...open, SAFEGUARDING]));
}

// ── Actions ──

/** Throws if the person doesn't confirm, so the action never starts. */
export async function confirmAction(kind: Exclude<Protection, "safeguarding">, reason: string) {
  if (!getPrefs().protect[kind] || Date.now() - confirmedAt < CONFIRMED_FOR_MS) return;
  if (!(await ask(reason))) throw new Error("That needs Touch ID or your Mac's password. Nothing was changed.");
}

/** Turning protection on is free; turning it off needs the person it protects. */
export async function setProtection(kind: Protection, on: boolean) {
  if (!on && !(await ask("change what Touch ID protects"))) return;
  setPrefs({ protect: { ...getPrefs().protect, [kind]: on } });
}

/** Locks everything again after time away. Mounted once by the app shell. */
export function useRelock() {
  useEffect(() => {
    // Timers stop while the Mac sleeps, so the clock is compared on return
    // rather than counted down.
    let awayAt: number | null = document.hasFocus() ? null : Date.now();
    const away = () => (awayAt ??= Date.now());
    const back = () => {
      if (awayAt !== null && Date.now() - awayAt >= RELOCK_AFTER_MS) relock();
      awayAt = null;
    };
    const onVisibility = () => (document.visibilityState === "hidden" ? away() : back());
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", away);
    window.addEventListener("focus", back);
    // Also while still away, so a window left on show behind another app locks
    // too, and after a sleep with the window in front (a gap in the tick).
    let last = Date.now();
    const tick = setInterval(() => {
      const now = Date.now();
      if (now - last >= RELOCK_AFTER_MS || (awayAt !== null && now - awayAt >= RELOCK_AFTER_MS)) relock();
      last = now;
    }, 15_000);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", away);
      window.removeEventListener("focus", back);
      clearInterval(tick);
    };
  }, []);
}
