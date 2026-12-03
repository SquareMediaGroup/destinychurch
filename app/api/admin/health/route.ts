import { NextResponse } from "next/server";
import { createServiceClient } from "@/utils/supabase/service";
import type { IncidentKind } from "@/lib/statusComponents";

export const dynamic = "force-dynamic";

// GET /api/admin/health: the sidebar's "All systems working" light.
//
// Open to every admin (OPEN_PATHS in lib/adminRoles.ts): it only says whether
// anything is open on the public status page, the same thing anyone can read
// on status.destinytees.uk, and the title of the worst open incident.
//
// "unknown" when the status table can't be read, so the light says it doesn't
// know rather than claiming everything is fine.

export type AdminHealthState = "ok" | "degraded" | "down" | "maintenance" | "unknown";

export interface AdminHealth {
  state: AdminHealthState;
  /** Open incidents on the status page. */
  open: number;
  /** The worst open incident's title, for the tooltip. */
  title: string | null;
}

const SEVERITY: Record<IncidentKind, number> = { outage: 3, degraded: 2, maintenance: 1 };
const STATE: Record<IncidentKind, AdminHealthState> = {
  outage: "down",
  degraded: "degraded",
  maintenance: "maintenance",
};

export async function GET() {
  const { data, error } = await createServiceClient()
    .from("status_incidents")
    .select("title, kind")
    .is("resolved_at", null);

  if (error) {
    return NextResponse.json({ state: "unknown", open: 0, title: null } satisfies AdminHealth);
  }

  const open = (data ?? []) as { title: string; kind: IncidentKind }[];
  const worst = open.reduce<(typeof open)[number] | null>(
    (w, i) => (!w || (SEVERITY[i.kind] ?? 0) > (SEVERITY[w.kind] ?? 0) ? i : w),
    null,
  );

  return NextResponse.json({
    state: worst ? (STATE[worst.kind] ?? "degraded") : "ok",
    open: open.length,
    title: worst?.title ?? null,
  } satisfies AdminHealth);
}
