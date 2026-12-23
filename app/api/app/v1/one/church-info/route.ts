import { requireMember } from "@/lib/destinyOne/auth.server";
import { churchInfo } from "@/lib/destinyOne/churchInfo.server";
import { oneJson, oneRoute } from "@/lib/destinyOne/http";

// GET /api/app/v1/one/church-info — ministries, the team, Sunday times and courses.

export const dynamic = "force-dynamic";

export const GET = oneRoute(async (request) => {
  await requireMember(request);
  return oneJson(await churchInfo());
});
