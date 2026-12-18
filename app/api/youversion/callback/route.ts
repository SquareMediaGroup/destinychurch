import { NextResponse, type NextRequest } from "next/server";

// GET /api/youversion/callback — where YouVersion sends the member's browser
// back during "Connect YouVersion". It only hands the answer on to the app
// (destinyone://), which holds the PKCE verifier the code is useless without.
//
// It arrives twice (https://developers.youversion.com/sign-in-apis): first with
// only `state` (and what was granted), which we replay to YouVersion; then with
// the `code`.

export const dynamic = "force-dynamic";

const COOKIE = "yv_granted";

export function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams;
  const state = q.get("state") ?? "";
  const code = q.get("code");
  const error = q.get("error");

  if (state && !code && !error) {
    const next = NextResponse.redirect(`https://api.youversion.com/auth/callback?state=${encodeURIComponent(state)}`);
    next.cookies.set(COOKIE, q.get("granted_permissions") ?? "", { httpOnly: true, secure: true, sameSite: "lax", maxAge: 600, path: "/api/youversion" });
    return next;
  }

  const out = new URLSearchParams({ state });
  if (code) out.set("code", code);
  if (error) out.set("error", error);
  const granted = q.get("granted_permissions") ?? request.cookies.get(COOKIE)?.value;
  if (granted) out.set("granted", granted);
  const done = new NextResponse(null, { status: 302, headers: { Location: `destinyone://youversion?${out}`, "Cache-Control": "no-store" } });
  done.cookies.set(COOKIE, "", { maxAge: 0, path: "/api/youversion" });
  return done;
}
