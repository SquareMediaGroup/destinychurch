// An event's page, from the Church tab or Upcoming events: picture, when and
// where, Going / Maybe, a reminder, what it's about, and tickets or sign-up
// (ChurchSuite) pinned to the bottom. Adult leaders also see who's going (decided 2026-11-30:
// everyone else gets the counts only).
//
// The event comes from the events list already loaded (useEvents), so the
// page opens with no wait. Params: slug, and webUrl from a chat's event card.

import { Alert, Image, Linking, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import type { D1EventSummary } from "@destiny/shared";
import { ticketLabel } from "@/components/ChurchHome";
import { ChurchPage, Pill, Tag, openIcs, openMaps } from "@/components/ChurchParts";
import { Icon, type IconName } from "@/components/Icon";
import { RsvpButtons } from "@/components/Rsvp";
import { Avatar, Card, EmptyState, ErrorState, SectionLabel, Separator, SettingsRow, SkeletonRows, TextButton, Toggle } from "@/components/ui";
import { clock12, eventDay, shortDay } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { useChurchInfo, useEventTickets, useEvents, useRsvpPeople } from "@/lib/queries";
import { setReminder, useReminder } from "@/state/eventReminders";
import { errorMessage, useSession } from "@/state/session";
import type { HeaderGroups } from "@/state/topButtons";
import { useTheme } from "@/theme/tokens";

const endsSameDay = (e: D1EventSummary) => !!e.endsAt && e.endsAt !== e.startsAt && new Date(e.endsAt).toDateString() === new Date(e.startsAt).toDateString();

export default function EventPage() {
  // webUrl: from an event card in a chat, so a finished event can still be opened on the website.
  const { slug, webUrl } = useLocalSearchParams<{ slug: string; webUrl?: string }>();
  const { data: events, error, refetch } = useEvents();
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
            <SettingsRow icon="external" label="View it on the website" onPress={() => void WebBrowser.openBrowserAsync(webUrl)} />
          </Card>
        ) : null}
      </>
    );

  const share: HeaderGroups | undefined = event
    ? [[{ id: "share", symbol: "square.and.arrow.up", icon: "share", label: "Share to a chat", onPress: () => router.push({ pathname: "/send-event", params: { seriesKey: event.seriesKey, slug: event.slug, name: event.name } }) }]]
    : undefined;

  return (
    <ChurchPage refresh={() => refetch()} corner={share} footer={event?.signupUrl ? <SignUp event={event} url={event.signupUrl} /> : undefined}>
      {body}
    </ChurchPage>
  );
}

/** "Get tickets · £5", or "Sign up" when ChurchSuite lists none. Once you're signed up it says so. */
function SignUp({ event, url }: { event: D1EventSummary; url: string }) {
  const t = useTheme();
  const { data, refetch } = useEventTickets(event.slug);
  const label = ticketLabel(data?.tickets);
  // Opened from here, so ask ChurchSuite again on the way back.
  const open = () => void WebBrowser.openBrowserAsync(url).then(() => refetch());
  if (data?.signedUp) {
    return (
      <View style={{ minHeight: 50, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 4 }}>
        <Icon name="checkCircle" size={24} color={t.tint} />
        <Text style={{ flex: 1, fontSize: 17, fontWeight: "600", color: t.text }}>You&apos;re signed up</Text>
        <TextButton label="Sign-up page" onPress={open} />
      </View>
    );
  }
  if (label === "Sold out") return <Text style={{ paddingVertical: 14, textAlign: "center", fontSize: 17, fontWeight: "600", color: t.muted }}>Sold out</Text>;
  if (!label) return <Pill tone="orange" label="Sign up" onPress={open} />;
  return <Pill tone="orange" label={`Get tickets · ${label}`} onPress={() => router.push({ pathname: "/tickets", params: { slug: event.slug } })} />;
}

function Fact({ icon, title, body }: { icon: IconName; title: string; body?: string | null }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 12, paddingHorizontal: 16 }}>
      <Icon name={icon} size={22} color={t.tint} />
      <View style={{ flex: 1, gap: 1 }}>
        <Text style={{ fontSize: 16, fontWeight: "600", color: t.text }}>{title}</Text>
        {body ? <Text style={{ fontSize: 14, color: t.muted }}>{body}</Text> : null}
      </View>
    </View>
  );
}

