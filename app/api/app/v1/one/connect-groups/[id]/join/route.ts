import { requireMember } from "@/lib/destinyOne/auth.server";
import { askToJoin, undoRequest } from "@/lib/destinyOne/connectGroups.server";
import { OneError, limit, oneJson, oneRoute, type IdParams } from "@/lib/destinyOne/http";

// POST   /api/app/v1/one/connect-groups/<id>/join — ask to join (pending in ChurchSuite)
// DELETE /api/app/v1/one/connect-groups/<id>/join — take my request back

export const dynamic = "force-dynamic";

function groupId(value: string): number {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) throw new OneError("not_found", "That group isn't listed any more.");
  return id;
}

export const POST = oneRoute<IdParams>(async (request, { params }) => {
  const caller = await requireMember(request);
  await limit("connect-group-join", caller.member.id, 5);
  await askToJoin(caller, groupId((await params).id));
  return oneJson({ ok: true as const }, 201);
});

export const DELETE = oneRoute<IdParams>(async (request, { params }) => {
  const caller = await requireMember(request);
  await limit("connect-group-join", caller.member.id, 5);
  await undoRequest(caller, groupId((await params).id));
  return oneJson({ ok: true as const });
});
