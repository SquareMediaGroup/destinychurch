// The two API clients, both from the shared package so they can't drift from
// the server's types:
//   api    — /api/app/v1/one/*: chat, the same API the phone app uses.
//   admin  — /api/admin/destiny-one/*: the website's admin API, with the
//            Supabase token as a bearer (cookies don't exist here).

import { createDestinyOneAdminClient, createDestinyOneClient } from "@destiny/shared";
import { config } from "@/lib/config";
import { confirmAction } from "@/lib/locks";
import { apiFetch } from "@/lib/native";
import { accessToken } from "@/lib/supabase";

const options = { baseUrl: config.apiBaseUrl, getAccessToken: accessToken, fetchImpl: apiFetch };

/** `client`, with Touch ID asked for before each of the named calls. */
function protect<C extends object>(client: C, calls: Partial<Record<keyof C, ["people" | "removing", reason: string]>>): C {
  const out = { ...client };
  for (const name of Object.keys(calls) as (keyof C)[]) {
    const call = client[name] as (...args: unknown[]) => Promise<unknown>;
    const [kind, reason] = calls[name]!;
    out[name] = (async (...args: unknown[]) => {
      await confirmAction(kind, reason);
      return call(...args);
    }) as C[keyof C];
  }
  return out;
}

export const api = protect(createDestinyOneClient(options), {
  deleteMessage: ["removing", "delete a message"],
  removeGroupMember: ["removing", "remove someone from a group"],
  leaveGroup: ["removing", "leave a group"],
});

// Escalating a report is left out on purpose: nothing should slow that down.
export const admin = protect(createDestinyOneAdminClient(options), {
  approve: ["people", "approve someone"],
  decline: ["people", "decline someone"],
  updateMember: ["people", "change someone's account"],
  restrict: ["people", "restrict someone"],
  liftRestriction: ["people", "lift a restriction"],
  suspend: ["people", "change someone's account"],
  setCommunityRole: ["people", "change someone's role"],
  setGroupRole: ["people", "change someone's role"],
  updateSettings: ["people", "change the app's settings"],
  removeMessage: ["removing", "remove a message for everyone"],
  removeCommunityMember: ["removing", "remove someone from a community"],
  removeGroupMember: ["removing", "remove someone from a group"],
  updateCommunity: ["removing", "archive or restore a community"],
  updateGroup: ["removing", "archive or restore a group"],
  revokeInvite: ["removing", "withdraw an invite"],
});

export function errorText(err: unknown): string {
  return err instanceof Error ? err.message : "Something went wrong. Please try again.";
}
