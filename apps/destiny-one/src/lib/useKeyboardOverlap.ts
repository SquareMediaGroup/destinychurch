// How much of the bottom of the window the iPhone keyboard covers, animated in
// step with it. For a frame that reaches the bottom of the window, that is all
// it needs to pad by, wherever its top is. KeyboardAvoidingView also needs to
// be told where a sheet starts, which isn't known yet when a field focuses as
// the sheet opens, and the button stayed behind the keyboard.

import { useEffect, useState } from "react";
import { Dimensions, Keyboard, Platform, type KeyboardEvent } from "react-native";
import { keyboardCover } from "@/lib/keyboardCover";

/** 0 while the keyboard is away, and always 0 on Android (use KeyboardAvoidingView there). */
export function useKeyboardOverlap(): number {
  const [overlap, setOverlap] = useState(0);
  useEffect(() => {
    if (Platform.OS !== "ios") return;
    const change = (e: KeyboardEvent) => {
      Keyboard.scheduleLayoutAnimation(e);
      setOverlap(keyboardCover(e.endCoordinates, Dimensions.get("window").height));
    };
    const moved = Keyboard.addListener("keyboardWillChangeFrame", change);
    const hidden = Keyboard.addListener("keyboardWillHide", (e) => {
      Keyboard.scheduleLayoutAnimation(e);
      setOverlap(0);
    });
    return () => {
      moved.remove();
      hidden.remove();
    };
  }, []);
  return overlap;
}
