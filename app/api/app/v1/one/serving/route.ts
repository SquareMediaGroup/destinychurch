import { requireMember } from "@/lib/destinyOne/auth.server";
import { oneJson, oneRoute } from "@/lib/destinyOne/http";
import { myServing } from "@/lib/destinyOne/serving.server";

// GET /api/app/v1/one/serving — my rota for the next six months, and my dates away.

export const dynamic = "force-dynamic";

export const GET = oneRoute(async (request) => oneJson(await myServing(await requireMember(request))));
