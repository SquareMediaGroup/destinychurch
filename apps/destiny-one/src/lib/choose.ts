// "Which one?" after someone presses something: the system action sheet on
// iPhone, an alert on Android (which has no action sheet of its own). Alerts on
// iPhone are for problems and for "are you sure".

import { ActionSheetIOS, Alert, Platform } from "react-native";

export interface Choice {
  label: string;
  run: () => void;
  destructive?: boolean;
}

export function choose(title: string | undefined, choices: Choice[], message?: string) {
  if (Platform.OS === "ios") {
    const red = choices.flatMap((c, i) => (c.destructive ? [i] : []));
    ActionSheetIOS.showActionSheetWithOptions(
      { title, message, options: [...choices.map((c) => c.label), "Cancel"], cancelButtonIndex: choices.length, destructiveButtonIndex: red.length ? red : undefined },
      (i) => choices[i]?.run(),
    );
    return;
  }
  Alert.alert(title ?? "", message, [...choices.map((c) => ({ text: c.label, style: c.destructive ? ("destructive" as const) : ("default" as const), onPress: c.run })), { text: "Cancel", style: "cancel" as const }], { cancelable: true });
}
