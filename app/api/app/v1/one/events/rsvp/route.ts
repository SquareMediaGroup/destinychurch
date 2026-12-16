import { requireMember } from "@/lib/destinyOne/auth.server";
import { OneError, limit, oneJson, oneRoute, readBody } from "@/lib/destinyOne/http";
import { rsvpPeople, setRsvp } from "@/lib/destinyOne/rsvp.server";
import { rsvpSchema } from "@/lib/destinyOne/schemas";

// PUT /api/app/v1/one/events/rsvp   { seriesKey, slug, startsAt, status: "going" | "maybe" | null }
//        Answer an event's next occurrence (null clears it). Returns the new
//        counts and my answer.
// GET /api/app/v1/one/events/rsvp?seriesKey=<key>&startsAt=<iso>
//        Who's going and who might. Adult leaders only (decided 2026-11-30):
//        everyone else sees counts, never names.
//
// See lib/destinyOne/rsvp.server.ts.

export const dynamic = "force-dynamic";

export const PUT = oneRoute(async (request) => {
  const caller = await requireMember(request);
  await limit("rsvp", caller.member.id, 30);
  const input = await readBody(request, rsvpSchema);
  return oneJson(await setRsvp(caller, input));
});

export const GET = oneRoute(async (request) => {
  const caller = await requireMember(request);
  const url = new URL(request.url);
  const seriesKey = url.searchParams.get("seriesKey")?.trim() ?? "";
  const startsAt = url.searchParams.get("startsAt") ?? "";
  if (!seriesKey || seriesKey.length > 80 || Number.isNaN(Date.parse(startsAt))) {
    throw new OneError("invalid", "That event isn't valid.");
  }
  return oneJson(await rsvpPeople(caller, seriesKey, startsAt));
});
