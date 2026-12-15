import { NextResponse } from "next/server";
import { z } from "zod";
import { startAdminEmailChange } from "@/lib/adminEmailChange";
import { startDeps } from "@/lib/adminEmailChange.server";
import { emailChangeSchema } from "@/lib/destinyOne/schemas";
import { signedInAdmin } from "@/lib/twoFactor.server";

// POST /api/admin/me/email  { email, authenticatorCode } → { ticket }
//
// Step 1 of changing your own sign-in email: checks a fresh code from the
// caller's authenticator app, then emails a 6-digit code to the new address.
// The account is always the session's; nothing in the body names one.
//
// audit-exempt: nothing has changed yet; the confirm route records the change.

export const dynamic = "force-dynamic";

const bodySchema = emailChangeSchema.extend({
  authenticatorCode: z
    .string()
    .transform((v) => v.replace(/\s/g, ""))
    .pipe(z.string().regex(/^\d{6}$/, "Enter the 6-digit code from your authenticator app.")),
});

export async function POST(request: Request) {
  const admin = await signedInAdmin();
  if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (admin.level !== "aal2") {
    return NextResponse.json({ error: "Sign in with your authenticator app first." }, { status: 401 });
  }

  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return NextResponse.json({ error: body.error.issues[0]?.message ?? "That request wasn't valid." }, { status: 400 });
  }

  const result = await startAdminEmailChange(
    { id: admin.user.id, email: admin.user.email ?? null },
    body.data,
    startDeps(admin),
  );
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ ticket: result.ticket });
}
