// Church tab (V1, decided 2026-11-30): what's happening at church, in one
// place. From the top:
//   - Live now (when the service is streaming), else the next service
//   - Serving: "You're serving today" from the ChurchSuite rota, else the
//     team checklists list (components/Serving.tsx). On the rota, the
//     service plan too (service-plan/[id].tsx)
//   - Coming up: the next few events with Going / Maybe, "See all"
//   - Sermons: the latest playable right here, then the ones before it
//   - Songs from the last service (ChurchSuite Planning)
//   - Give: the website's giving page, opened in Safari outside the app
//     (App Store rules on donations, Guideline 3.2.2)
//
// Events come from /one/events (with RSVPs), everything else from /one/church.
// On iOS 26 the title and the blur under it are the system's (_layout.tsx).
//
// Each part copes on its own: YouTube being down empties Sermons and offers
// the channel instead, and the rest of the tab still works.

import { Fragment } from "react";
import { Animated, Image, Linking, Pressable, RefreshControl, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { ScrollEdgeBlur, useScrollEdge } from "@/components/ScrollEdgeBlur";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { D1Church, D1EventSummary, D1RecentSongs, D1Sermon, D1ServicePlanSummary, D1Serving } from "@destiny/shared";
import { useTabBarClearance, withTabBarInsets } from "@/components/ScreenInsets";
import { liquidGlass } from "@/components/GlassSurface";
import { Icon, type IconName } from "@/components/Icon";
import { PressableScale } from "@/components/Motion";
import { RsvpTag, rsvpSummary } from "@/components/Rsvp";
import { ServingCard, TeamList, londonToday, servingDay } from "@/components/Serving";
import { SermonPlayer, sermonWatchUrl } from "@/components/SermonPlayer";
import { Bone, Card, ErrorState, LargeTitle, Separator, SettingsRow, TextButton } from "@/components/ui";
import { eventWhen } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { useChurch, useEvents, useRecentSongs, useServing } from "@/lib/queries";
import { errorMessage } from "@/state/session";
import { ORANGE, INK, useTheme } from "@/theme/tokens";

const COMING_UP = 4;

export default withTabBarInsets(Church);

function Church() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const bottomPad = useTabBarClearance(110);
  const edge = useScrollEdge();
  const church = useChurch();
  const events = useEvents();
  const serving = useServing();
  const songs = useRecentSongs();
  const refreshing = church.isRefetching || events.isRefetching || serving.isRefetching;

  function refresh() {
    void church.refetch();
    void events.refetch();
    void serving.refetch();
    void songs.refetch();
  }

  const content = (
    <Animated.ScrollView
      onScroll={liquidGlass ? undefined : edge.onScroll}
      scrollEventThrottle={16}
      style={{ flex: 1, backgroundColor: t.grouped }}
      // The system bar and tab bar inset the content themselves; without them we pad for both.
      contentInsetAdjustmentBehavior={liquidGlass ? "automatic" : "never"}
      contentContainerStyle={{ paddingTop: liquidGlass ? 8 : insets.top + 52, paddingLeft: insets.left + 16, paddingRight: insets.right + 16, paddingBottom: liquidGlass ? 24 : bottomPad, gap: 26 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={ORANGE} />}
    >
      {liquidGlass ? null : <LargeTitle style={{ paddingHorizontal: 4 }}>Church</LargeTitle>}

      {church.data ? <LiveOrNext church={church.data} /> : church.error ? null : <Bone height={92} radius={22} />}

      <Serving data={serving.data} loading={serving.isLoading} />

      <ComingUp events={events.data} error={events.error} onRetry={() => void events.refetch()} />

      {church.data ? (
        <Sermons church={church.data} />
      ) : church.error ? (
        <ErrorState message={errorMessage(church.error)} onRetry={() => void church.refetch()} />
      ) : (
        <Bone height={200} radius={22} />
      )}

      <Songs data={songs.data} />

      {church.data ? <Give url={church.data.giveUrl} /> : null}
    </Animated.ScrollView>
  );

  // The scroll view has to be the screen's first view for the system bar to follow it.
  if (liquidGlass) return content;

  return (
    <View style={{ flex: 1, backgroundColor: t.grouped }}>
      {content}
      <ScrollEdgeBlur background={t.grouped} title="Church" scrollY={edge.scrollY} />
    </View>
  );
}

function Heading({ title, action }: { title: string; action?: { label: string; onPress: () => void } }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 4 }}>
      <Text accessibilityRole="header" maxFontSizeMultiplier={1.4} style={{ fontSize: 22, fontWeight: "700", color: t.text }}>
        {title}
      </Text>
      {action ? <TextButton label={action.label} onPress={action.onPress} /> : null}
    </View>
  );
}

