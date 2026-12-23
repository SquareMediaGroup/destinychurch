import { requireMember } from "@/lib/destinyOne/auth.server";
import { limit, oneJson, oneRoute, readBody } from "@/lib/destinyOne/http";
import { awaySchema } from "@/lib/destinyOne/schemas";
import { addAway } from "@/lib/destinyOne/serving.server";

// POST /api/app/v1/one/serving/away  { from, to, note? } — saved in ChurchSuite.

export const dynamic = "force-dynamic";

export const POST = oneRoute(async (request) => {
  const caller = await requireMember(request);
  await limit("away", caller.member.id, 10);
  return oneJson(await addAway(caller, await readBody(request, awaySchema)), 201);
});
