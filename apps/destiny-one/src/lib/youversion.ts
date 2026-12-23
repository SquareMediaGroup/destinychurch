// "Connect YouVersion": a member's own account, for highlights and notes. The
// sign-in opens in the system's secure browser with PKCE; the tokens are kept in
// the Keychain / Keystore, one set per Destiny One account on this phone, and go
// to our server only to be passed on to YouVersion.

import { useCallback } from "react";
import * as Crypto from "expo-crypto";
import * as WebBrowser from "expo-web-browser";
import { useQuery } from "@tanstack/react-query";
import type { D1YouVersionTokens } from "@destiny/shared";
import { api } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import { secureStorage } from "@/lib/secureStorage";
import { useSession } from "@/state/session";

const key = (memberId: string) => `youversion.${memberId}`;
const queryKey = (memberId: string | undefined) => ["youversion", memberId ?? ""];

async function load(memberId: string): Promise<D1YouVersionTokens | null> {
  const raw = await secureStorage.getItem(key(memberId));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as D1YouVersionTokens;
  } catch {
    return null;
  }
}

async function save(memberId: string, tokens: D1YouVersionTokens | null): Promise<void> {
  if (tokens) await secureStorage.setItem(key(memberId), JSON.stringify(tokens));
  else await secureStorage.removeItem(key(memberId));
  queryClient.setQueryData(queryKey(memberId), tokens);
}

/** Forget the connection (Disconnect, or signing out of Destiny One). */
export async function forgetYouVersion(memberId: string): Promise<void> {
  await save(memberId, null);
  queryClient.removeQueries({ queryKey: ["yv"] });
}

/**
 * A working access token, renewing it when it is about to run out. One at a
 * time per account: a chapter asks for highlights and notes together, and
 * renewing twice with the same refresh token can get the second one refused.
 */
const inFlight = new Map<string, Promise<string>>();
function workingToken(memberId: string): Promise<string> {
  let work = inFlight.get(memberId);
  if (!work) {
    work = renewIfNeeded(memberId).finally(() => inFlight.delete(memberId));
    inFlight.set(memberId, work);
  }
  return work;
}

async function renewIfNeeded(memberId: string): Promise<string> {
  const current = await load(memberId);
  if (!current) throw new Error("Connect YouVersion first.");
  if (current.expiresAt - Date.now() > 60_000) return current.accessToken;
  if (!current.refreshToken) {
    await forgetYouVersion(memberId);
    throw new Error("Please connect YouVersion again.");
  }
  const next = await api.youVersionRefresh(current.refreshToken);
  await save(memberId, { ...next, refreshToken: next.refreshToken ?? current.refreshToken, name: next.name ?? current.name });
  return next.accessToken;
}

const urlSafe = (base64: string) => base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const random = () => Array.from(Crypto.getRandomBytes(32), (b) => b.toString(16).padStart(2, "0")).join("");

/** Signs in to YouVersion. False when the member closed the page. */
async function connect(memberId: string): Promise<boolean> {
  const verifier = random();
  const state = random();
  const nonce = random();
  const challenge = urlSafe(await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier, { encoding: Crypto.CryptoEncoding.BASE64 }));
  const { url } = await api.youVersionStart(challenge, state, nonce);
  const result = await WebBrowser.openAuthSessionAsync(url, "destinyone://youversion");
  if (result.type !== "success") return false;
  const back = new URL(result.url).searchParams;
  const code = back.get("code");
  if (back.get("state") !== state || !code) throw new Error("YouVersion didn't sign you in. Please try again.");
  const tokens = await api.youVersionExchange(code, verifier);
  if (tokens.nonce && tokens.nonce !== nonce) throw new Error("YouVersion didn't sign you in. Please try again.");
  await save(memberId, tokens);
  return true;
}

export function useYouVersion() {
  const { me } = useSession();
  const memberId = me?.id;
  const stored = useQuery({ queryKey: queryKey(memberId), queryFn: () => load(memberId!), enabled: !!memberId, staleTime: Infinity, gcTime: Infinity });
  const tokens = stored.data ?? null;

  const accessToken = useCallback(async (): Promise<string> => {
    if (!memberId) throw new Error("Connect YouVersion first.");
    return workingToken(memberId);
  }, [memberId]);

  return {
    tokens,
    accessToken,
    connect: async () => (memberId ? connect(memberId) : false),
    disconnect: async () => {
      if (memberId) await forgetYouVersion(memberId);
    },
  };
}
