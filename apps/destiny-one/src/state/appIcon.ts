// Which app icon this phone shows (Profile → App icon). The phone itself keeps
// the choice, so nothing is saved here: we ask it, and tell it.
//
// The native side is expo-alternate-app-icons. It's looked up optionally, so a
// build without it (web, or an older development build) hides the setting
// rather than crashing as the app opens.

import { useSyncExternalStore } from "react";
import { requireOptionalNativeModule } from "expo";
import { appIcon, type AppIcon } from "@/lib/appIcons";

interface NativeIcons {
  supportsAlternateIcons: boolean;
  getAppIconName(): string | null;
  setAlternateAppIcon(name: string | null): Promise<string | null>;
}

const native = requireOptionalNativeModule<NativeIcons>("ExpoAlternateAppIcons");

export const canChangeAppIcon = native?.supportsAlternateIcons ?? false;

const read = (): AppIcon => appIcon((canChangeAppIcon && native?.getAppIconName()) || null);

let current: AppIcon | null = null;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Switches the icon. Throws if the phone refused. */
export async function setAppIcon(next: AppIcon): Promise<void> {
  if (!native) throw new Error("This build can't change its icon");
  try {
    await native.setAlternateAppIcon(next.name);
  } finally {
    // What the phone says, not what we asked for: Android reports no error when a switch fails.
    current = read();
    for (const l of listeners) l();
  }
  if (current.key !== next.key) throw new Error("The icon didn't change");
}

export function useAppIcon(): AppIcon {
  return useSyncExternalStore(subscribe, () => (current ??= read()));
}
