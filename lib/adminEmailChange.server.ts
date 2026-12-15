// Changing your own website-admin sign-in email — the real database, auth and
// email calls behind the rules in lib/adminEmailChange.ts.
//
// Roles, two-factor, HR links, reviewer links and notifications all key on the
// auth user's id, so they follow the account by themselves. What has to be
// carried over is every place that keeps the address itself:
//
//   admin_roles.email             the Users page, and where safeguarding,
//                                 design, outage and audit emails are sent
//   hr_staff.email                only when it was the same address; a
//                                 different contact address is theirs to keep
//   design_tickets.assignee_email "Mine" in the design queue, and change alerts
//
// Left alone on purpose: audit_log, design events and deliverables (a record of
// who it was at the time) and design_tickets.requester_email.

import "server-only";
import { ADMIN_ROLES } from "@/lib/adminRoles";
import { recordAudit } from "@/lib/audit.server";
import { emailChangeSecret } from "@/lib/destinyOne/emailChange.server";
import { OneError, limit } from "@/lib/destinyOne/http";
import { sendEmailCard } from "@/lib/emailCard";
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
    setAdminRowEmail: async (email) => {
      const { error } = await service
        .from("admin_roles")
        .update({ email, updated_at: new Date().toISOString() })
        .eq("auth_user_id", userId);
      if (error) console.error("⚠️ admin_roles email update failed:", error.message);
      return !error;
    },
    updateCopies: async (from, to) => {
      try {
        const { data: staff, error: readError } = await service
          .from("hr_staff")
          .select("id, email")
          .eq("auth_user_id", userId)
          .maybeSingle();
        if (readError) console.error("⚠️ hr_staff email not checked:", readError.message);
        if (staff?.email?.trim().toLowerCase() === from.toLowerCase()) {
          const { error } = await service.from("hr_staff").update({ email: to }).eq("id", staff.id);
          if (error) console.error("⚠️ hr_staff email not updated:", error.message);
        }
        const { error } = await service
          .from("design_tickets")
          .update({ assignee_email: to })
          .eq("assignee_auth_user_id", userId);
        if (error) console.error("⚠️ design_tickets assignee email not updated:", error.message);
      } catch (err) {
        console.error("⚠️ Copies of an admin's email not updated:", err);
      }
    },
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
