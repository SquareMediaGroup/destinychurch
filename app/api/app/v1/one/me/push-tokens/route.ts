import { createServiceClient } from "@/utils/supabase/service";
import { authenticate, loadMemberByAuthUser, requireMember } from "@/lib/destinyOne/auth.server";
import { OneError, limit, oneJson, oneRoute, readBody } from "@/lib/destinyOne/http";
import { pushTokenDeleteSchema, pushTokenSchema } from "@/lib/destinyOne/schemas";

// POST   /api/app/v1/one/me/push-tokens  { token, platform }
// DELETE /api/app/v1/one/me/push-tokens  { token?, everywhere? }   — on sign-out
//
// "Sign out on all devices" ends every session the account has, so the app sends
// `everywhere: true` and every phone's token goes: a phone that has been signed
// out must not keep showing message previews. DELETE works for a suspended or
// unapproved account too. Signing out with no connection: see ./release.
//
// A device token belongs to whoever registered it last: if a phone changes
// hands between accounts, the old account stops getting its notifications.

export const dynamic = "force-dynamic";

export const POST = oneRoute(async (request) => {
  const caller = await requireMember(request, { requireConsent: false });
  await limit("push-token", caller.member.id, 10);
  const { token, platform } = await readBody(request, pushTokenSchema);

  const { error } = await createServiceClient()
    .from("d1_push_tokens")
    .upsert(
      { token, platform, member_id: caller.member.id, last_seen_at: new Date().toISOString() },
      { onConflict: "token" },
    );
  if (error) throw new OneError("unavailable", "Something went wrong. Please try again.");
  return oneJson({ ok: true as const });
});

export const DELETE = oneRoute(async (request) => {
  const user = await authenticate(request);
  const { token, everywhere } = await readBody(request, pushTokenDeleteSchema);
  const member = await loadMemberByAuthUser(user.id);
  if (!member) return oneJson({ ok: true as const });

  let query = createServiceClient().from("d1_push_tokens").delete().eq("member_id", member.id);
  if (!everywhere) query = query.eq("token", token as string);
  const { error } = await query;
  // The app must know, so it can stop notifications on the phone itself instead.
  if (error) throw new OneError("unavailable", "Something went wrong. Please try again.");
  return oneJson({ ok: true as const });
});
