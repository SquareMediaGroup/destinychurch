// Changing your own website-admin sign-in email — the rules, with every side
// effect passed in, so they're unit-tested directly
// (tests/unit/admin-email-change.spec.ts). The real effects are wired up in
// lib/adminEmailChange.server.ts.
//
//   1. start   — a fresh code from the authenticator app proves it's really
//                them, then a 6-digit code goes to the new address and the page
//                gets a sealed ticket to send back with it.
//   2. confirm — ticket + emailed code → the sign-in email changes, then the
//                copies of it, then the old address is told.
//
// Why the authenticator code and not the password: the session is already
// aal2, so everyone here has an authenticator app, and the risk left is an
// unlocked, signed-in computer. Browsers fill in passwords on exactly that
// computer; the code is on the person's phone.
//
// The ticket is Destiny One's (lib/destinyOne/emailChange.ts), sealed for a
// different subject: the account AND the email it has now. So a ticket from
// the app's own email change, which asks for no authenticator code, is no good
// here, and a ticket is dead as soon as the email changes by any route.

import { checkTicket, issueTicket, newEmailCode } from "./destinyOne/emailChange";

export interface EmailChangeUser {
  id: string;
  email: string | null;
}

export type EmailChangeFailure = { ok: false; status: number; error: string };
const fail = (status: number, error: string): EmailChangeFailure => ({ ok: false, status, error });

/** Who a ticket is for: see the note at the top. */
export function ticketSubject(user: EmailChangeUser): string {
  return `admin-email:${user.id}:${(user.email ?? "").toLowerCase()}`;
}

const TOO_MANY = "Too many attempts. Wait a few minutes and try again.";
const LOCKED = "Too many wrong codes. Wait 15 minutes, then start again.";

export interface StartDeps {
  secret: string;
  /** False when this account has asked too often. */
  allowed: () => Promise<boolean>;
  /** Checks a code from the caller's own authenticator app. */
  verifyAuthenticator: (code: string) => Promise<boolean>;
  /** Emails the code to the new address. False when the mail service refused it. */
  sendCode: (to: string, code: string) => Promise<boolean>;
}

export async function startAdminEmailChange(
  user: EmailChangeUser,
  input: { email: string; authenticatorCode: string },
  deps: StartDeps,
): Promise<{ ok: true; ticket: string } | EmailChangeFailure> {
  if (input.email === user.email?.toLowerCase()) return fail(400, "That's already your sign-in email.");
  if (!(await deps.allowed())) return fail(429, TOO_MANY);
  if (!(await deps.verifyAuthenticator(input.authenticatorCode))) {
    return fail(400, "That authenticator code didn't work. Check the time on your phone is right, and use the newest code.");
  }

  const code = newEmailCode();
  const ticket = issueTicket(ticketSubject(user), input.email, code, deps.secret);
  if (!(await deps.sendCode(input.email, code))) {
    return fail(502, "We couldn't send an email to that address. Check it and try again.");
  }
  return { ok: true, ticket };
}

export interface ConfirmDeps {
  secret: string;
  allowed: () => Promise<boolean>;
  /** Whether repeated wrong codes have locked this account for now. */
  locked: () => Promise<boolean>;
  /** Counts a wrong code. True when that one locked the account. */
  recordWrongCode: () => Promise<boolean>;
  setSignInEmail: (email: string) => Promise<"ok" | "taken" | "failed">;
  /** The address on the account's admin_roles row, where admin alerts go. */
  setAdminRowEmail: (email: string) => Promise<boolean>;
  /** Everything else that keeps a copy. Best effort: never throws. */
  updateCopies: (from: string, to: string) => Promise<void>;
  /** Tells the old address. Best effort: never throws. */
  notifyOldAddress: (from: string, to: string) => Promise<void>;
  audit: (from: string | null, to: string) => Promise<void>;
}

export async function confirmAdminEmailChange(
  user: EmailChangeUser,
  input: { ticket: string; code: string },
  deps: ConfirmDeps,
): Promise<{ ok: true; email: string } | EmailChangeFailure> {
  // A 6-digit code is only safe if guesses are capped. `allowed` stops a burst
  // and the lockout stops someone patiently guessing around the clock.
  if (!(await deps.allowed())) return fail(429, TOO_MANY);
  if (await deps.locked()) return fail(429, LOCKED);

  const check = checkTicket(input.ticket, ticketSubject(user), input.code, deps.secret);
  if (!check.ok) {
    if (check.reason === "expired") return fail(400, "That code has expired. Start again to get a new one.");
    return (await deps.recordWrongCode())
      ? fail(429, LOCKED)
      : fail(400, "That code isn't right. Check the email and try again.");
  }

  const { email } = check;
  const changed = await deps.setSignInEmail(email);
  // Only said now, to someone who has just proved the address is theirs.
  if (changed === "taken") return fail(409, "That email already has a Destiny Church or Destiny One account. Use a different one.");
  if (changed === "failed") return fail(502, "Couldn't change your email. Please try again.");

  if (!(await deps.setAdminRowEmail(email))) {
    // Alerts (safeguarding included) go to the admin_roles address, so don't
    // leave the two disagreeing: put the sign-in email back.
    const undone = user.email ? await deps.setSignInEmail(user.email) : "failed";
    if (undone === "ok") return fail(502, "Couldn't change your email. Please try again.");
    console.error(`⚠️ admin_roles.email is out of step with the sign-in email for ${user.id}`);
  }

  if (user.email) await deps.updateCopies(user.email, email);
  await deps.audit(user.email, email);
  if (user.email) await deps.notifyOldAddress(user.email, email);
  return { ok: true, email };
}
