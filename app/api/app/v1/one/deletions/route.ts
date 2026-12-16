import type { D1Deletions } from "@destiny/shared";
import { createServiceClient } from "@/utils/supabase/service";
import { requireMember } from "@/lib/destinyOne/auth.server";
import { fromDbError, limit, oneJson, oneRoute } from "@/lib/destinyOne/http";

// GET /api/app/v1/one/deletions?since=<ISO time>
//
// Ids of messages deleted in my groups since then, oldest deletion first. A
// phone normally hears about a deletion live, but Realtime doesn't replay: one
// that was offline would keep showing (and storing) the message. The app asks
// here whenever it catches up. Ids only, never content.

export const dynamic = "force-dynamic";

/** Phones keep saved chats for 30 days, so nothing older matters. */
const LOOK_BACK_MS = 31 * 24 * 60 * 60 * 1000;
/** Re-cover the last minute next time, in case a deletion was still being saved. */
const OVERLAP_MS = 60_000;
const PAGE = 500;

export const GET = oneRoute(async (request) => {
  const caller = await requireMember(request);
  await limit("deletions", caller.member.id, 30);

  const now = Date.now();
  const raw = new URL(request.url).searchParams.get("since");
  const asked = raw ? Date.parse(raw) : NaN;
  const oldest = now - LOOK_BACK_MS;
  // The database's own timestamp goes back in as it came, so paging keeps its precision.
  const since = Number.isFinite(asked) && asked > oldest ? (raw as string) : new Date(oldest).toISOString();

  const supabase = createServiceClient();
  const { data: memberships, error: groupsError } = await supabase
    .from("d1_group_members")
    .select("group_id")
    .eq("member_id", caller.member.id)
    .is("left_at", null);
  if (groupsError) throw fromDbError(groupsError);

  const until = new Date(now - OVERLAP_MS).toISOString();
  const groupIds = (memberships ?? []).map((m) => m.group_id as string);
  if (groupIds.length === 0) return oneJson<D1Deletions>({ deleted: [], until, more: false });

  const { data, error } = await supabase
    .from("d1_messages")
    .select("id, group_id, deleted_at")
    .in("group_id", groupIds)
    .gte("deleted_at", since)
    .order("deleted_at", { ascending: true })
    .order("id", { ascending: true })
    .limit(PAGE);
  if (error) throw fromDbError(error);

  const rows = (data ?? []) as { id: number; group_id: string; deleted_at: string }[];
  const last = rows[rows.length - 1];
  const more = rows.length === PAGE && last.deleted_at !== since;
  return oneJson<D1Deletions>({
    deleted: rows.map((r) => ({ id: r.id, groupId: r.group_id })),
    until: more ? last.deleted_at : until,
    more,
  });
});
