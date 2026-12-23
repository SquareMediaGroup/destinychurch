import { requireMember } from "@/lib/destinyOne/auth.server";
import { listMinistries } from "@/lib/destinyOne/groupLinks.server";
import { oneJson, oneRoute } from "@/lib/destinyOne/http";

// GET /api/app/v1/one/ministries — what a chat can be linked to, besides a Connect Group

export const dynamic = "force-dynamic";

export const GET = oneRoute(async (request: Request) => {
  await requireMember(request);
  return oneJson(await listMinistries());
});
