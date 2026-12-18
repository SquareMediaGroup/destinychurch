import { createServiceClient } from "@/utils/supabase/service";
import { requireMember } from "@/lib/destinyOne/auth.server";
import { oneJson, oneRoute, readBody, requireUuid, type IdParams } from "@/lib/destinyOne/http";
import { lockSchema } from "@/lib/destinyOne/schemas";

// POST /api/app/v1/one/groups/[id]/lock  { locked: boolean }
//
// Locks this chat for the caller: the app asks for Face ID before opening it,
// and its push notifications keep coming but no longer show the message
// ("New message"). Per person: nobody else sees a change.

export const dynamic = "force-dynamic";

export const POST = oneRoute<IdParams>(async (request, { params }) => {
  const caller = await requireMember(request);
  const id = requireUuid((await params).id, "group");
  const { locked } = await readBody(request, lockSchema);

  await createServiceClient()
    .from("d1_group_members")
    .update({ locked_at: locked ? new Date().toISOString() : null })
    .eq("group_id", id)
    .eq("member_id", caller.member.id)
    .is("left_at", null);

  return oneJson({ ok: true as const });
});
