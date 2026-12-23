import { requireMember } from "@/lib/destinyOne/auth.server";
import { oneJson, oneRoute } from "@/lib/destinyOne/http";
import { serving } from "@/lib/destinyOne/checklists.server";
import { plansFor } from "@/lib/destinyOne/servicePlans.server";

// GET /api/app/v1/one/checklists
//   The Church tab's serving section: my rota slots this week that have a
//   checklist (`upcoming`, null when ChurchSuite can't be read) and every
//   team's checklists for the plain list, plus the service plans for the days I serve. See lib/destinyOne/checklists.server.ts.

export const dynamic = "force-dynamic";

export const GET = oneRoute(async (request) => {
  const caller = await requireMember(request);
  // After serving(), so both use the one cached read of the rota.
  const data = await serving(caller);
  return oneJson({ ...data, plans: await plansFor(caller) });
});
