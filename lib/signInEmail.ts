// Changing a sign-in email, and the places that keep a copy of it. Server-only
// by use (it needs the service client); the client is passed in, so it's
// unit-tested directly (tests/unit/sign-in-email.spec.ts).
//
// One login is shared by the website admin, Destiny One and the staff portal,
// so whichever of them changes the address has to carry these over too:
//
//   admin_roles.email             the Users page, and where safeguarding,
//                                 design, outage and audit emails are sent
//   hr_staff.email                only when it was the same address; a
//                                 different contact address is theirs to keep
//   design_tickets.assignee_email "Mine" in the design queue, and change alerts
//
// Everything is matched on the auth user's id, so for someone who isn't an
// admin or on staff these simply change nothing.
//
// Left alone on purpose: audit_log, design events and deliverables (a record of
// who it was at the time) and design_tickets.requester_email.
//
// A new way to change a sign-in email must go through here. The unit test fails
// if another file sets one directly.

import { updateLoginEmail } from "@/lib/staffLogins";
import type { createServiceClient } from "@/utils/supabase/service";

type ServiceClient = ReturnType<typeof createServiceClient>;

const sameAddress = (a: string | null | undefined, b: string | null | undefined) =>
  Boolean(a && b) && a!.trim().toLowerCase() === b!.trim().toLowerCase();

/** The address on the account's admin_roles row, where admin alerts go. False if it couldn't be saved. */
export async function setAdminRowEmail(service: ServiceClient, userId: string, email: string): Promise<boolean> {
  const { error } = await service
    .from("admin_roles")
    .update({ email, updated_at: new Date().toISOString() })
    .eq("auth_user_id", userId);
  if (error) console.error("⚠️ admin_roles email update failed:", error.message);
  return !error;
}

export interface CopyOptions {
  /**
   * Change hr_staff.email even if it was a different address. For the staff
   * portal, where that contact address is the very field they're editing.
   */
  staffContact?: boolean;
}

/** Every copy but admin_roles. Best effort: logs what fails and never throws. */
export async function updateEmailCopies(
  service: ServiceClient,
  userId: string,
  from: string | null,
  to: string,
  { staffContact = false }: CopyOptions = {},
): Promise<void> {
  try {
    const { data: staff, error: readError } = await service
      .from("hr_staff")
      .select("id, email")
      .eq("auth_user_id", userId)
      .maybeSingle();
    if (readError) console.error("⚠️ hr_staff email not checked:", readError.message);
    if (staff && (staffContact || sameAddress(staff.email, from))) {
      const { error } = await service.from("hr_staff").update({ email: to }).eq("id", staff.id);
      if (error) console.error("⚠️ hr_staff email not updated:", error.message);
    }
    const { error } = await service
      .from("design_tickets")
      .update({ assignee_email: to })
      .eq("assignee_auth_user_id", userId);
    if (error) console.error("⚠️ design_tickets assignee email not updated:", error.message);
  } catch (err) {
    console.error("⚠️ Copies of a sign-in email not updated:", err);
  }
}

/**
 * Changes the sign-in email and every copy of it. Only call this once the new
 * address has been proven to be theirs: it's confirmed straight away.
 *
 * "failed" means nothing changed. Alerts go to the admin_roles address, so if
 * that can't be saved the sign-in email is put back rather than left disagreeing.
 */
export async function changeSignInEmail(
  service: ServiceClient,
  userId: string,
  from: string | null,
  to: string,
  options: CopyOptions = {},
): Promise<"ok" | "taken" | "failed"> {
  const failure = await updateLoginEmail(service, userId, to);
  if (failure) {
    if (failure.status === 409) return "taken";
    console.error("⚠️ Sign-in email change failed:", failure.message);
    return "failed";
  }

  if (!(await setAdminRowEmail(service, userId, to))) {
    if (from && !(await updateLoginEmail(service, userId, from))) return "failed";
    console.error(`⚠️ admin_roles.email is out of step with the sign-in email for ${userId}`);
  }
  await updateEmailCopies(service, userId, from, to, options);
  return "ok";
}
