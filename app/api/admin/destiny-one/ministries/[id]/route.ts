import { NextResponse } from "next/server";
import { createServiceClient } from "@/utils/supabase/service";
import { recordAudit } from "@/lib/audit.server";
import { dbFailure, parseBody, requireDestinyOneAdmin } from "@/lib/destinyOne/admin.server";
import { ministryPatchSchema } from "@/lib/destinyOne/schemas";
import { UUID_RE } from "@/lib/destinyOne/http";

// PATCH /api/admin/destiny-one/ministries/<id>   { name?, active? }
// Renaming changes it on every linked chat. Ministries are hidden, never
// deleted, so linked chats keep the name.

export const dynamic = "force-dynamic";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await requireDestinyOneAdmin();
  if (admin instanceof NextResponse) return admin;
  const { id } = await params;
  if (!UUID_RE.test(id)) return NextResponse.json({ error: "That ministry wasn't found." }, { status: 404 });
  const body = await parseBody(request, ministryPatchSchema);
  if ("response" in body) return body.response;
  const { name, active } = body.data;
  const { data, error } = await createServiceClient()
    .from("d1_ministries")
    .update({ ...(name !== undefined ? { name } : {}), ...(active !== undefined ? { active } : {}), updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("name")
    .maybeSingle();
  if (error?.code === "23505") return NextResponse.json({ error: "There's already a ministry with that name. It may be hidden." }, { status: 409 });
  if (error) return dbFailure(error);
  if (!data) return NextResponse.json({ error: "That ministry wasn't found." }, { status: 404 });
  const what = active === false ? "Hid" : active === true ? "Brought back" : "Renamed";
  await recordAudit({ action: "update", section: "destiny_one", entity: "ministry", entityId: id, entityLabel: data.name, summary: `${what} the Destiny One ministry "${data.name}"` });
  return NextResponse.json({ ok: true });
}
