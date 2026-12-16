import type { D1Church } from "@destiny/shared";
import { absolute } from "@/lib/appApi";
import { serializeSermon } from "@/lib/appSerializers";
import { requireMember } from "@/lib/destinyOne/auth.server";
import { oneJson, oneRoute } from "@/lib/destinyOne/http";
import { getLiveStatus } from "@/lib/liveStatus.server";
import { formatServiceDay, nextSundayService } from "@/lib/serviceTimes";
import { getAllVideos } from "@/lib/speakerOverrides.server";
import { CHANNEL_URL } from "@/lib/youtube";

// GET /api/app/v1/one/church — the Church tab, apart from events (those come
// from /one/events, which carries RSVPs).
//
// Reuses the website's live status and sermon feed (the same ones the public
// /api/app/v1/live and /sermons serve). Each part fails on its own: a YouTube
// outage leaves sermons empty and sets `degraded`, and the tab still shows
// the next service, giving and events.
//
// Giving is a link to the website's /give page, opened in Safari outside the
// app: Apple expects donations to be made outside an app unless it is an
// approved nonprofit using Apple Pay (App Review Guideline 3.2.2).

export const dynamic = "force-dynamic";

const SERMONS = 12;

export const GET = oneRoute(async (request) => {
  await requireMember(request);

  const [liveResult, videosResult] = await Promise.allSettled([getLiveStatus(), getAllVideos(SERMONS)]);
  const live = liveResult.status === "fulfilled" ? liveResult.value : null;
  const videos = videosResult.status === "fulfilled" ? videosResult.value : [];
  const next = nextSundayService();

  const church: D1Church = {
    live: live
      ? { live: live.live, videoId: live.videoId ?? null, title: live.title ?? null, scheduledFor: live.scheduledFor ?? null }
      : null,
    nextService: { startsAt: next.toISOString(), label: formatServiceDay(next) },
    sermons: videos.slice(0, SERMONS).map((v) => {
      const s = serializeSermon(v);
      return { id: s.id, title: s.title, speaker: s.speaker, thumbnailUrl: s.thumbnailUrl, publishedAt: s.publishedAt, durationSeconds: s.durationSeconds };
    }),
    giveUrl: absolute("/give"),
    channelUrl: CHANNEL_URL,
    // The channel always has sermons, so none means YouTube couldn't be reached.
    degraded: live === null || videos.length === 0,
  };
  return oneJson(church);
});
