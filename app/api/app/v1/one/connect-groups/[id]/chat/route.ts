import { after } from "next/server";
import { createServiceClient } from "@/utils/supabase/service";
import { requireMember } from "@/lib/destinyOne/auth.server";
import { joinChat } from "@/lib/destinyOne/connectGroups.server";
import { OneError, limit, oneJson, oneRoute, type IdParams } from "@/lib/destinyOne/http";
import { pushNotice } from "@/lib/destinyOne/push.server";

// POST /api/app/v1/one/connect-groups/<id>/chat — join the chat of a Connect Group I'm in
//
// No leader approves it: being an active member in ChurchSuite is the approval
// (d1_join_linked_chat has the other rules). The chat's admins are told.

export const dynamic = "force-dynamic";

export const POST = oneRoute<IdParams>(async (request, { params }) => {
  const caller = await requireMember(request);
  await limit("connect-group-chat", caller.member.id, 10);
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id <= 0 || id > 2_147_483_647) throw new OneError("not_found", "That group isn't listed any more.");
  const { groupId, joined } = await joinChat(caller, id);

  if (joined) {
    after(async () => {
      const db = createServiceClient();
      const [{ data: group }, { data: admins }] = await Promise.all([
        db.from("d1_groups").select("name").eq("id", groupId).maybeSingle(),
        db.from("d1_group_members").select("member_id").eq("group_id", groupId).eq("role", "admin").is("left_at", null),
      ]);
      await Promise.all(
        (admins ?? [])
          .filter((a) => a.member_id !== caller.member.id)
          .map((a) => pushNotice(a.member_id as string, (group?.name as string | undefined) ?? "Destiny One", `${caller.member.display_name} joined from the Connect Group.`, { groupId })),
      );
    });
  }
  return oneJson({ groupId }, joined ? 201 : 200);
});
