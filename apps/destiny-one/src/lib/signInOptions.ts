// How this server wants people to sign in (GET /config → signIn). Older
// servers leave it out: then it's email for everyone, as before.

import { useCallback, useState } from "react";
import { Alert } from "react-native";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import type { D1AppConfig } from "@destiny/shared";
import { api } from "@/lib/api";
import { isAdding } from "@/lib/accounts";
import { signInWithChurchSuite } from "@/lib/auth";
import { keys } from "@/lib/queries";
import { haptic } from "@/lib/haptics";
import { errorMessage, routeFor, useSession } from "@/state/session";

export type SignInOptions = NonNullable<D1AppConfig["signIn"]>;

const FALLBACK: SignInOptions = {
  churchSuite: false,
  emailFor: "everyone",
  join: "link",
  joinUrl: "https://destinytees.churchsuite.com/embed/addressbook/form",
  myChurchSuiteUrl: "https://destinytees.churchsuite.com/my",
};

export function useSignInOptions(): SignInOptions {
  const { data } = useQuery({ queryKey: keys.appConfig, queryFn: () => api.appConfig() });
  return data?.signIn ?? FALLBACK;
}

/** What each `error` the ChurchSuite callback can send back means, in words. */
const REASONS: Record<string, string> = {
  use_email_sign_in: "This account belongs to church staff. Please sign in with your email instead.",
  no_record: "Your ChurchSuite login isn't linked to a person in the church's records yet. Please ask the church office.",
  unavailable: "ChurchSuite isn't responding right now. Please try again in a few minutes.",
  state_mismatch: "That sign-in didn't finish. Please try again.",
  no_code: "That sign-in didn't finish. Please try again.",
};

/** "Sign in with ChurchSuite", start to finish, including "Add account". */
export function useChurchSuiteSignIn(): { start: () => Promise<void>; busy: boolean; error: string | null } {
  const { setMe, finishAdding } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const start = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await signInWithChurchSuite();
      if (result.kind === "cancelled") return;
      if (result.kind === "failed") {
        setError(REASONS[result.reason] ?? "Couldn't sign in with ChurchSuite. Please try again.");
        return;
      }
      if (isAdding()) {
        const added = await finishAdding(result.me);
        if (!added.ok) {
          setError(added.message);
          Alert.alert("Couldn't add that account", added.message);
          return;
        }
      } else setMe(result.me);
      haptic.success();
      if (router.canDismiss()) router.dismissAll();
      router.replace(routeFor(result.me));
    } catch (err) {
      setError(errorMessage(err, "Couldn't sign in with ChurchSuite. Please try again."));
    } finally {
      setBusy(false);
    }
  }, [setMe, finishAdding]);

  return { start, busy, error };
}
