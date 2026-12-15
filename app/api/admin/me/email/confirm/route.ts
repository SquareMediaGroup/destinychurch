import { NextResponse } from "next/server";
import { confirmAdminEmailChange } from "@/lib/adminEmailChange";
import { confirmDeps } from "@/lib/adminEmailChange.server";
import { emailChangeConfirmSchema } from "@/lib/destinyOne/schemas";
import { signedInAdmin } from "@/lib/twoFactor.server";

// POST /api/admin/me/email/confirm  { ticket, code } → { email }
//
// Step 2: checks the code sent to the new address and changes the sign-in
// email, for the signed-in account only. The session, roles and two-factor
// carry on as they are. The change is written to the audit log by
// recordAudit() in confirmDeps() (lib/adminEmailChange.server.ts).

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const admin = await signedInAdmin();
  if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (admin.level !== "aal2") {
    return NextResponse.json({ error: "Sign in with your authenticator app first." }, { status: 401 });
  }

  const body = emailChangeConfirmSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return NextResponse.json({ error: body.error.issues[0]?.message ?? "That request wasn't valid." }, { status: 400 });
  }

  const result = await confirmAdminEmailChange(
    { id: admin.user.id, email: admin.user.email ?? null },
    body.data,
    confirmDeps(admin),
  );
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ email: result.email });
}
