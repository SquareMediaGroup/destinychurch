import { NextResponse } from "next/server";
import { createServiceClient } from "@/utils/supabase/service";
import { recordAudit } from "@/lib/audit.server";
import { dbFailure, parseBody, requireDestinyOneAdmin } from "@/lib/destinyOne/admin.server";
import type { AdminMinistry } from "@/lib/destinyOne/adminTypes";
import { ministrySchema } from "@/lib/destinyOne/schemas";

// GET  /api/admin/destiny-one/ministries   every ministry, hidden ones too, and how many chats each has
// POST /api/admin/destiny-one/ministries   { name }

export const dynamic = "force-dynamic";

export async function GET() {
  const admin = await requireDestinyOneAdmin();
  if (admin instanceof NextResponse) return admin;
  const db = createServiceClient();
  const [ministries, chats] = await Promise.all([
    db.from("d1_ministries").select("id, name, active").order("name"),
    db.from("d1_groups").select("ministry_id").not("ministry_id", "is", null).neq("state", "archived"),
  ]);
  if (ministries.error) return dbFailure(ministries.error);
  if (chats.error) return dbFailure(chats.error);
  const list: AdminMinistry[] = ministries.data.map((m) => ({
    id: m.id,
    name: m.name,
    active: m.active,
    chatCount: chats.data.filter((c) => c.ministry_id === m.id).length,
  }));
  return NextResponse.json(list);
}

export async function POST(request: Request) {
  const admin = await requireDestinyOneAdmin();
  if (admin instanceof NextResponse) return admin;
  const body = await parseBody(request, ministrySchema);
  if ("response" in body) return body.response;
  const { data, error } = await createServiceClient().from("d1_ministries").insert({ name: body.data.name }).select("id, name, active").single();
  if (error?.code === "23505") return NextResponse.json({ error: "There's already a ministry with that name. It may be hidden." }, { status: 409 });
  if (error) return dbFailure(error);
  await recordAudit({ action: "create", section: "destiny_one", entity: "ministry", entityId: data.id, entityLabel: data.name, summary: `Added the ministry "${data.name}" to Destiny One` });
  return NextResponse.json({ ...data, chatCount: 0 } satisfies AdminMinistry, { status: 201 });
}
