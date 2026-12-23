import { requireMember } from "@/lib/destinyOne/auth.server";
import { followUps } from "@/lib/destinyOne/followUps.server";
import { oneJson, oneRoute } from "@/lib/destinyOne/http";
import { assistantEnabled } from "@/lib/destinyOne/settings.server";

// GET /api/app/v1/one/assistant/follow-ups
//
// Up to 3 questions to ask next in my own DestinyAI chat, written from its last
// few messages. Empty when nothing fits, after a safeguarding reply, when the
// last message isn't DestinyAI's, or while it's switched off.

export const dynamic = "force-dynamic";

export const GET = oneRoute(async (request) => {
  const caller = await requireMember(request);
  if (!(await assistantEnabled())) return oneJson({ questions: [] });
  return oneJson({ questions: await followUps(caller) });
});
