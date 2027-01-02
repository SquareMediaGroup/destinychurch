// Changing your own sign-in email from the staff portal.
//
//   1. start   — PATCH /api/portal/me emails a link to the new address.
//                Nothing else changes yet.
//   2. confirm — the button on that link's page (/login/confirm-email) changes
//                the sign-in email and every copy of it, and tells the old
//                address.
//
// Why our own link and not supabase.auth.updateUser({ email }): Supabase
// confirms that one on its own servers and then sends people to the site's home
// page, so nothing here ever learned the address had been confirmed, and the
// copies of it (admin_roles.email above all) kept the old one.

import "server-only";
import { emailChangeSecret } from "@/lib/destinyOne/emailChange.server";
import { sendEmailCard } from "@/lib/emailCard";
import { linkState, readEmailLink, sealEmailLink, type EmailLink } from "@/lib/portalEmailChange";
import { changeSignInEmail } from "@/lib/signInEmail";
import { createServiceClient } from "@/utils/supabase/service";

/** Emails the link to the new address. False when it couldn't be sent. */
export async function sendPortalEmailLink(link: EmailLink, origin: string): Promise<boolean> {
  try {
    const token = sealEmailLink(link, emailChangeSecret());
    return await sendEmailCard({
      to: link.to,
      subject: "Confirm your new Destiny Church email",
      badge: "Staff portal",
      heading: "Confirm your new email",
      intro:
        "Open this link to start signing in to Destiny Church with this email. It works for an hour. If you didn't ask for it, you can ignore this email.",
      rows: [["New email", link.to]],
      ctaHref: `${origin}/login/confirm-email?token=${token}`,
      ctaLabel: "Confirm email",
    });
  } catch (err) {
    console.error("❌ Portal email-change link not sent:", err);
    return false;
  }
}

/** The address a link would change to, or null when the link is no good. */
export function portalEmailLinkAddress(token: string): string | null {
  return readEmailLink(token, emailChangeSecret())?.to ?? null;
}

export type PortalEmailResult = "changed" | "expired" | "taken" | "failed";

export async function confirmPortalEmailChange(token: string): Promise<PortalEmailResult> {
  const link = readEmailLink(token, emailChangeSecret());
  if (!link) return "expired";

  const service = createServiceClient();
  const { data, error } = await service.auth.admin.getUserById(link.userId);
  if (error && error.status !== 404) {
    console.error("⚠️ Portal email change: account not read:", error.message);
    return "failed";
  }
  if (!data?.user) return "expired";
  const current = data.user.email ?? null;
  const state = linkState(link, current);
  if (state === "done") return "changed";
  if (state === "dead") return "expired";

  const result = await changeSignInEmail(service, link.userId, current, link.to, { staffContact: true });
  if (result !== "ok") return result;

  // The change is done; a failed notice mustn't make it look like it wasn't.
  if (current) {
    await sendEmailCard({
      to: current,
      subject: "Your Destiny Church sign-in email was changed",
      badge: "Security",
      heading: "Your email was changed",
      intro:
        "The email you use to sign in to the staff portal has been changed, and this address no longer works for signing in. If you use the Destiny Church admin or the Destiny One app with the same account, it changed there too. If this wasn't you, contact the church office straight away.",
      rows: [["New email", link.to]],
    }).catch((err) => console.error("❌ Portal email-change notice not sent:", err));
  }
  console.log(`📧 Sign-in email changed from the staff portal for auth user ${link.userId}`);
  return "changed";
}
