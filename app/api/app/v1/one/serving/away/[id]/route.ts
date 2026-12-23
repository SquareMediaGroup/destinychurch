import { requireMember } from "@/lib/destinyOne/auth.server";
import { OneError, limit, oneJson, oneRoute, type IdParams } from "@/lib/destinyOne/http";
import { removeAway } from "@/lib/destinyOne/serving.server";

// DELETE /api/app/v1/one/serving/away/<id> — one of my own dates away.

export const dynamic = "force-dynamic";

export const DELETE = oneRoute<IdParams>(async (request, { params }) => {
  const caller = await requireMember(request);
  await limit("away", caller.member.id, 10);
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id <= 0) throw new OneError("not_found", "That date away has already gone.");
  await removeAway(caller, id);
  return oneJson({ ok: true as const });
});
