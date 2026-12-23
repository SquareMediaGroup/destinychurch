// Destiny One — the Event attach picker's feed, and turning a picked event
// into the immutable snapshot a message carries. Reuses the same public
// ChurchSuite calendar feed and index the website's own events API
// (app/api/app/v1/events/route.ts) already builds from, so an event picked in
// chat shares its slug/URL with the website.
//
// Snapshot-as-of-send, not a live mirror: never trust the client's own copy of
// an event (it could be stale or made up), so this always re-fetches and
// re-derives the snapshot server-side from the ref's slug + seriesKey alone.

import "server-only";
import { buildEventIndex, fetchChurchSuiteEventsResult, type D1EventContent, type D1EventRef, type D1EventSummary } from "@destiny/shared";
import { serializeEventSeries } from "@/lib/appSerializers";
import { RESERVED_EVENT_SLUGS } from "@/lib/events";
import { OneError } from "@/lib/destinyOne/http";

async function loadIndex() {
  const result = await fetchChurchSuiteEventsResult({ next: { revalidate: 300 } });
  if (!result.ok) {
    throw new OneError("unavailable", "Events are temporarily unavailable. Please try again shortly.");
  }
  return buildEventIndex(result.events, { reservedSlugs: RESERVED_EVENT_SLUGS });
}

function summarise(series: Parameters<typeof serializeEventSeries>[0]): D1EventSummary {
  const s = serializeEventSeries(series);
  return {
    seriesKey: s.seriesKey,
    slug: s.slug,
    name: s.name,
    startsAt: s.next.startsAt,
    endsAt: s.next.endsAt,
    location: s.location?.name ?? null,
    thumbnailUrl: s.thumbnailUrl,
    imageUrl: s.imageUrl,
    summary: s.summary,
    webUrl: s.webUrl,
    signupUrl: s.signupUrl,
  };
}

/** ChurchSuite's own id and sign-up page for an upcoming event's next date. */
export async function findEventSignup(slug: string): Promise<{ eventId: number; url: string | null } | null> {
  const series = (await loadIndex()).bySlug.get(slug);
  return series ? { eventId: series.primary.id, url: serializeEventSeries(series).signupUrl } : null;
}

export async function listUpcomingEvents(): Promise<D1EventSummary[]> {
  const index = await loadIndex();
  return index.series.map(summarise);
}

/** One upcoming event, looked up again from the calendar (for an RSVP). */
export async function findUpcomingEvent(ref: D1EventRef): Promise<D1EventSummary> {
  const index = await loadIndex();
  const series = index.bySlug.get(ref.slug);
  if (!series || series.seriesKey !== ref.seriesKey) {
    throw new OneError("not_found", "That event isn't available anymore.");
  }
  return summarise(series);
}

export async function buildEventSnapshot(ref: D1EventRef): Promise<D1EventContent> {
  const index = await loadIndex();
  const series = index.bySlug.get(ref.slug);
  if (!series || series.seriesKey !== ref.seriesKey) {
    throw new OneError("not_found", "That event isn't available anymore.");
  }
  const s = serializeEventSeries(series);
  return {
    kind: "event",
    event: {
      seriesKey: s.seriesKey,
      slug: s.slug,
      name: s.name,
      startsAt: s.next.startsAt,
      location: s.location?.name ?? null,
      imageUrl: s.thumbnailUrl,
      webUrl: s.webUrl,
    },
  };
}
