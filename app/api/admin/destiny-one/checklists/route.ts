import { NextResponse } from "next/server";
import { createServiceClient } from "@/utils/supabase/service";
import { recordAudit } from "@/lib/audit.server";
import { dbFailure, parseBody, requireDestinyOneAdmin } from "@/lib/destinyOne/admin.server";
import { CHECKLIST_COLUMNS, RESERVED_SLUGS, TEAM_COLUMNS, toAdminChecklist, toAdminTeam } from "@/lib/destinyOne/checklistsAdmin.server";
import { checklistEditSchema } from "@/lib/destinyOne/schemas";

// GET  /api/admin/destiny-one/checklists   teams (with leader emails) and every checklist, hidden ones too
// POST /api/admin/destiny-one/checklists   add a checklist

export const dynamic = "force-dynamic";

export async function GET() {
  const admin = await requireDestinyOneAdmin();
  if (admin instanceof NextResponse) return admin;
  const db = createServiceClient();
  const [teams, checklists] = await Promise.all([
    db.from("d1_serving_teams").select(TEAM_COLUMNS).order("sort").order("name"),
    db.from("d1_checklists").select(CHECKLIST_COLUMNS).order("sort").order("name"),
  ]);
  if (teams.error) return dbFailure(teams.error);
  if (checklists.error) return dbFailure(checklists.error);
  return NextResponse.json({ teams: (teams.data ?? []).map(toAdminTeam), checklists: (checklists.data ?? []).map(toAdminChecklist) });
}

export async function POST(request: Request) {
  const admin = await requireDestinyOneAdmin();
  if (admin instanceof NextResponse) return admin;
  const body = await parseBody(request, checklistEditSchema);
  if ("response" in body) return body.response;
  const c = body.data;
  if (RESERVED_SLUGS.has(c.slug)) return NextResponse.json({ error: "Please choose a different short name." }, { status: 400 });
  const { data, error } = await createServiceClient()
    .from("d1_checklists")
    .insert({ slug: c.slug, team_slug: c.teamSlug, name: c.name, sort: c.sort, active: c.active, rota_match: c.rotaMatch, phases: c.phases, counts: c.counts })
    .select(CHECKLIST_COLUMNS)
    .single();
  if (error) return dbFailure(error);
  await recordAudit({ action: "create", section: "destiny_one", entity: "checklist", entityId: c.slug, entityLabel: c.name, summary: `Added the ${c.name} team checklist` });
  return NextResponse.json(toAdminChecklist(data), { status: 201 });
}