/** A big tappable card: icon in a round well, title, a line under it. */
function BigCard({ icon, iconBg, iconColor, title, body, onPress, accessibilityLabel }: { icon: IconName; iconBg: string; iconColor: string; title: string; body: string; onPress: () => void; accessibilityLabel?: string }) {
  const t = useTheme();
  return (
    <PressableScale onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? `${title}. ${body}`} scaleTo={0.98}>
      <Card shadow style={{ flexDirection: "row", alignItems: "center", gap: 14, padding: 16 }}>
        <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: iconBg, alignItems: "center", justifyContent: "center" }}>
          <Icon name={icon} size={24} color={iconColor} strokeWidth={2} />
        </View>
        <View style={{ flex: 1, gap: 3 }}>
          <Text maxFontSizeMultiplier={1.4} style={{ fontSize: 18, fontWeight: "700", color: t.text }}>{title}</Text>
          <Text style={{ fontSize: 15, color: t.muted }}>{body}</Text>
        </View>
        <Icon name="chevronRight" size={14} color={t.subtle} strokeWidth={2.4} />
      </Card>
    </PressableScale>
  );
}

/**
 * Serving-team checklists. On the rota this week: "You're serving" cards and a
 * way to any other checklist. Otherwise, or when ChurchSuite is down (upcoming
 * is null), the team list. Hidden if it can't load at all: it isn't the tab's
 * main job, and the rest of the tab still works.
 */
function Serving({ data, loading }: { data: D1Serving | undefined; loading: boolean }) {
  if (loading) return <Bone height={120} radius={22} />;
  const plans = data?.plans ?? [];
  if (!data || (!data.teams.length && !plans.length)) return null;
  const counts = new Map(data.teams.flatMap((t) => t.checklists.map((c) => [c.slug, c.taskCount] as const)));
  const slots = (data.upcoming ?? []).slice(0, 2);
  if (slots.length) {
    return (
      <View style={{ gap: 10 }}>
        {slots.map((s) => (
          <ServingCard key={`${s.checklistSlug}:${s.serviceDate}`} slot={s} taskCount={counts.get(s.checklistSlug) ?? 0} />
        ))}
        <Card>
          {plans.map((p) => (
            <Fragment key={p.id}>
              <PlanRow plan={p} />
              <Separator inset={62} />
            </Fragment>
          ))}
          <SettingsRow label="Open a different checklist" onPress={() => router.push("/checklists")} />
        </Card>
      </View>
    );
  }
  return (
    <View style={{ gap: 10 }}>
      <Heading title="Serving" />
      {plans.length ? (
        <Card>
          {plans.map((p, i) => (
            <Fragment key={p.id}>
              {i > 0 ? <Separator inset={62} /> : null}
              <PlanRow plan={p} />
            </Fragment>
          ))}
        </Card>
      ) : null}
      {data.teams.length ? <TeamList teams={data.teams} date={londonToday()} /> : null}
    </View>
  );
}

/** Opens a service's running order. Only there for people on the rota that day. */
function PlanRow({ plan }: { plan: D1ServicePlanSummary }) {
  const day = servingDay(plan.date).replace(/^./, (c) => c.toUpperCase());
  return (
    <SettingsRow
      icon="docLines"
      label="Service plan"
      value={plan.time ? `${day}, ${plan.time}` : day}
      onPress={() => {
        haptic.selection();
        router.push({ pathname: "/service-plan/[id]", params: { id: String(plan.id) } });
      }}
    />
  );
}

