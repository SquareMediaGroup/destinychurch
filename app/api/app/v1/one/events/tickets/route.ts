import { requireMember } from "@/lib/destinyOne/auth.server";
import { eventTickets } from "@/lib/destinyOne/eventTickets.server";
import { oneJson, oneRoute } from "@/lib/destinyOne/http";

// GET /api/app/v1/one/events/tickets?slug= — tickets on sale, and whether I'm signed up.

export const dynamic = "force-dynamic";

export const GET = oneRoute(async (request) => {
  const caller = await requireMember(request);
  return oneJson(await eventTickets(caller, new URL(request.url).searchParams.get("slug") ?? ""));
});
