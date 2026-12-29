// The places that keep a copy of someone's sign-in email. One login is shared
// by the website admin, Destiny One and the staff portal, so whichever of them
// changes the address has to carry these over too:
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

import "server-only";
import type { createServiceClient } from "@/utils/supabase/service";

type ServiceClient = ReturnType<typeof createServiceClient>;

/** The address on the account's admin_roles row, where admin alerts go. False if it couldn't be saved. */
export async function setAdminRowEmail(service: ServiceClient, userId: string, email: string): Promise<boolean> {
  const { error } = await service
    .from("admin_roles")
    .update({ email, updated_at: new Date().toISOString() })
    .eq("auth_user_id", userId);
  if (error) console.error("⚠️ admin_roles email update failed:", error.message);
  return !error;
}

/** Every other copy. Best effort: logs what fails and never throws. */
export async function updateEmailCopies(
  service: ServiceClient,
  userId: string,
  from: string | null,
  to: string,
): Promise<void> {
  try {
    const { data: staff, error: readError } = await service
      .from("hr_staff")
      .select("id, email")
      .eq("auth_user_id", userId)
      .maybeSingle();
    if (readError) console.error("⚠️ hr_staff email not checked:", readError.message);
    if (from && staff?.email?.trim().toLowerCase() === from.trim().toLowerCase()) {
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
