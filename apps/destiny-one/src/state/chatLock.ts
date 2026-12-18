// Locked chats: opening one asks for Face ID / Touch ID (or the phone's
// passcode). Once unlocked it stays open to you until the app goes to the
// background, as in WhatsApp. Which chats are locked is in chatPrefs.
//
// Locking only covers this app's screens: the chat list shows "Locked chat"
// instead of the preview line, and press-and-hold shows no peek. It doesn't
// hide what push notifications say (that's the phone's Notifications setting).

import { AppState } from "react-native";
import * as LocalAuthentication from "expo-local-authentication";
import { chatPrefs } from "@/state/chatPrefs";

const unlocked = new Set<string>();

AppState.addEventListener("change", (state) => {
  if (state === "background") unlocked.clear();
});

export function isUnlocked(groupId: string): boolean {
  return !chatPrefs.isLocked(groupId) || unlocked.has(groupId);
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

/** Ask for Face ID to open a locked chat. True once it's open to you. */
export async function unlockChat(groupId: string, name: string): Promise<boolean> {
  if (isUnlocked(groupId)) return true;
  if (!(await confirm(`Open ${name}`))) return false;
  unlocked.add(groupId);
  return true;
}

/** Lock or unlock a chat; both ask for Face ID first, so only the phone's owner can change it. */
export async function toggleChatLock(groupId: string, name: string): Promise<boolean> {
  const locking = !chatPrefs.isLocked(groupId);
  if (!(await confirm(locking ? `Lock ${name}` : `Unlock ${name}`))) return false;
  chatPrefs.setLocked(groupId, locking);
  if (locking) unlocked.delete(groupId);
  return true;
}
