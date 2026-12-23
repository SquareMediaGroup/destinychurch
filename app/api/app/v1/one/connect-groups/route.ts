import { requireMember } from "@/lib/destinyOne/auth.server";
import { connectGroups } from "@/lib/destinyOne/connectGroups.server";
import { oneJson, oneRoute } from "@/lib/destinyOne/http";

// GET /api/app/v1/one/connect-groups — ChurchSuite small groups, and which are mine.

export const dynamic = "force-dynamic";

export const GET = oneRoute(async (request) => oneJson(await connectGroups(await requireMember(request))));
