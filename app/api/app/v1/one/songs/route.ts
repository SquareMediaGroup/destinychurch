import { requireMember } from "@/lib/destinyOne/auth.server";
import { oneJson, oneRoute } from "@/lib/destinyOne/http";
import { recentSongs } from "@/lib/destinyOne/servicePlans.server";

// GET /api/app/v1/one/songs
//   The songs from the last service, for everyone. Empty when ChurchSuite
//   Planning can't be read or has no songs from the past week.

export const dynamic = "force-dynamic";

export const GET = oneRoute(async (request) => {
  await requireMember(request);
  return oneJson(await recentSongs());
});
