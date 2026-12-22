// One thing makes sound at a time. The audio Bible, voice messages, recordings,
// videos and sermons all share the phone's one audio session, so iOS doesn't
// stop one for another: whatever starts calls takeSound(), which pauses the last.

import { Platform } from "react-native";
import { setAudioModeAsync, type AudioMode } from "expo-audio";

/** Every mode is complete: a setting left out goes back to its default, not to what it was. */
export const SOUND = {
  /** Carries on with the phone locked, and past the silent switch. */
  bible: { playsInSilentMode: true, allowsRecording: false, shouldPlayInBackground: true, interruptionMode: "doNotMix" },
  voice: { playsInSilentMode: true, allowsRecording: false, shouldPlayInBackground: false, interruptionMode: "doNotMix" },
  /** Stops other apps' music, and keeps going if the phone locks part-way through (iPhone). */
  recording: { playsInSilentMode: true, allowsRecording: true, shouldPlayInBackground: false, interruptionMode: "doNotMix", ...(Platform.OS === "ios" ? { allowsBackgroundRecording: true } : {}) },
  /** After a recording. */
  resting: { playsInSilentMode: true, allowsRecording: false, shouldPlayInBackground: false, interruptionMode: "mixWithOthers" },
} satisfies Record<string, Partial<AudioMode>>;

let current: { owner: object; pause: () => void } | null = null;

/**
 * `owner` is about to make sound: pause whatever else was, and set the phone up
 * for it. `pause` is how the next one stops this one. Leave `mode` out for a
 * player that manages the session itself (videos, the sermon web page).
 */
export async function takeSound(owner: object, pause: () => void, mode?: Partial<AudioMode>): Promise<void> {
  if (current && current.owner !== owner) {
    try {
      current.pause();
    } catch {
      // It has already gone.
    }
  }
  current = { owner, pause };
  if (mode) await setAudioModeAsync(mode).catch(() => undefined);
}

/** `owner` has gone: there's nothing left to pause. */
export function releaseSound(owner: object) {
  if (current?.owner === owner) current = null;
}
