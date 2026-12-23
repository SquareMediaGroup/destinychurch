// Asks before a form with something written in it is thrown away, whether by the
// close button, a swipe down or a swipe back.

import { useEffect } from "react";
import { Alert } from "react-native";
import { usePreventRemove } from "expo-router";

let leaving = false;
let next: (() => void) | null = null;

/**
 * The form has been sent or saved: call it just before leaving, so it isn't asked about.
 * To open another screen afterwards, pass it as `then`. Pushing straight after
 * router.back() opens it before the form has closed, and it's what closes instead.
 */
export function doneWithForm(then?: () => void) {
  leaving = true;
  next = then ?? null;
}

/** `unsaved`: something here would be lost. */
export function useKeepUnsaved(unsaved: boolean) {
  useEffect(() => {
    leaving = false;
    return () => {
      leaving = false;
      const go = next;
      next = null;
      go?.();
    };
  }, []);
  // `repeat` lifts the block and leaves. Dispatching the action again instead is
  // blocked again, for ever, which closed the app.
  usePreventRemove(unsaved, ({ repeat }) => {
    if (leaving) {
      repeat();
      return;
    }
    Alert.alert("Discard what you've written?", undefined, [
      { text: "Keep editing", style: "cancel" },
      { text: "Discard", style: "destructive", onPress: repeat },
    ]);
  });
}
