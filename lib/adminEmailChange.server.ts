// Changing your own website-admin sign-in email — the real database, auth and
// email calls behind the rules in lib/adminEmailChange.ts.
//
// Roles, two-factor, HR links, reviewer links and notifications all key on the
// auth user's id, so they follow the account by themselves. The places that keep
// the address itself are carried over by lib/signInEmailCopies.server.ts.

import "server-only";
import { ADMIN_ROLES } from "@/lib/adminRoles";
import { recordAudit } from "@/lib/audit.server";
import { emailChangeSecret } from "@/lib/destinyOne/emailChange.server";
import { OneError, limit } from "@/lib/destinyOne/http";
import { sendEmailCard } from "@/lib/emailCard";
import { setAdminRowEmail, updateEmailCopies } from "@/lib/signInEmailCopies.server";
import { updateLoginEmail } from "@/lib/staffLogins";
import { codeLockedUntil, recordWrongCode, type SignedInAdmin } from "@/lib/twoFactor.server";
import { createServiceClient } from "@/utils/supabase/service";
import type { ConfirmDeps, StartDeps } from "@/lib/adminEmailChange";

/** The per-minute limit every server instance shares (lib/destinyOne/http.ts), as a yes/no. */
async function withinLimit(scope: string, userId: string): Promise<boolean> {
  try {
    await limit(scope, userId, 5);
    return true;
  } catch (err) {
    if (err instanceof OneError && err.code === "rate_limited") return false;
    throw err;
  }
}

export function startDeps(admin: SignedInAdmin): StartDeps {
  return {
    secret: emailChangeSecret(),
    allowed: () => withinLimit("admin-email-change", admin.user.id),
    verifyAuthenticator: async (code) => {
      const factor = (admin.user.factors ?? []).find((f) => f.factor_type === "totp" && f.status === "verified");
      if (!factor) return false;
      const { error } = await admin.session.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
      return !error;
    },
    sendCode: (to, code) =>
      sendEmailCard({
        to,
        subject: "Your Destiny Church email change code",
        badge: "Security",
        heading: "Confirm your new email",
        intro:
          "Type this code into your profile on the Destiny Church admin to start signing in with this email. It expires in 15 minutes. If you didn't ask for it, you can ignore this email.",
        rows: [["Code", code]],
      }).catch((err) => {
        console.error("❌ admin email-change code not sent:", err);
        return false;
      }),
  };
}

export function confirmDeps(admin: SignedInAdmin): ConfirmDeps {
  const service = createServiceClient();
  const userId = admin.user.id;
  return {
    secret: emailChangeSecret(),
    allowed: () => withinLimit("admin-email-change-confirm", userId),
    locked: async () => (await codeLockedUntil(service, userId)) !== null,
    recordWrongCode: async () => (await recordWrongCode(service, userId)) !== null,
    setSignInEmail: async (email) => {
      const failure = await updateLoginEmail(service, userId, email);
      if (!failure) return "ok";
      if (failure.status === 409) return "taken";
      console.error("⚠️ Admin email change failed:", failure.message);
      return "failed";
    },
    setAdminRowEmail: (email) => setAdminRowEmail(service, userId, email),
    updateCopies: (from, to) => updateEmailCopies(service, userId, from, to),
    notifyOldAddress: async (from, to) => {
      await sendEmailCard({
        to: from,
        subject: "Your Destiny Church sign-in email was changed",
        badge: "Security",
        heading: "Your email was changed",
        intro:
          "The email you use to sign in to the Destiny Church admin has been changed, and this address no longer works for signing in. If you use the Destiny One app or the staff portal with the same account, it changed there too. If this wasn't you, tell a Super Admin straight away.",
        rows: [
          ["New email", to],
          ["When", new Date().toLocaleString("en-GB", { timeZone: "Europe/London" })],
        ],
      }).catch((err) => console.error("❌ admin email-change notice not sent:", err));
    },
    audit: (from, to) =>
      recordAudit({
        // Passed in rather than read from the session, which now has the new address.
        actor: { id: userId, email: from, roles: ADMIN_ROLES.filter((role) => admin.roles[role]) },
        action: "update",
        section: "account",
        entity: "sign-in email",
        entityId: userId,
        entityLabel: to,
        summary: `${from ?? "An admin"} changed their own sign-in email to ${to}`,
        before: { email: from },
        after: { email: to },
      }),
  };
}
