// Accessibility settings the app draws differently for, watched so a change in
// Settings applies at once.

import { useSyncExternalStore } from "react";
import { AccessibilityInfo, Platform } from "react-native";

function watch(read: () => Promise<boolean>, event: "reduceMotionChanged" | "darkerSystemColorsChanged") {
  let on = false;
  const listeners = new Set<() => void>();
  const set = (v: boolean) => {
    if (v === on) return;
    on = v;
    for (const l of listeners) l();
  };
  void read().then(set, () => undefined);
  AccessibilityInfo.addEventListener(event, set);
  const subscribe = (l: () => void) => {
    listeners.add(l);
    return () => listeners.delete(l);
  };
  return { use: () => useSyncExternalStore(subscribe, () => on, () => false), get: () => on };
}

const motion = watch(() => AccessibilityInfo.isReduceMotionEnabled(), "reduceMotionChanged");
// iOS only: "Increase Contrast".
const contrast = watch(() => (Platform.OS === "ios" ? AccessibilityInfo.isDarkerSystemColorsEnabled() : Promise.resolve(false)), "darkerSystemColorsChanged");

/** Reduce Motion, read at animation time. */
export const reduceMotion = motion.get;
/** Reduce Motion, for something that keeps moving on its own. */
export const useReduceMotion = motion.use;
/** Increase Contrast. */
export const useIncreaseContrast = contrast.use;