/** The songs from the last service. Hidden when there are none, or ChurchSuite can't be read. */
function Songs({ data }: { data: D1RecentSongs | undefined }) {
  if (!data?.date || !data.songs.length) return null;
  const day = new Date(`${data.date}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" });
  return (
    <Card>
      <SettingsRow
        icon="music"
        label={`Songs from ${day}`}
        onPress={() => {
          haptic.selection();
          router.push("/songs");
        }}
      />
    </Card>
  );
}

/** Live now (red), or when the next service is, which also opens the channel to watch online. */
function LiveOrNext({ church }: { church: D1Church }) {
  const t = useTheme();
  const live = church.live?.live && church.live.videoId ? church.live : null;
  if (live?.videoId) {
    const videoId = live.videoId;
    return (
      <BigCard
        icon="play"
        iconBg="#D93A2B"
        iconColor="#FFFFFF"
        title="Live now"
        body={live.title ?? "Watch the service as it happens."}
        accessibilityLabel={`Live now. ${live.title ?? "Watch the service"}`}
        onPress={() => {
          haptic.selection();
          void WebBrowser.openBrowserAsync(sermonWatchUrl(videoId));
        }}
      />
    );
  }
  return (
    <BigCard
      icon="clock"
      iconBg={t.fill}
      iconColor={t.text}
      title={`Next service: ${church.nextService.label}`}
      body="At the Destiny Centre, or watch online when it starts."
      onPress={() => void WebBrowser.openBrowserAsync(church.channelUrl)}
    />
  );
}

function ComingUp({ events, error, onRetry }: { events: D1EventSummary[] | undefined; error: unknown; onRetry: () => void }) {
  const t = useTheme();
  const next = [...(events ?? [])].sort((a, b) => a.startsAt.localeCompare(b.startsAt)).slice(0, COMING_UP);
  return (
    <View style={{ gap: 10 }}>
      <Heading title="Coming up" action={events?.length ? { label: "See all", onPress: () => router.push("/events") } : undefined} />
      {error && !events ? (
        <ErrorState message={errorMessage(error)} onRetry={onRetry} />
      ) : !events ? (
        <Bone height={84} radius={22} />
      ) : next.length ? (
        <Card>
          {next.map((e, i) => (
            <EventLine key={e.seriesKey} event={e} first={i === 0} />
          ))}
        </Card>
      ) : (
        <Card style={{ padding: 16 }}>
          <Text style={{ fontSize: 15, textAlign: "center", color: t.muted }}>Nothing is on the calendar right now.</Text>
        </Card>
      )}
    </View>
  );
}

/** One event in Coming up: date tile, name, when, your answer or the count. Opens the event page. */
function EventLine({ event, first }: { event: D1EventSummary; first: boolean }) {
  const t = useTheme();
  const d = new Date(event.startsAt);
  const summary = rsvpSummary(event);
  const mine = event.rsvp?.mine ?? null;
  return (
    <Pressable
      onPress={() => {
        haptic.selection();
        router.push({ pathname: "/event/[slug]", params: { slug: event.slug } });
      }}
      accessibilityRole="button"
      accessibilityLabel={[event.name, eventWhen(event.startsAt), mine ? `You said ${mine === "going" ? "going" : "maybe"}` : summary].filter(Boolean).join(". ")}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, backgroundColor: pressed ? t.fill : "transparent", borderTopWidth: first ? 0 : 0.5, borderTopColor: t.glassLine })}
    >
      <View style={{ width: 52, height: 56, borderRadius: 12, backgroundColor: t.fill, alignItems: "center", justifyContent: "center" }}>
        <Text maxFontSizeMultiplier={1.2} style={{ fontSize: 12, fontWeight: "700", color: ORANGE, textTransform: "uppercase" }}>
          {d.toLocaleDateString("en-GB", { month: "short" })}
        </Text>
        <Text maxFontSizeMultiplier={1.2} style={{ fontSize: 22, fontWeight: "700", color: t.text }}>{d.getDate()}</Text>
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <Text numberOfLines={2} style={{ fontSize: 16, fontWeight: "600", color: t.text }}>{event.name}</Text>
        <Text numberOfLines={1} style={{ fontSize: 13, color: t.muted }}>
          {eventWhen(event.startsAt)}
          {event.location ? ` · ${event.location}` : ""}
        </Text>
        {mine ? <RsvpTag status={mine} /> : summary ? <Text style={{ fontSize: 13, color: t.subtle }}>{summary}</Text> : null}
      </View>
      <Icon name="chevronRight" size={14} color={t.subtle} strokeWidth={2.4} />
    </Pressable>
  );
}

function duration(seconds: number | null): string | null {
  if (!seconds) return null;
  const mins = Math.round(seconds / 60);
  return mins >= 60 ? `${Math.floor(mins / 60)} hr ${mins % 60} min` : `${mins} min`;
}

function sermonLine(s: D1Sermon): string {
  const date = new Date(s.publishedAt).toLocaleDateString("en-GB", { day: "numeric", month: "long" });
  return [s.speaker, date, duration(s.durationSeconds)].filter(Boolean).join(" · ");
}

/** The latest sermon plays right here; the ones before it scroll sideways and open in the in-app browser. */
function Sermons({ church }: { church: D1Church }) {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const cardWidth = Math.min(640, width - insets.left - insets.right - 32);
  const [latest, ...earlier] = church.sermons;

  if (!latest) {
    return (
      <View style={{ gap: 10 }}>
        <Heading title="Sermons" />
        <BigCard
          icon="play"
          iconBg={t.fill}
          iconColor={t.text}
          title="Watch on YouTube"
          body="Sermons can't load here right now. They're all on the church's channel."
          onPress={() => void WebBrowser.openBrowserAsync(church.channelUrl)}
        />
      </View>
    );
  }

  return (
    <View style={{ gap: 10 }}>
      <Heading title="Sermons" action={{ label: "See all", onPress: () => void WebBrowser.openBrowserAsync(church.channelUrl) }} />
      <Card shadow style={{ overflow: "hidden" }}>
        <SermonPlayer videoId={latest.id} title={latest.title} thumbnailUrl={latest.thumbnailUrl} width={cardWidth} />
        <View style={{ padding: 14, gap: 3 }}>
          <Text numberOfLines={2} style={{ fontSize: 17, fontWeight: "700", color: t.text }}>{latest.title}</Text>
          <Text numberOfLines={1} style={{ fontSize: 14, color: t.muted }}>{sermonLine(latest)}</Text>
        </View>
      </Card>
      {earlier.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingRight: 4 }} style={{ marginHorizontal: -4, paddingHorizontal: 4 }}>
          {earlier.map((s) => (
            <Pressable
              key={s.id}
              onPress={() => void WebBrowser.openBrowserAsync(sermonWatchUrl(s.id))}
              accessibilityRole="button"
              accessibilityLabel={`${s.title}. ${sermonLine(s)}`}
              style={({ pressed }) => ({ width: 220, gap: 6, opacity: pressed ? 0.8 : 1 })}
            >
              <Image source={{ uri: s.thumbnailUrl }} accessibilityIgnoresInvertColors style={{ width: 220, aspectRatio: 16 / 9, borderRadius: 14, backgroundColor: t.fill }} />
              <Text numberOfLines={2} style={{ fontSize: 15, fontWeight: "600", color: t.text }}>{s.title}</Text>
              <Text numberOfLines={2} style={{ fontSize: 13, color: t.muted }}>{sermonLine(s)}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
    </View>
  );
}

/** Giving, outside the app: the phone's browser, not the in-app one (App Store Guideline 3.2.2). */
function Give({ url }: { url: string }) {
  return (
    <View style={{ gap: 10 }}>
      <Heading title="Give" />
      <BigCard
        icon="heart"
        iconBg={ORANGE}
        iconColor={INK}
        title="Give to Destiny"
        body="Opens our giving page in your browser. Thank you for your generosity."
        onPress={() => {
          haptic.selection();
          void Linking.openURL(url);
        }}
      />
    </View>
  );
}
