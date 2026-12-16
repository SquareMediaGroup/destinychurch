// YouTube: the church's own channel, for DestinyAI. Reads the live archive (the
// one behind /sermons), and only ever that channel: a video id the model made up
// finds nothing. YouTube's API gives a sermon's title and description, not what
// was said in it, so the model is told not to describe more than that.
//
// find_sermons (searching by topic or speaker) is Smart Search's, because the
// website uses it too, but it's run from here so its results carry `about` as
// well; share_sermon plays one in the chat.

import "server-only";
import { getFullSermonArchive } from "@/lib/speakerOverrides.server";
import { createToolContext, executeTool, TOOL_DEFINITIONS } from "@/lib/smartSearch/tools";
import type { YTVideo } from "@/lib/youtube";
import { ownDescription } from "@/lib/connectors/sermonDescription";
import { unavailable, type Connector, type ConnectorTool } from "@/lib/connectors/types";

const FIND_SERMONS = TOOL_DEFINITIONS.find((t): t is ConnectorTool => t.type === "function" && t.function.name === "find_sermons")!;
const MAX_LATEST = 5;
const DESCRIPTION_CHARS = 1200;

/**
 * On every sermon the model is given, not just get_sermon's: told only a title,
 * it made up what was preached from it.
 */
const about = (v: YTVideo, archive: YTVideo[]) =>
  ownDescription(v, archive).slice(0, DESCRIPTION_CHARS) || "UNKNOWN. Nobody has written down what this sermon covered. If asked, say you don't know and offer the video. Don't describe it.";

const summary = (v: YTVideo, archive: YTVideo[]) => ({
  video_id: v.id,
  title: v.title,
  speaker: v.speaker ?? "not listed",
  date: new Date(v.publishedAt).toLocaleDateString("en-GB", { timeZone: "Europe/London", weekday: "long", day: "numeric", month: "long", year: "numeric" }),
  about: about(v, archive),
});

export const youtube: Connector = {
  id: "youtube",
  name: "YouTube",
  configured: () => Boolean(process.env.YOUTUBE_API_KEY && process.env.YOUTUBE_CHANNEL_ID),
  statusLabels: { find_sermons: "Looking through sermons", latest_sermons: "Checking the YouTube channel", get_sermon: "Opening that sermon" },
  tools: [
    FIND_SERMONS,
    {
      type: "function",
      function: {
        name: "latest_sermons",
        description: "The newest sermons on Destiny's YouTube channel, newest first, with speaker and date. Use it for 'last Sunday', 'the latest sermon' or 'who preached this week'.",
        parameters: {
          type: "object",
          properties: { count: { type: "integer", minimum: 1, maximum: MAX_LATEST, description: "How many. Defaults to 1." } },
          additionalProperties: false,
        },
      },
    },
    {
      type: "function",
      function: {
        name: "get_sermon",
        description: "Read one sermon's details from YouTube: title, speaker, date and the description the church wrote. Use it before saying what a sermon is about.",
        parameters: {
          type: "object",
          properties: { video_id: { type: "string", description: "Copied from find_sermons or latest_sermons." } },
          required: ["video_id"],
          additionalProperties: false,
        },
      },
    },
  ],
  guidance: `- latest_sermons for the newest, find_sermons to search by topic or speaker, get_sermon to read one's details, share_sermon to play it.
- You can't hear or read what was said in a sermon. All you know is its \`about\`. When that's UNKNOWN, give the title, speaker and date, say you don't have a summary of what it covered, and offer to play it. Never work out what it was about from its title, the kind of service or what you said earlier: "it focused on…" would be made up.`,
  async run(tool, args) {
    const archive = await getFullSermonArchive();
    // The channel has years of sermons, so none at all means YouTube didn't answer.
    if (!archive.length) return unavailable("YouTube");

    if (tool === "latest_sermons") {
      const count = Math.min(Math.max(Math.trunc(Number(args.count)) || 1, 1), MAX_LATEST);
      return { data: { available: true, sermons: archive.slice(0, count).map((v) => summary(v, archive)) } };
    }

    if (tool === "find_sermons") {
      const found = await executeTool("find_sermons", JSON.stringify(args), createToolContext());
      if (found.name !== "find_sermons") return unavailable("YouTube");
      const { available, reason, sermons = [] } = found.data;
      const videos = sermons.map((s) => archive.find((v) => v.id === s.id)).filter((v): v is YTVideo => Boolean(v));
      return { data: { available, reason, sermons: videos.map((v) => summary(v, archive)) } };
    }

    const video = archive.find((v) => v.id === args.video_id);
    if (!video) return { data: { available: true, found: false, reason: "That sermon isn't on the channel. Use an id from find_sermons or latest_sermons." } };
    return { data: { available: true, found: true, ...summary(video, archive) } };
  },
};
