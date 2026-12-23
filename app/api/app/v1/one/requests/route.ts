import { requireMember } from "@/lib/destinyOne/auth.server";
import { limit, oneJson, oneRoute, readBody } from "@/lib/destinyOne/http";
import { sendRequest } from "@/lib/destinyOne/requests.server";
import { requestSchema } from "@/lib/destinyOne/schemas";

// POST /api/app/v1/one/requests  { kind, about?, message? } — emailed to the church office.

export const dynamic = "force-dynamic";

export const POST = oneRoute(async (request) => {
  const caller = await requireMember(request);
  await limit("requests", caller.member.id, 5);
  await sendRequest(caller, await readBody(request, requestSchema));
  return oneJson({ ok: true as const }, 201);
});
