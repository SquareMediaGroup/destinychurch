import { NextResponse } from "next/server";
import { requireDestinyOneAdmin } from "@/lib/destinyOne/admin.server";
import { checkConnection } from "@/lib/destinyOne/churchsuite.server";
import { callbackUrl } from "@/lib/destinyOne/signin.server";

// GET /api/admin/destiny-one/churchsuite/status
//
// "Check connection" on /admin/destiny-one/settings: is ChurchSuite set up,
// does the API credential actually work (it gets a token and reads one
// contact), which scopes ChurchSuite granted, and how sign-in is configured.
// Also returns the redirect URL to paste into the ChurchSuite OAuth app.
// Never returns a secret.

export const dynamic = "force-dynamic";

export async function GET() {
  const admin = await requireDestinyOneAdmin();
  if (admin instanceof NextResponse) return admin;
  const health = await checkConnection();
  return NextResponse.json({ ...health, redirectUrl: callbackUrl() }, { headers: { "Cache-Control": "private, no-store" } });
}
