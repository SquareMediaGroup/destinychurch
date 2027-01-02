// The sealed link that confirms a staff portal email change. Pure, so it's
// unit-tested directly (tests/unit/portal-email-change.spec.ts); the sending
// and changing is lib/portalEmailChange.server.ts.
//
// Stateless, like Destiny One's code ticket (lib/destinyOne/emailChange.ts) and
// sealed the same way, but marked with its own purpose so neither works as the
// other. It names the address the account has now, so it's dead as soon as the
// sign-in email changes by any route, including by using it.

import { seal, unseal } from "./destinyOne/churchsuite";

export const LINK_TTL_SECONDS = 60 * 60;
const PURPOSE = "portal-email";

export interface EmailLink {
  userId: string;
  from: string | null;
  to: string;
}

export function sealEmailLink(link: EmailLink, secret: string, ttlSeconds = LINK_TTL_SECONDS): string {
  return seal({ purpose: PURPOSE, ...link }, secret, ttlSeconds);
}

/** What the link says, or null when it's expired, forged or for something else. */
export function readEmailLink(token: string, secret: string): EmailLink | null {
  const t = unseal<Record<string, unknown>>(token, secret);
  if (!t || t.purpose !== PURPOSE || typeof t.userId !== "string" || typeof t.to !== "string") return null;
  return { userId: t.userId, from: typeof t.from === "string" ? t.from : null, to: t.to };
}

/**
 * Whether a link can still be used, given the address the account has now.
 * "done" is the same link pressed twice.
 */
export function linkState(link: EmailLink, current: string | null): "good" | "done" | "dead" {
  const now = (current ?? "").toLowerCase();
  if (now === link.to.toLowerCase()) return "done";
  return now === (link.from ?? "").toLowerCase() ? "good" : "dead";
}
