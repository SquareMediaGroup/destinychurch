// An event's page, from the Church tab or Upcoming events: picture, when and
// where, Going / Maybe, what it's about, then Share to a chat and the
// website's page. Adult leaders also see who's going (decided 2026-11-30:
// everyone else gets the counts only).
//
// The event comes from the events list already loaded (useEvents), so the
// page opens with no wait. Params: slug, and webUrl from a chat's event card.

import { Image, Linking, Platform, RefreshControl, ScrollView, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { D1EventSummary } from "@destiny/shared";
import { Icon } from "@/components/Icon";
import { RsvpButtons } from "@/components/Rsvp";
import { Avatar, Card, EmptyState, ErrorState, FloatingBack, SectionLabel, Separator, SettingsRow, SkeletonRows } from "@/components/ui";
import { clock, eventWhen } from "@/lib/format";
import { useEvents, useRsvpPeople } from "@/lib/queries";
import { errorMessage, useSession } from "@/state/session";
import { ORANGE, useTheme } from "@/theme/tokens";
import { config } from "@/lib/config";
import { usePullRefresh } from "@/lib/usePullRefresh";

/** "14 December, 18:30 to 20:00", or just the start when the end is the same moment or another day. */
function when(e: D1EventSummary): string {
  const start = eventWhen(e.startsAt);
  if (!e.endsAt || e.endsAt === e.startsAt) return start;
  const sameDay = new Date(e.endsAt).toDateString() === new Date(e.startsAt).toDateString();
  return sameDay ? `${start} to ${clock(e.endsAt)}` : start;
}

export default function EventPage() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  // webUrl: from an event card in a chat, so a finished event can still be opened on the website.
  const { slug, webUrl } = useLocalSearchParams<{ slug: string; webUrl?: string }>();
  const { data: events, error, refetch } = useEvents();
  const pull = usePullRefresh(refetch);
  const event = events?.find((e) => e.slug === slug);

  let body;
  if (event) body = <Details event={event} />;
  else if (error && !events) body = <ErrorState message={errorMessage(error)} onRetry={() => void refetch()} />;
  else if (!events) body = <SkeletonRows count={4} avatar={44} />;
  else
    body = (
      <>
        <EmptyState title="This event has finished" body="It's no longer on the church calendar." />
        {webUrl ? (
          <Card>
            <SettingsRow icon="info" label="View it on the website" onPress={() => void WebBrowser.openBrowserAsync(webUrl)} />
          </Card>
        ) : null}
      </>
    );

  return (
    <View style={{ flex: 1, backgroundColor: t.grouped }}>
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + 56, paddingLeft: insets.left + 16, paddingRight: insets.right + 16, paddingBottom: insets.bottom + 40, gap: 20 }}
        refreshControl={<RefreshControl {...pull} tintColor={ORANGE} />}
      >
        {body}
      </ScrollView>
      <FloatingBack background={t.grouped} />
    </View>
  );
}

const mapsUrl = (place: string) => (Platform.OS === "ios" ? `https://maps.apple.com/?q=${encodeURIComponent(place)}` : `geo:0,0?q=${encodeURIComponent(place)}`);

function Details({ event }: { event: D1EventSummary }) {
  const t = useTheme();
  const { isLeader } = useSession();
  const picture = event.imageUrl ?? event.thumbnailUrl;

  return (
    <>
      {picture ? (
        <Image
          source={{ uri: picture }}
          accessibilityIgnoresInvertColors
          style={{ width: "100%", aspectRatio: 16 / 9, borderRadius: 20, backgroundColor: t.fill }}
          resizeMode="cover"
        />
      ) : null}

      <View style={{ gap: 6, paddingHorizontal: 4 }}>
        <Text accessibilityRole="header" maxFontSizeMultiplier={1.5} style={{ fontSize: 28, fontWeight: "700", color: t.text }}>
          {event.name}
        </Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Icon name="calendar" size={16} color={t.muted} />
          <Text style={{ flex: 1, fontSize: 16, color: t.muted }}>{when(event)}</Text>
        </View>
        {event.location ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Icon name="location" size={16} color={t.muted} />
            <Text style={{ flex: 1, fontSize: 16, color: t.muted }}>{event.location}</Text>
          </View>
        ) : null}
      </View>

      <Card style={{ padding: 14 }}>
        <RsvpButtons event={event} />
      </Card>

      {event.summary ? (
        <Text style={{ fontSize: 16, lineHeight: 23, color: t.text, paddingHorizontal: 4 }}>{event.summary}</Text>
      ) : null}

      <Card>
        <SettingsRow
          icon="share"
          label="Share to a chat"
          onPress={() => router.push({ pathname: "/send-event", params: { seriesKey: event.seriesKey, slug: event.slug, name: event.name } })}
        />
        <Separator inset={56} />
        {/* The website's calendar file: iPhone offers to add it, with no calendar permission needed. */}
        <SettingsRow icon="calendar" label="Add to calendar" onPress={() => void WebBrowser.openBrowserAsync(`${config.apiBaseUrl}/api/events/${encodeURIComponent(event.slug)}/ics`)} />
        {event.location ? (
          <>
            <Separator inset={56} />
            <SettingsRow icon="location" label="Open in Maps" onPress={() => void Linking.openURL(mapsUrl(event.location!)).catch(() => undefined)} />
          </>
        ) : null}
        <Separator inset={56} />
        <SettingsRow icon="info" label="Full details and sign-up" onPress={() => void WebBrowser.openBrowserAsync(event.webUrl)} />
      </Card>

      {isLeader ? <WhoIsGoing event={event} /> : null}
    </>
  );
}

/** Leaders only: names of who's going and who might, in the order they answered. */
function WhoIsGoing({ event }: { event: D1EventSummary }) {
  const t = useTheme();
  const { data, error, refetch } = useRsvpPeople(event.seriesKey, event.startsAt, true);

  const list = (label: string, people: { id: string; displayName: string }[]) =>
    people.length ? (
      <View style={{ gap: 7 }}>
        <SectionLabel>{`${label} (${people.length})`}</SectionLabel>
        <Card>
          {people.map((p, i) => (
            <View key={p.id}>
              {i > 0 ? <Separator inset={60} /> : null}
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, paddingHorizontal: 16 }}>
                <Avatar name={p.displayName} size={32} />
                <Text numberOfLines={1} style={{ flex: 1, fontSize: 16, color: t.text }}>{p.displayName}</Text>
              </View>
            </View>
          ))}
        </Card>
      </View>
    ) : null;

  if (error) return <ErrorState message={errorMessage(error)} onRetry={() => void refetch()} />;
  if (!data) return null;
  return (
    <View style={{ gap: 16 }}>
      <Text style={{ fontSize: 13, color: t.subtle, paddingHorizontal: 4 }}>Only leaders can see who has answered. Everyone else sees the numbers.</Text>
      {list("Going", data.going)}
      {list("Maybe", data.maybe)}
    </View>
  );
}
