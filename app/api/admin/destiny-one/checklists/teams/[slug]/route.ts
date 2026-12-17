import { NextResponse } from "next/server";
import { createServiceClient } from "@/utils/supabase/service";
import { recordAudit } from "@/lib/audit.server";
import { dbFailure, parseBody, requireDestinyOneAdmin } from "@/lib/destinyOne/admin.server";
import { TEAM_COLUMNS, toAdminTeam } from "@/lib/destinyOne/checklistsAdmin.server";
import { servingTeamSchema } from "@/lib/destinyOne/schemas";

// PATCH /api/admin/destiny-one/checklists/teams/<slug>   { name, emailTo[] }
// emailTo is who gets each checklist the team sends. Empty = saved here only.

export const dynamic = "force-dynamic";

export async function PATCH(request: Request, ctx: { params: Promise<{ slug: string }> }) {
  const admin = await requireDestinyOneAdmin();
  if (admin instanceof NextResponse) return admin;
  const { slug } = await ctx.params;
  const body = await parseBody(request, servingTeamSchema);
  if ("response" in body) return body.response;
  const emailTo = [...new Set(body.data.emailTo.map((e) => e.toLowerCase()))];
  const { data, error } = await createServiceClient()
    .from("d1_serving_teams")
    .update({ name: body.data.name, email_to: emailTo, updated_at: new Date().toISOString() })
    .eq("slug", slug)
    .select(TEAM_COLUMNS)
    .maybeSingle();
  if (error) return dbFailure(error);
  if (!data) return NextResponse.json({ error: "That team wasn't found." }, { status: 404 });
  await recordAudit({
    action: "update",
    section: "destiny_one",
    entity: "serving_team",
    entityId: slug,
    entityLabel: body.data.name,
    summary: `Set who gets ${body.data.name} checklists (${emailTo.length} ${emailTo.length === 1 ? "address" : "addresses"})`,
  });
  return NextResponse.json(toAdminTeam(data));
}
