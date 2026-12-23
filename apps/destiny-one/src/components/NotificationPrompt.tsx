// A10 Notifications explainer — asked in context, the first time someone
// opens a group. Never on first launch. Asked once per device, and only while
// the system can still ask: not when notifications are already on (say, from
// Profile → Notifications), nor once they've been refused for good.
//
// It opens the turn-on-notifications sheet (app/turn-on-notifications.tsx).

import { useCallback } from "react";
import { router, useFocusEffect } from "expo-router";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";

export const ASKED_KEY = "d1.notifAsked";

export function NotificationPrompt({ enabled }: { enabled: boolean }) {
  // Only while the chat is the screen in front, so it never lands on top of another sheet.
  useFocusEffect(
    useCallback(() => {
      if (!enabled) return;
      let gone = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      Promise.all([SecureStore.getItemAsync(ASKED_KEY), Notifications.getPermissionsAsync()])
        .then(([asked, permission]) => {
          if (gone || asked || permission.granted || !permission.canAskAgain) return;
          timer = setTimeout(() => router.push("/turn-on-notifications"), 900);
        })
        .catch(() => undefined);
      return () => {
        gone = true;
        clearTimeout(timer);
      };
    }, [enabled]),
  );
  return null;
}
