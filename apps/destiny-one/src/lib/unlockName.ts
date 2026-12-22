// What this phone unlocks with, by the name its owner knows: "Face ID", "Touch
// ID", or "your passcode" on a phone with neither set up (or an Android phone).

import { useEffect, useState } from "react";
import { Platform } from "react-native";
import * as LocalAuthentication from "expo-local-authentication";

let known = "your passcode";
let asked: Promise<string> | null = null;

function find(): Promise<string> {
  return (asked ??= LocalAuthentication.supportedAuthenticationTypesAsync()
    .then((types) => {
      if (Platform.OS === "ios") {
        if (types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)) known = "Face ID";
        else if (types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)) known = "Touch ID";
      }
      return known;
    })
    .catch(() => known));
}
void find();

export function useUnlockName(): string {
  const [name, setName] = useState(known);
  useEffect(() => {
    let gone = false;
    void find().then((n) => !gone && setName(n));
    return () => {
      gone = true;
    };
  }, []);
  return name;
}
