// Destiny One — RSVPs on church events (the Church tab).
//
// Events live in ChurchSuite; an answer is stored against the series key and
// the start of the occurrence it was given for (the series' next one). When
// that occurrence passes, the series moves on to its next date and nobody has
// answered it yet, which is what a weekly or monthly event should do.
//
// Who sees what (decided 2026-11-30): everyone gets the counts and their own
// answer; only adult leaders get names (canSeeRsvpNames). Under-18s never see
// who else is going. Table: d1_event_rsvps (20261130_02), service role only.

import "server-only";
import { canSeeRsvpNames, type D1EventRsvp, type D1EventRsvpPeople, type D1EventSummary, type D1RsvpInput } from "@destiny/shared";
import { createServiceClient } from "@/utils/supabase/service";
import type { Caller } from "@/lib/destinyOne/auth.server";
import { findUpcomingEvent } from "@/lib/destinyOne/events.server";
import { OneError, fromDbError } from "@/lib/destinyOne/http";

interface Row {
  series_key: string;
  starts_at: string;
  member_id: string;
  status: "going" | "maybe";
}

/** Same instant, whatever the text looks like ("…Z" vs "+00:00", milliseconds or not). */
const instant = (iso: string) => new Date(iso).getTime();

const EMPTY: D1EventRsvp = { going: 0, maybe: 0, mine: null };

/** Adds the counts and my answer to each event's next occurrence. */
export async function withRsvps(caller: Caller, events: D1EventSummary[]): Promise<D1EventSummary[]> {
  if (!events.length) return events;
  const { data, error } = await createServiceClient()
    .from("d1_event_rsvps")
    .select("series_key, starts_at, member_id, status")
    .in("series_key", [...new Set(events.map((e) => e.seriesKey))])
    .gte("starts_at", new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString());
  // Answers are extra: if they can't be read, the events still show.
  if (error) {
    console.error("⚠️ RSVPs could not be read:", error.message);
    return events;
  }
  const rows = (data ?? []) as Row[];
  return events.map((e) => {
    const at = instant(e.startsAt);
    const mine = rows.filter((r) => r.series_key === e.seriesKey && instant(r.starts_at) === at);
    return {
      ...e,
      rsvp: {
        going: mine.filter((r) => r.status === "going").length,
        maybe: mine.filter((r) => r.status === "maybe").length,
        mine: mine.find((r) => r.member_id === caller.member.id)?.status ?? null,
      },
    };
  });
}

async function counts(seriesKey: string, startsAt: string, memberId: string): Promise<D1EventRsvp> {
  const { data, error } = await createServiceClient()
    .from("d1_event_rsvps")
    .select("member_id, status")
    .eq("series_key", seriesKey)
    .eq("starts_at", startsAt);
  if (error) throw fromDbError(error);
  const rows = (data ?? []) as Pick<Row, "member_id" | "status">[];
  if (!rows.length) return EMPTY;
  return {
    going: rows.filter((r) => r.status === "going").length,
    maybe: rows.filter((r) => r.status === "maybe").length,
    mine: rows.find((r) => r.member_id === memberId)?.status ?? null,
  };
}

/**
 * Saves (or clears) my answer. The event is looked up again in ChurchSuite,
 * so only a real, upcoming occurrence can be answered, and the stored name is
 * the calendar's, not the app's.
 */
export async function setRsvp(caller: Caller, input: D1RsvpInput): Promise<D1EventRsvp> {
  const event = await findUpcomingEvent({ seriesKey: input.seriesKey, slug: input.slug });
  if (instant(event.startsAt) !== instant(input.startsAt)) {
    throw new OneError("invalid", "This event's date has changed. Pull down to refresh, then try again.");
  }
  const startsAt = new Date(event.startsAt).toISOString();
  const db = createServiceClient();

  if (input.status) {
    const { error } = await db.from("d1_event_rsvps").upsert(
      {
        series_key: event.seriesKey,
        starts_at: startsAt,
        member_id: caller.member.id,
        status: input.status,
        event_name: event.name.slice(0, 300),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "series_key,starts_at,member_id" },
    );
    if (error) throw fromDbError(error);
  } else {
    const { error } = await db
      .from("d1_event_rsvps")
      .delete()
      .eq("series_key", event.seriesKey)
      .eq("starts_at", startsAt)
      .eq("member_id", caller.member.id);
    if (error) throw fromDbError(error);
  }

  // Housekeeping: answers for events over 30 days old aren't needed. Cheap, and never blocks the answer.
  void db.rpc("d1_purge_past_rsvps").then(({ error }) => {
    if (error) console.error("⚠️ RSVP purge failed:", error.message);
  });

  return counts(event.seriesKey, startsAt, caller.member.id);
}

/** Names of who's going and who might, for adult leaders only. Former members are left out. */
export async function rsvpPeople(caller: Caller, seriesKey: string, startsAt: string): Promise<D1EventRsvpPeople> {
  if (!canSeeRsvpNames(caller.policy)) {
    throw new OneError("forbidden", "Only leaders can see who's going.");
  }
  const { data, error } = await createServiceClient()
    .from("d1_event_rsvps")
    .select("status, created_at, member:d1_members!inner(id, display_name, status)")
    .eq("series_key", seriesKey)
    .eq("starts_at", new Date(startsAt).toISOString())
    .eq("member.status", "active")
    .order("created_at", { ascending: true });
  if (error) throw fromDbError(error);
  const people: D1EventRsvpPeople = { going: [], maybe: [] };
  for (const row of (data ?? []) as unknown as { status: "going" | "maybe"; member: { id: string; display_name: string } }[]) {
    people[row.status].push({ id: row.member.id, displayName: row.member.display_name });
  }
  return people;
}
