import { requireMember } from "@/lib/destinyOne/auth.server";
import { OneError, oneJson, oneRoute } from "@/lib/destinyOne/http";
import { servicePlan } from "@/lib/destinyOne/servicePlans.server";

// GET /api/app/v1/one/service-plans/<id>
//   A service's running order from ChurchSuite Planning, for people on the rota
//   that day only. See lib/destinyOne/servicePlans.server.ts.

export const dynamic = "force-dynamic";

export const GET = oneRoute<{ params: Promise<{ id: string }> }>(async (request, ctx) => {
  const caller = await requireMember(request);
  const { id } = await ctx.params;
  if (!/^[1-9]\d{0,9}$/.test(id)) throw new OneError("not_found", "That plan isn't available.");
  return oneJson(await servicePlan(caller, Number(id)));
});
