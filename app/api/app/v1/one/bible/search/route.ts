import { requireMember } from "@/lib/destinyOne/auth.server";
import { searchPassages } from "@/lib/destinyOne/bible.server";
import { limit, oneJson, oneRoute } from "@/lib/destinyOne/http";

// GET /api/app/v1/one/bible/search?q=anxious — verses about what was typed.

export const dynamic = "force-dynamic";

export const GET = oneRoute(async (request) => {
  const caller = await requireMember(request);
  await limit("bible", caller.member.id, 120);
  const query = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 100);
  return oneJson(query.length < 3 ? [] : await searchPassages(query));
});
