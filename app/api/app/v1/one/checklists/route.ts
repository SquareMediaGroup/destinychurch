import { requireMember } from "@/lib/destinyOne/auth.server";
import { oneJson, oneRoute } from "@/lib/destinyOne/http";
import { serving } from "@/lib/destinyOne/checklists.server";

// GET /api/app/v1/one/checklists
//   The Church tab's serving section: my rota slots this week that have a
//   checklist (`upcoming`, null when ChurchSuite can't be read) and every
//   team's checklists for the plain list. See lib/destinyOne/checklists.server.ts.

export const dynamic = "force-dynamic";

export const GET = oneRoute(async (request) => {
  const caller = await requireMember(request);
  return oneJson(await serving(caller));
});
