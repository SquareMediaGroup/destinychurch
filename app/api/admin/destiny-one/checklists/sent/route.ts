import { NextResponse } from "next/server";
import { createServiceClient } from "@/utils/supabase/service";
import { dbFailure, requireDestinyOneAdmin } from "@/lib/destinyOne/admin.server";
import { SUBMISSION_COLUMNS, toAdminSubmission } from "@/lib/destinyOne/checklistsAdmin.server";

// GET /api/admin/destiny-one/checklists/sent?checklist=<slug>
//   Checklists sent from the app, newest first (the last 300).

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const admin = await requireDestinyOneAdmin();
  if (admin instanceof NextResponse) return admin;
  const checklist = new URL(request.url).searchParams.get("checklist");
  let query = createServiceClient().from("d1_checklist_submissions").select(SUBMISSION_COLUMNS).order("created_at", { ascending: false }).limit(300);
  if (checklist && /^[a-z0-9-]{1,40}$/.test(checklist)) query = query.eq("checklist_slug", checklist);
  const { data, error } = await query;
  if (error) return dbFailure(error);
  return NextResponse.json((data ?? []).map(toAdminSubmission));
}
