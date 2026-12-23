import { serializeSermon } from "@/lib/appSerializers";
import { requireMember } from "@/lib/destinyOne/auth.server";
import { oneJson, oneRoute } from "@/lib/destinyOne/http";
import { buildLibrary } from "@/lib/destinyOne/library";
import { getPodcastShow } from "@/lib/podcast";
import { pairArchiveWithEpisodes } from "@/lib/sermonPairing";
import { getAllVideos } from "@/lib/speakerOverrides.server";

// GET /api/app/v1/one/library — sermon videos and podcast episodes, with the
// two matched up where we're sure. Either half can be missing (YouTube or the
// podcast host being down) and the other still loads.

export const dynamic = "force-dynamic";

// The same number as /api/app/v1/sermons, so both share one YouTube search
// (each new search costs quota).
const VIDEOS = 50;
const EPISODES = 150;

export const GET = oneRoute(async (request) => {
  await requireMember(request);
  const [videosResult, showResult] = await Promise.allSettled([getAllVideos(VIDEOS), getPodcastShow()]);
  const videos = videosResult.status === "fulfilled" ? videosResult.value : [];
  const episodes = showResult.status === "fulfilled" ? showResult.value.episodes.slice(0, EPISODES) : [];
  const pairs = new Map([...pairArchiveWithEpisodes(videos, episodes)].map(([id, e]) => [id, e.id]));
  return oneJson(
    buildLibrary(
      videos.map((v) => {
        const s = serializeSermon(v);
        return { id: s.id, title: s.title, speaker: s.speaker, thumbnailUrl: s.thumbnailUrl, publishedAt: s.publishedAt, durationSeconds: s.durationSeconds };
      }),
      episodes.map((e) => ({ id: e.id, title: e.title.trim(), speaker: e.speaker, audioUrl: e.audioUrl, imageUrl: e.image || null, publishedAt: e.publishedAt, durationSeconds: e.durationSeconds })),
      pairs,
    ),
  );
});
