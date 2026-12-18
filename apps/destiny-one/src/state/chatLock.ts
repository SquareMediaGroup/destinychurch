// Locked chats: opening one asks for Face ID / Touch ID (or the phone's
// passcode). Once unlocked it stays open to you until the app goes to the
// background, as in WhatsApp.
//
// The lock itself is on the server (D1GroupSummary.locked, POST /groups/:id/lock),
// so it follows you to another phone and the server can keep the message out
// of the chat's push notifications: they still come, saying "New message".
// In the app a locked chat shows "Locked chat" instead of its preview line,
// and press-and-hold shows no peek.

import { AppState } from "react-native";
import * as LocalAuthentication from "expo-local-authentication";
import type { D1GroupSummary } from "@destiny/shared";
import { api } from "@/lib/api";
import { updateGroupSummary } from "@/lib/queries";

const unlocked = new Set<string>();

AppState.addEventListener("change", (state) => {
  if (state === "background") unlocked.clear();
});

/** Open to me right now: not locked, or unlocked since the app last went to the background. */
export function isUnlocked(groupId: string, locked: boolean): boolean {
  return !locked || unlocked.has(groupId);
}

/** Whether this phone has Face ID, Touch ID or a passcode to lock with. */
export async function canLock(): Promise<boolean> {
  try {
    return (await LocalAuthentication.getEnrolledLevelAsync()) !== LocalAuthentication.SecurityLevel.NONE;
  } catch {
    return false;
  }
}

async function confirm(promptMessage: string): Promise<boolean> {
  try {
    const result = await LocalAuthentication.authenticateAsync({ promptMessage, disableDeviceFallback: false });
    return result.success;
  } catch {
    return false;
  }
}

/** Ask for Face ID to open a locked chat. True once it's open to me. */
export async function unlockChat(groupId: string, name: string): Promise<boolean> {
  if (unlocked.has(groupId)) return true;
  if (!(await confirm(`Open ${name}`))) return false;
  unlocked.add(groupId);
  return true;
}

/**
 * Lock or unlock a chat. Both ask for Face ID first, so only the phone's owner
 * can change it; then it applies at once and rolls back if the server says no.
 */
export async function toggleChatLock(g: D1GroupSummary): Promise<boolean> {
  const locking = !g.locked;
  if (!(await confirm(locking ? `Lock ${g.name}` : `Unlock ${g.name}`))) return false;
  if (locking) unlocked.delete(g.id);
  updateGroupSummary(g.id, (x) => ({ ...x, locked: locking }));
  api.lock(g.id, locking).catch(() => updateGroupSummary(g.id, (x) => ({ ...x, locked: g.locked })));
  return true;
}
