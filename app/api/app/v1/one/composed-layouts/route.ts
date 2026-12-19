import { z } from "zod";
import { requireMember } from "@/lib/destinyOne/auth.server";
import { getComposedLayoutPrefs, setComposedLayoutPrefs } from "@/lib/destinyOne/composedLayout.server";
import { limit, oneJson, oneRoute, readBody } from "@/lib/destinyOne/http";

// GET /api/app/v1/one/composed-layouts   my choice about DestinyAI composing layouts
// PUT /api/app/v1/one/composed-layouts   { enabled: boolean }
//
// 18+ is opt-out (on unless they turn it off); under-18s are opt-in, and
// consent for themselves unless the church's rule (d1_settings) asks for a
// parent or guardian. `available` is false while the master switch is off, so
// the app hides the setting. See lib/destinyOne/composedLayout.server.ts.

export const dynamic = "force-dynamic";

export const GET = oneRoute(async (request) => {
  const caller = await requireMember(request);
  return oneJson(await getComposedLayoutPrefs(caller));
});

export const PUT = oneRoute(async (request) => {
  const caller = await requireMember(request);
  await limit("composed_layouts", caller.member.id, 20);
  const { enabled } = await readBody(request, z.object({ enabled: z.boolean() }).strict());
  return oneJson(await setComposedLayoutPrefs(caller, enabled));
});
