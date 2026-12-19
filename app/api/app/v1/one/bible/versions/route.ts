import { requireMember } from "@/lib/destinyOne/auth.server";
import { bibleVersions } from "@/lib/destinyOne/bible.server";
import { OneError, limit, oneJson, oneRoute } from "@/lib/destinyOne/http";

// GET /api/app/v1/one/bible/versions — the English Bibles that can be read here.

export const dynamic = "force-dynamic";

export const GET = oneRoute(async (request) => {
  const caller = await requireMember(request);
  await limit("bible", caller.member.id, 120);
  const versions = await bibleVersions();
  if (!versions) throw new OneError("unavailable", "Couldn't load the versions.");
  return oneJson(versions);
});
