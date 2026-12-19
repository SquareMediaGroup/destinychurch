import { requireMember } from "@/lib/destinyOne/auth.server";
import { bibleSuggestions } from "@/lib/destinyOne/bible.server";
import { limit, oneJson, oneRoute } from "@/lib/destinyOne/http";

// GET /api/app/v1/one/bible/suggest?q=anx — searches and themes to offer while typing.

export const dynamic = "force-dynamic";

export const GET = oneRoute(async (request) => {
  const caller = await requireMember(request);
  await limit("bible", caller.member.id, 120);
  const query = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 100);
  return oneJson(query.length < 2 ? { queries: [], topics: [] } : await bibleSuggestions(query));
});
