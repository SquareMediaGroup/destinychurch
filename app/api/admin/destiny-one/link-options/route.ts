import { NextResponse } from "next/server";
import { requireDestinyOneAdmin } from "@/lib/destinyOne/admin.server";
import type { AdminLinkOptions } from "@/lib/destinyOne/adminTypes";
import { connectGroupNames } from "@/lib/destinyOne/connectGroups.server";
import { listMinistries } from "@/lib/destinyOne/groupLinks.server";

// GET /api/admin/destiny-one/link-options — the ministries and Connect Groups a chat can be linked to

export const dynamic = "force-dynamic";

export async function GET() {
  const admin = await requireDestinyOneAdmin();
  if (admin instanceof NextResponse) return admin;
  // Ministries are ours, so ChurchSuite being down only hides the Connect Groups.
  const [ministries, connectGroups] = await Promise.all([listMinistries(), connectGroupNames().catch(() => null)]);
  return NextResponse.json({ ministries, connectGroups } satisfies AdminLinkOptions);
}