function Details({ event }: { event: D1EventSummary }) {
  const t = useTheme();
  const { isLeader } = useSession();
  const info = useChurchInfo();
  const tickets = useEventTickets(event.slug, !!event.signupUrl);
  const picture = event.imageUrl ?? event.thumbnailUrl;
  // The church's own building: ChurchSuite has its name, we have its address.
  const home = !!event.location && /destiny (centre|church)/i.test(event.location) ? info.data : undefined;
  const closes = (tickets.data?.tickets ?? []).map((x) => x.closesAt).filter((x) => x !== null).sort().at(-1);
  const [day, time] = eventDay(event.startsAt).split(", ");

  return (
    <>
      {picture ? <Image source={{ uri: picture }} accessibilityIgnoresInvertColors style={{ width: "100%", aspectRatio: 16 / 9, borderRadius: 22, backgroundColor: t.fill }} resizeMode="cover" /> : null}

      <View style={{ gap: 10, paddingHorizontal: 4 }}>
        <Text accessibilityRole="header" maxFontSizeMultiplier={1.5} style={{ fontSize: 28, fontWeight: "700", color: t.text }}>
          {event.name}
        </Text>
        {closes ? <Tag label={`Tickets close ${shortDay(closes)}`} /> : null}
      </View>

      <Card>
        <Fact icon="calendar" title={day} body={endsSameDay(event) ? `${time} to ${clock12(event.endsAt!)}` : time} />
        {event.location ? <Separator inset={52} /> : null}
        {event.location ? <Fact icon="location" title={event.location} body={home?.address.replace(`${event.location}, `, "")} /> : null}
      </Card>

      <View style={{ flexDirection: "row", gap: 10 }}>
        {event.location ? <Pill snug tone="card" icon="location" label="Directions" onPress={() => openMaps(home?.address ?? event.location!)} /> : null}
        {/* The website's calendar file: iPhone offers to add it, with no calendar permission needed. */}
        <Pill snug tone="card" icon="calendar" label="Add to calendar" onPress={() => openIcs(`/api/events/${encodeURIComponent(event.slug)}/ics`)} />
      </View>

      <Card style={{ padding: 14 }}>
        <RsvpButtons event={event} />
      </Card>

      <Reminder event={event} />

      {event.summary ? <Text style={{ fontSize: 16, lineHeight: 23, color: t.text, paddingHorizontal: 4 }}>{event.summary}</Text> : null}

      <Card>
        <SettingsRow icon="external" label="Full details on the website" onPress={() => void WebBrowser.openBrowserAsync(event.webUrl)} />
      </Card>

      {isLeader ? <WhoIsGoing event={event} /> : null}
    </>
  );
}

/** A notification from this phone, the day before and an hour before. */
function Reminder({ event }: { event: D1EventSummary }) {
  const t = useTheme();
  const on = useReminder(event);
  const change = async (next: boolean) => {
    haptic.selection();
    const result = await setReminder(event, next).catch(() => "failed" as const);
    if (result === "denied") {
      Alert.alert("Notifications are off", "Turn on notifications for Destiny One in Settings to get a reminder.", [
        { text: "Not now", style: "cancel" },
        { text: "Open Settings", onPress: () => void Linking.openSettings() },
      ]);
    } else if (result === "too_late") Alert.alert("This starts very soon", "It's too late to set a reminder.");
    else if (result === "failed") Alert.alert("Couldn't set a reminder", "Please try again.");
  };
  return (
    <Card style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 12, paddingHorizontal: 16 }}>
      <Icon name="bell" size={22} color={t.tint} />
      <View style={{ flex: 1, gap: 1 }}>
        <Text style={{ fontSize: 17, color: t.text }}>Remind me</Text>
        <Text style={{ fontSize: 13, color: t.muted }}>The day before and one hour before</Text>
      </View>
      <Toggle value={on} onValueChange={(v) => void change(v)} accessibilityLabel="Remind me the day before and one hour before" />
    </Card>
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
