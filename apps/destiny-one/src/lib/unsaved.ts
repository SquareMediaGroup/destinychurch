// Asks before a form with something written in it is thrown away, whether by the
// close button, a swipe down or a swipe back.

import { useEffect } from "react";
import { Alert } from "react-native";
import { usePreventRemove } from "expo-router";

let leaving = false;

/** The form has been sent or saved: call it just before leaving, so it isn't asked about. */
export function doneWithForm() {
  leaving = true;
}

/** `unsaved`: something here would be lost. */
export function useKeepUnsaved(unsaved: boolean) {
  useEffect(() => {
    leaving = false;
    return () => {
      leaving = false;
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
