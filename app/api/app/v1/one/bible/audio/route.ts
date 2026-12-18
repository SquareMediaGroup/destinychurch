import { requireMember } from "@/lib/destinyOne/auth.server";
import { chapterAudio } from "@/lib/destinyOne/bible.server";
import { OneError, limit, oneJson, oneRoute } from "@/lib/destinyOne/http";

// GET /api/app/v1/one/bible/audio?id=PSA.23[&bible=113] — a chapter read aloud.

export const dynamic = "force-dynamic";

export const GET = oneRoute(async (request) => {
  const caller = await requireMember(request);
  await limit("bible", caller.member.id, 120);
  const url = new URL(request.url);
  const audio = await chapterAudio(url.searchParams.get("id") ?? "", Number(url.searchParams.get("bible")) || undefined);
  if (!audio) throw new OneError("not_found", "There's no recording of this chapter.");
  return oneJson(audio);
});
