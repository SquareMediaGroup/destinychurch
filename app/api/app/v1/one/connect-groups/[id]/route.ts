import { requireMember } from "@/lib/destinyOne/auth.server";
import { connectGroup } from "@/lib/destinyOne/connectGroups.server";
import { OneError, oneJson, oneRoute, type IdParams } from "@/lib/destinyOne/http";

// GET /api/app/v1/one/connect-groups/<id>

export const dynamic = "force-dynamic";

export const GET = oneRoute<IdParams>(async (request, { params }) => {
  const caller = await requireMember(request);
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id <= 0) throw new OneError("not_found", "That group isn't listed any more.");
  return oneJson(await connectGroup(caller, id));
});
