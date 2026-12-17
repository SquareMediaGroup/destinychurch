import { after } from "next/server";
import { requireMember } from "@/lib/destinyOne/auth.server";
import { OneError, limit, oneJson, oneRoute, readBody } from "@/lib/destinyOne/http";
import { checklist, submit } from "@/lib/destinyOne/checklists.server";
import { checklistSubmitSchema } from "@/lib/destinyOne/schemas";

// GET  /api/app/v1/one/checklists/<slug>?date=YYYY-MM-DD
//        One checklist, with the first names of who's on the rota for it that day.
// POST /api/app/v1/one/checklists/<slug>   { serviceDate, done[], counts, wentWell?, notWell?, improvements?, servedWith[] }
//        Send it. Saved first; the email to the team's leaders goes after the response.

export const dynamic = "force-dynamic";

type SlugParams = { params: Promise<{ slug: string }> };

async function slugOf(ctx: SlugParams): Promise<string> {
  const { slug } = await ctx.params;
  if (!/^[a-z0-9-]{1,40}$/.test(slug)) throw new OneError("not_found", "That checklist isn't available any more.");
  return slug;
}

export const GET = oneRoute<SlugParams>(async (request, ctx) => {
  const caller = await requireMember(request);
  const date = new URL(request.url).searchParams.get("date");
  return oneJson(await checklist(caller, await slugOf(ctx), date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null));
});

export const POST = oneRoute<SlugParams>(async (request, ctx) => {
  const caller = await requireMember(request);
  await limit("checklist", caller.member.id, 10);
  const slug = await slugOf(ctx);
  const input = await readBody(request, checklistSubmitSchema);
  const { result, email } = await submit(caller, slug, input);
  after(email);
  return oneJson(result, 201);
});
