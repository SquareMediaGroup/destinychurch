"use server";

import { redirect } from "next/navigation";
import { confirmPortalEmailChange } from "@/lib/portalEmailChange.server";

// The sealed token from the emailed link is the only authority here: whoever
// has it can read the new inbox. So it works on any device, signed in or not.
export async function confirmEmail(formData: FormData) {
  const result = await confirmPortalEmailChange(formData.get("token")?.toString() ?? "");
  redirect(`/login/confirm-email?result=${result}`);
}
