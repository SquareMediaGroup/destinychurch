import { authenticate, bearerToken, toMe } from "@/lib/destinyOne/auth.server";
import { emailSignInPolicy } from "@/lib/destinyOne/churchsuite.server";
import { isDestinyAdmin } from "@/lib/destinyOne/churchsuiteSignIn.server";
import { onboardMember } from "@/lib/destinyOne/identity.server";
import { OneError, limit, oneJson, oneRoute } from "@/lib/destinyOne/http";

// POST /api/app/v1/one/auth/link
//
// Called by the app after every sign-in (email code or ChurchSuite). Accepts
// an open invite for the email if there is one, and returns the member as it
// now stands. `onboarding` in the response tells the app which screen to show:
// a first sign-in without an invite is `request_needed` (the access request
// form), not an error.

export const dynamic = "force-dynamic";

/** The sign-in methods on this session (Supabase's `amr` claim). getUser() has already checked the token. */
function signInMethods(request: Request): string[] {
  try {
    const payload = JSON.parse(Buffer.from((bearerToken(request) ?? "").split(".")[1] ?? "", "base64url").toString("utf8"));
    return Array.isArray(payload.amr) ? payload.amr.map((a: { method?: unknown }) => String(a?.method ?? "")) : [];
  } catch {
    return [];
  }
}

export const POST = oneRoute(async (request) => {
  const user = await authenticate(request);
  await limit("link", user.id, 10);
  // Passwords, like emailed codes, are for Destiny Admin users only once
  // Sign in with ChurchSuite is on. (Codes are already only sent to them.)
  if (emailSignInPolicy() === "admins" && signInMethods(request).includes("password") && !(await isDestinyAdmin(user.id))) {
    throw new OneError("forbidden", "Please sign in with ChurchSuite. Email and password sign-in is for church staff.");
  }
  const member = await onboardMember(user);
  return oneJson(await toMe(member));
});
