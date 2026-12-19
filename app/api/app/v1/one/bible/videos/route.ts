import { requireMember } from "@/lib/destinyOne/auth.server";
import { bibleVideos } from "@/lib/destinyOne/bible.server";
import { OneError, limit, oneJson, oneRoute } from "@/lib/destinyOne/http";

// GET /api/app/v1/one/bible/videos[?page=] — YouVersion's Bible videos.

export const dynamic = "force-dynamic";

export const GET = oneRoute(async (request) => {
  const caller = await requireMember(request);
  await limit("bible", caller.member.id, 120);
  const page = new URL(request.url).searchParams.get("page")?.slice(0, 2000) || undefined;
  const videos = await bibleVideos(page);
  if (!videos) throw new OneError("unavailable", "Videos aren't available right now.");
  return oneJson(videos);
});
