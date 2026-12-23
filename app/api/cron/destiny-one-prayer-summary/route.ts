// Destiny One prayer summary (daily 18:30).
//
// "I prayed" taps notify nobody as they happen. A member who has opted in
// (Notifications in the app; off by default) gets one notification a day saying
// how many people prayed for their requests in the last 24 hours, with no
// names and none of the request's text. d1_prayer_summary_due() (supabase/
// migrations/20261112_01_destiny_one_prayer_requests.sql) works out who.

import { NextResponse } from "next/server";
import { createServiceClient } from "@/utils/supabase/service";
import { pushNotice } from "@/lib/destinyOne/push.server";
import { sendOpsAlert } from "@/lib/destinyOne/opsAlertEmail.server";

export const dynamic = "force-dynamic";

/** Which group each person was last prayed for in, so a tap opens its Prayer page. */
async function latestPrayedGroups(memberIds: string[]): Promise<Map<string, string>> {
  const found = new Map<string, string>();
  if (memberIds.length === 0) return found;
  const { data, error } = await createServiceClient()
    .from("d1_prayer_taps")
    .select("created_at, d1_prayer_requests!inner(group_id, member_id)")
    .in("d1_prayer_requests.member_id", memberIds)
    .gt("created_at", new Date(Date.now() - 86_400_000).toISOString())
    .order("created_at", { ascending: false });
  if (error) {
    console.warn("⚠️ Destiny One prayer summary: no group to open:", error.message);
    return found;
  }
  for (const row of data ?? []) {
    const request = row.d1_prayer_requests as unknown as { group_id: string; member_id: string };
    if (!found.has(request.member_id)) found.set(request.member_id, request.group_id);
  }
  return found;
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    console.error("⚠️ CRON_SECRET is not set — refusing to send the Destiny One prayer summary.");
    return NextResponse.json({ error: "Not configured." }, { status: 503 });
  }
  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data, error } = await createServiceClient().rpc("d1_prayer_summary_due");
  if (error) {
    console.error("⚠️ Destiny One prayer summary failed:", error.message);
    await sendOpsAlert("prayer summary", error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const rows = (data ?? []) as { member_id: string; people: number }[];
  const groups = await latestPrayedGroups(rows.map((r) => r.member_id));
  for (const row of rows) {
    const text = row.people === 1 ? "1 person prayed for you today." : `${row.people} people prayed for you today.`;
    await pushNotice(row.member_id, "Destiny One", text, { prayerSummary: true, ...(groups.has(row.member_id) ? { groupId: groups.get(row.member_id) } : {}) });
  }
  console.log("🙏 Destiny One prayer summary:", { sent: rows.length });
  return NextResponse.json({ ok: true, sent: rows.length });
}
