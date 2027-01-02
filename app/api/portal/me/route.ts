import { NextResponse } from "next/server";
import { createServiceClient } from "@/utils/supabase/service";
import { readPortalUser } from "@/lib/staffPortalAuth";
import { isValidEmail } from "@/lib/formEmail";
import { ownOrigin } from "@/lib/ownOrigin";
import { sendPortalEmailLink } from "@/lib/portalEmailChange.server";
import { sharedRateLimit } from "@/lib/rateLimit";
import { updateEmailCopies } from "@/lib/signInEmail";

// middleware.ts already confirms the caller is a linked staff member before
// this runs, but readPortalUser() is called again here (not trusted from
// middleware) so this route never depends on request state it can't verify
// itself.
export async function GET() {
  const identity = await readPortalUser();
  if (!identity) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  return NextResponse.json(identity.staff);
}

// Self-service email and name change. The account is always the signed-in one
// (readPortalUser), never one the request names. A new email only gets a link
// sent to it here: the sign-in email, hr_staff.email and the other copies all
// change together once it's confirmed (lib/portalEmailChange.server.ts).
// Name has no auth-side counterpart, so it's a plain hr_staff update scoped
// to identity.staff.id.
export async function PATCH(request: Request) {
  const identity = await readPortalUser();
  if (!identity) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await request.json().catch(() => null);
  const service = createServiceClient();

  if (body?.first_name !== undefined || body?.last_name !== undefined) {
    const first_name = body.first_name?.toString().trim();
    const last_name = body.last_name?.toString().trim();
    if (!first_name || !last_name) {
      return NextResponse.json({ error: "Please enter your first and last name." }, { status: 400 });
    }
    if (first_name.length > 100 || last_name.length > 100) {
      return NextResponse.json({ error: "Please keep each name under 100 characters." }, { status: 400 });
    }
    const { error } = await service.from("hr_staff").update({ first_name, last_name }).eq("id", identity.staff.id);
    if (error) return NextResponse.json({ error: "Could not save your name." }, { status: 500 });
    return NextResponse.json({ success: true });
  }

  // Lower case, as Supabase stores it, so the copies match the sign-in email.
  const email = body?.email?.toString().trim().toLowerCase();
  if (!email || email.length > 254 || !isValidEmail(email)) {
    return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
  }

  // Already the address they sign in with, so there's nothing to prove: this
  // just brings a contact address that had drifted back into line.
  if (email === identity.signInEmail?.toLowerCase()) {
    await updateEmailCopies(service, identity.userId, identity.signInEmail, email, { staffContact: true });
    return NextResponse.json({ success: true, confirm: false });
  }

  if (await sharedRateLimit(`portal:email-change:${identity.userId}`, 5, 60 * 60)) {
    return NextResponse.json({ error: "Too many tries. Please wait an hour and try again." }, { status: 429 });
  }
  const sent = await sendPortalEmailLink(
    { userId: identity.userId, from: identity.signInEmail, to: email },
    ownOrigin(request.headers),
  );
  if (!sent) {
    return NextResponse.json(
      { error: "We couldn't send an email to that address. Check it and try again." },
      { status: 502 },
    );
  }
  return NextResponse.json({ success: true, confirm: true });
}
