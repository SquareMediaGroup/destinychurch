// "Which one?" after someone presses something: the system action sheet on
// iPhone, our own on Android, which has none (components/ChoiceSheet.tsx).
// Alerts are for problems and for "are you sure".

import { ActionSheetIOS, Platform } from "react-native";

export interface Choice {
  label: string;
  run: () => void;
  destructive?: boolean;
}

interface Menu {
  title?: string;
  message?: string;
  choices: Choice[];
}

let current: Menu | null = null;
const listeners = new Set<() => void>();
const show = (menu: Menu | null) => {
  current = menu;
  listeners.forEach((l) => l());
};

/** The menu open now, for ChoiceSheet. Android only. */
export const choiceMenu = {
  get: () => current,
  close: () => show(null),
  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
};

export function choose(title: string | undefined, choices: Choice[], message?: string) {
  if (Platform.OS === "ios") {
    const red = choices.flatMap((c, i) => (c.destructive ? [i] : []));
    ActionSheetIOS.showActionSheetWithOptions(
      { title, message, options: [...choices.map((c) => c.label), "Cancel"], cancelButtonIndex: choices.length, destructiveButtonIndex: red.length ? red : undefined },
      (i) => choices[i]?.run(),
    );
    return;
  }
  show({ title, message, choices });
}
