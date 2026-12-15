import { createServiceClient } from "@/utils/supabase/service";
import { clientIp } from "@/lib/rateLimit";
import { OneError, limit, oneJson, oneRoute, readBody } from "@/lib/destinyOne/http";
import { pushTokenReleaseSchema } from "@/lib/destinyOne/schemas";

// POST /api/app/v1/one/me/push-tokens/release  { token, memberId }   (no sign-in needed)
//
// For a phone that signed out with no connection, or was signed out from
// another device: it has no session left to call DELETE with, but the server
// would keep sending it message previews. The app calls this once it's back
// online. Knowing the device's push token is the proof; all it can do is stop
// that device's notifications. The member id must match too, so a late call
// can't take the token from whoever has signed in on the phone since. The
// answer is the same whether or not anything matched.

export const dynamic = "force-dynamic";

export const POST = oneRoute(async (request) => {
  await limit("push-release-ip", clientIp(request), 20);
  const { token, memberId } = await readBody(request, pushTokenReleaseSchema);
  const { error } = await createServiceClient().from("d1_push_tokens").delete().eq("token", token).eq("member_id", memberId);
  if (error) throw new OneError("unavailable", "Something went wrong. Please try again.");
  return oneJson({ ok: true as const });
});
