import { NextResponse } from "next/server";
import { createServiceClient } from "@/utils/supabase/service";
import { recordAudit } from "@/lib/audit.server";
import { dbFailure, parseBody, requireDestinyOneAdmin } from "@/lib/destinyOne/admin.server";
import { CHECKLIST_COLUMNS, toAdminChecklist } from "@/lib/destinyOne/checklistsAdmin.server";
import { checklistEditSchema } from "@/lib/destinyOne/schemas";

// PATCH /api/admin/destiny-one/checklists/<slug>   save a checklist (its short name never changes)
// Checklists are hidden (active: false), never deleted, so sent ones keep their link.

export const dynamic = "force-dynamic";

export async function PATCH(request: Request, ctx: { params: Promise<{ slug: string }> }) {
  const admin = await requireDestinyOneAdmin();
  if (admin instanceof NextResponse) return admin;
  const { slug } = await ctx.params;
  const body = await parseBody(request, checklistEditSchema);
  if ("response" in body) return body.response;
  const c = body.data;
  const { data, error } = await createServiceClient()
    .from("d1_checklists")
    .update({ team_slug: c.teamSlug, name: c.name, sort: c.sort, active: c.active, rota_match: c.rotaMatch, phases: c.phases, counts: c.counts, updated_at: new Date().toISOString() })
    .eq("slug", slug)
    .select(CHECKLIST_COLUMNS)
    .maybeSingle();
  if (error) return dbFailure(error);
  if (!data) return NextResponse.json({ error: "That checklist wasn't found." }, { status: 404 });
  await recordAudit({ action: "update", section: "destiny_one", entity: "checklist", entityId: slug, entityLabel: c.name, summary: `Edited the ${c.name} team checklist${c.active ? "" : " (hidden)"}` });
  return NextResponse.json(toAdminChecklist(data));
}
