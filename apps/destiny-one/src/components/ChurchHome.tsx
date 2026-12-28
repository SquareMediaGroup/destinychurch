// The sections of the Church tab (app/(tabs)/church/index.tsx), top to bottom.
// Each copes on its own: one source being down hides or explains its own part
// and leaves the rest of the tab working.

import { useState } from "react";
import { Image, Linking, Pressable, ScrollView, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import type { D1Church, D1ChurchInfo, D1ConnectGroup, D1Episode, D1EventSummary, D1RecentSongs, D1Sermon, D1Serving, D1ServingDate } from "@destiny/shared";
import { DateTile, Heading, IconRow, NIGHT, ON_PHOTO_SOFT, Pill, ProgressBar, RowCard, Tag, Thumb, openIcs, openMaps } from "@/components/ChurchParts";
import { Icon, type IconName } from "@/components/Icon";
import { PressableScale } from "@/components/Motion";
import { RsvpTag, rsvpSummary } from "@/components/Rsvp";
import { ServingCard, londonToday, servingDay } from "@/components/Serving";
import { SermonPlayer } from "@/components/SermonPlayer";
import { Bone, Card, ErrorState } from "@/components/ui";
import { ZoomFrom, ZoomLink } from "@/components/Zoom";
import { useChurchForm } from "@/lib/churchForms";
import { clock12, eventDay, longLength, price, shortDay } from "@/lib/format";
import { useEventTickets } from "@/lib/queries";
import { useOpenNote } from "@/lib/useNoteFor";
import { errorMessage } from "@/state/session";
import { player, unfinished, useListening, usePlayer } from "@/state/player";
import { ORANGE, ORANGE_LIGHT, useTheme } from "@/theme/tokens";

const VENUE = { name: "Destiny Centre", place: "Destiny Centre, 395 Norton Road" };
const londonDay = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(new Date(iso));
export const sermonLine = (s: Pick<D1Sermon, "speaker" | "publishedAt" | "durationSeconds">) =>
  [s.speaker, shortDay(s.publishedAt), s.durationSeconds ? longLength(s.durationSeconds) : null].filter(Boolean).join(" · ");
const openPlan = (id: number) => router.push({ pathname: "/service-plan/[id]", params: { id: String(id) } });

// ── This Sunday, or the service happening now ───────────────────────────────

/** The next service: the times that matter, directions, and add to calendar. */
export function NextService({ church, info }: { church: D1Church; info: D1ChurchInfo | undefined }) {
  const starts = church.nextService.startsAt;
  const today = londonDay(starts) === londonToday();
  const times = info?.sunday.slice(1) ?? [];
  const date = new Date(starts).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "Europe/London" });
  return (
    <View style={{ borderRadius: 26, overflow: "hidden", backgroundColor: NIGHT }}>
      {info ? (
        <>
          {/* Only colour and light: the times sit on top of it, so nothing in it should be sharp. Scaled up to hide the blur's soft edges. */}
          <Image source={{ uri: info.photos.sunday }} accessibilityIgnoresInvertColors resizeMode="cover" blurRadius={24} style={{ position: "absolute", width: "100%", height: "100%", transform: [{ scale: 1.15 }] }} />
          <LinearGradient pointerEvents="none" colors={["rgba(21,25,29,0.74)", "rgba(21,25,29,0.6)"]} style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0 }} />
        </>
      ) : null}
      <View style={{ padding: 20, gap: 18 }}>
        <View style={{ gap: 2 }}>
          <Text style={{ fontSize: 15, fontWeight: "600", color: ORANGE_LIGHT }}>{today ? "Today" : "This Sunday"}</Text>
          <Text accessibilityRole="header" maxFontSizeMultiplier={1.4} style={{ fontSize: 30, fontWeight: "700", color: "#FFFFFF" }}>{date}</Text>
          <Text style={{ fontSize: 15, color: ON_PHOTO_SOFT }}>{VENUE.place}</Text>
        </View>
        {times.length ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 14 }}>
            {times.map((x) => {
              const label = x.label.split(",")[0];
              return (
                <View key={x.label} accessible accessibilityLabel={`${label}, ${x.time}`} style={{ flexGrow: 1, gap: 1 }}>
                  <Text maxFontSizeMultiplier={1.4} style={{ fontSize: 13, color: ON_PHOTO_SOFT }}>{label.replace(/ service$/, "").replace(/^Main$/, "Service")}</Text>
                  <Text maxFontSizeMultiplier={1.4} style={{ fontSize: 17, fontWeight: "700", color: "#FFFFFF" }}>{x.time}</Text>
                </View>
              );
            })}
          </View>
        ) : (
          <Text style={{ fontSize: 17, fontWeight: "700", color: "#FFFFFF" }}>{`Main service, ${clock12(starts)}`}</Text>
        )}
        <View style={{ flexDirection: "row", gap: 10 }}>
          <Pill snug tone="white" icon="location" label="Directions" onPress={() => openMaps(info?.address ?? VENUE.place)} />
          <Pill snug tone="clear" icon="calendar" label="Add to calendar" onPress={() => openIcs("/api/app/v1/sunday/ics")} />
        </View>
      </View>
    </View>
  );
}

/**
 * The service while it's on. Most people opening this are in the room, so notes
 * come first; the video is there for anyone at home, and only loads when asked for.
 */
export function LiveNow({ church, plan, width }: { church: D1Church; plan: { id: number } | null; width: number }) {
  const openForm = useChurchForm();
  const [watching, setWatching] = useState(false);
  const live = church.live;
  const videoId = live?.videoId ?? null;
  const openNote = useOpenNote(videoId, live?.title ?? "Sunday service");
  if (!videoId) return null;
  const poster = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
  return (
    <View style={{ borderRadius: 26, overflow: "hidden", backgroundColor: NIGHT }}>
      <View style={{ padding: 20, gap: 16 }}>
        <View style={{ gap: 4 }}>
          <View style={{ alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: "#C22F21" }}>
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: "#FFFFFF" }} />
            <Text maxFontSizeMultiplier={1.4} style={{ fontSize: 13, fontWeight: "700", color: "#FFFFFF" }}>Live</Text>
          </View>
          <Text accessibilityRole="header" maxFontSizeMultiplier={1.4} style={{ marginTop: 4, fontSize: 28, fontWeight: "700", color: "#FFFFFF" }}>{live?.title ?? "Sunday service"}</Text>
          <Text style={{ fontSize: 15, color: ON_PHOTO_SOFT }}>{live?.scheduledFor ? `Started at ${clock12(live.scheduledFor)} from ${VENUE.name}` : `Happening now at ${VENUE.name}`}</Text>
        </View>
        <Pill tone="orange" icon="pencil" label="Take notes" onPress={openNote} />
        <View style={{ flexDirection: "row", gap: 10 }}>
          {plan ? <Pill tone="clear" icon="docLines" label="Service plan" onPress={() => openPlan(plan.id)} style={{ flex: 1 }} /> : null}
          <Pill tone="clear" icon="heart" label="Prayer" onPress={() => openForm("prayer")} style={{ flex: 1 }} />
        </View>
      </View>
      {watching ? (
        <SermonPlayer videoId={videoId} title={live?.title ?? "Sunday service"} thumbnailUrl={poster} width={width} />
      ) : (
        <Pressable onPress={() => setWatching(true)} accessibilityRole="button" accessibilityLabel="Not in the room? Watch the service live" style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 14, padding: 14, backgroundColor: pressed ? "rgba(255,255,255,0.18)" : "rgba(255,255,255,0.1)" })}>
          <View style={{ width: 88, height: 50, borderRadius: 10, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: "#000000" }}>
            <Image source={{ uri: poster }} accessibilityIgnoresInvertColors resizeMode="cover" style={{ position: "absolute", width: "100%", height: "100%", opacity: 0.7 }} />
            <Icon name="play" size={20} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 16, fontWeight: "600", color: "#FFFFFF" }}>Watch live</Text>
            <Text style={{ fontSize: 13, color: ON_PHOTO_SOFT }}>If you&apos;re not in the room</Text>
          </View>
        </Pressable>
      )}
    </View>
  );
}

// ── For you ─────────────────────────────────────────────────────────────────

/** Serving, my events and my Connect Group. Someone with none of those still gets the team checklists. */
export function ForYou({ serving, dates, events, group, live }: { serving: D1Serving | undefined; dates: D1ServingDate[] | null | undefined; events: D1EventSummary[] | undefined; group: D1ConnectGroup | null; live: boolean }) {
  const t = useTheme();
  const counts = new Map((serving?.teams ?? []).flatMap((x) => x.checklists.map((c) => [c.slug, c.taskCount] as const)));
  const slots = (serving?.upcoming ?? []).slice(0, 2);
  const plans = serving?.plans ?? [];
  const mine = [...(events ?? [])].filter((e) => e.rsvp?.mine === "going").sort((a, b) => a.startsAt.localeCompare(b.startsAt)).slice(0, 2);
  // On the rota with no checklist for it: no card, so say so in a row.
  const next = slots.length ? undefined : dates?.[0];
  const known = !!serving && (serving.teams.length > 0 || slots.length > 0);
  return (
    <View style={{ gap: 10 }}>
      <Heading title="For you" />
      {slots.map((s) => (
        <ServingCard key={`${s.checklistSlug}:${s.serviceDate}`} slot={s} taskCount={counts.get(s.checklistSlug) ?? 0} planId={live ? null : (plans.find((p) => p.date === s.serviceDate)?.id ?? null)} onMyServing={() => router.push("/my-serving")} />
      ))}
      <RowCard>
        {next ? (
          <IconRow key="next" icon="calendar" title={`You're serving ${/^(today|tomorrow)$/.test(servingDay(next.date)) ? servingDay(next.date) : `on ${shortDay(next.startsAt)}`}`} body={[next.team, next.role].filter(Boolean).join(": ")} onPress={() => router.push("/my-serving")} />
        ) : null}
        {plans
          .filter((p) => !slots.some((s) => s.serviceDate === p.date))
          .map((p) => {
            const day = servingDay(p.date).replace(/^./, (c) => c.toUpperCase());
            return <IconRow key={p.id} icon="docLines" title="Service plan" body={p.time ? `${day}, ${p.time}` : day} onPress={() => openPlan(p.id)} />;
          })}
        {mine.map((e) => (
          <ZoomLink key={e.seriesKey} href={eventPage(e)}>
            {(open) => (
              <ZoomFrom background={t.card}>
                <IconRow icon="calendar" title={e.name} body={`You're going. ${eventDay(e.startsAt, true)}`} onPress={open} />
              </ZoomFrom>
            )}
          </ZoomLink>
        ))}
        {group ? (
          <IconRow
            key="group"
            icon="people"
            title={group.mine === "pending" ? group.name : "Your Connect Group"}
            body={group.mine === "pending" ? "You've asked to join. Waiting for the leader" : [group.name, group.when].filter(Boolean).join(" · ")}
            onPress={() => router.push({ pathname: "/connect-groups/[id]", params: { id: String(group.id) } })}
          />
        ) : null}
        {slots.length ? null : <IconRow key="mine" icon="clock" title="My serving" body="Your rota, and dates you're away" onPress={() => router.push("/my-serving")} />}
        {known ? <IconRow key="lists" icon="checkCircle" title={slots.length ? "Open a different checklist" : "Team checklists"} onPress={() => router.push("/checklists")} /> : null}
      </RowCard>
    </View>
  );
}

// ── Coming up ───────────────────────────────────────────────────────────────

const eventPage = (e: D1EventSummary) => ({ pathname: "/event/[slug]" as const, params: { slug: e.slug } });

/** "£5", "From £3", "Free", "Free to £5" or "Sold out", once the tickets are known. */
export function ticketLabel(tickets: { price: number; remaining: number | null }[] | undefined): string | null {
  if (!tickets?.length) return null;
  const left = tickets.filter((x) => x.remaining !== 0);
  if (!left.length) return "Sold out";
  const prices = left.map((x) => x.price);
  const low = Math.min(...prices);
  const high = Math.max(...prices);
  return low === high ? price(low) : low ? `From ${price(low)}` : `Free to ${price(high)}`;
}

function Featured({ event }: { event: D1EventSummary }) {
  const t = useTheme();
  const tickets = useEventTickets(event.slug, !!event.signupUrl);
  const label = ticketLabel(tickets.data?.tickets);
  const mine = event.rsvp?.mine ?? null;
  return (
    <ZoomLink href={eventPage(event)}>
      {(open) => (
        <ZoomFrom radius={22}>
          <PressableScale onPress={open} accessibilityRole="button" accessibilityLabel={[event.name, eventDay(event.startsAt), label].filter(Boolean).join(". ")} scaleTo={0.98}>
            <Card shadow>
              <Thumb uri={event.imageUrl ?? event.thumbnailUrl} width="100%" radius={0} icon="calendar" />
              <View style={{ padding: 16, gap: 8 }}>
                <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
                  <Text numberOfLines={2} style={{ flex: 1, fontSize: 19, fontWeight: "700", color: t.text }}>{event.name}</Text>
                  {label ? <Tag label={label} /> : null}
                </View>
                <Text style={{ fontSize: 15, color: t.muted }}>{[eventDay(event.startsAt), event.location].filter(Boolean).join(" · ")}</Text>
                {mine ? <RsvpTag status={mine} /> : null}
              </View>
            </Card>
          </PressableScale>
        </ZoomFrom>
      )}
    </ZoomLink>
  );
}

export function ComingUp({ events, error, onRetry }: { events: D1EventSummary[] | undefined; error: unknown; onRetry: () => void }) {
  const t = useTheme();
  const next = [...(events ?? [])].sort((a, b) => a.startsAt.localeCompare(b.startsAt)).slice(0, 7);
  // The first one with a picture leads; the rest follow in date order.
  const lead = next.slice(0, 4).find((e) => e.imageUrl ?? e.thumbnailUrl);
  const rest = next.filter((e) => e !== lead).slice(0, lead ? 3 : 4);
  return (
    <View style={{ gap: 10 }}>
      <Heading title="Coming up" action={events?.length ? { label: "See all", onPress: () => router.push("/events") } : undefined} />
      {error && !events ? (
        <ErrorState message={errorMessage(error)} onRetry={onRetry} />
      ) : !events ? (
        <Bone height={260} radius={22} />
      ) : !next.length ? (
        <Card style={{ padding: 16 }}>
          <Text style={{ fontSize: 15, textAlign: "center", color: t.muted }}>Nothing is on the calendar right now.</Text>
        </Card>
      ) : (
        <>
          {lead ? <Featured event={lead} /> : null}
          <RowCard inset={80}>
            {rest.map((e) => {
              const mine = e.rsvp?.mine ?? null;
              const answers = rsvpSummary(e);
              return (
                <ZoomLink key={e.seriesKey} href={eventPage(e)}>
                  {(open) => (
                    <ZoomFrom background={t.card}>
                      <Pressable onPress={open} accessibilityRole="button" accessibilityLabel={[e.name, eventDay(e.startsAt), mine ? `You said ${mine}` : answers].filter(Boolean).join(". ")} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 14, padding: 12, backgroundColor: pressed ? t.fill : "transparent" })}>
                        <DateTile iso={e.startsAt} />
                        <View style={{ flex: 1, gap: 2 }}>
                          <Text numberOfLines={2} style={{ fontSize: 17, fontWeight: "600", color: t.text }}>{e.name}</Text>
                          <Text numberOfLines={1} style={{ fontSize: 14, color: t.muted }}>{eventDay(e.startsAt, true)}</Text>
                          {mine ? <RsvpTag status={mine} /> : answers ? <Text style={{ fontSize: 13, color: t.subtle }}>{answers}</Text> : null}
                        </View>
                        <Icon name="chevronRight" size={14} color={t.subtle} strokeWidth={2.4} />
                      </Pressable>
                    </ZoomFrom>
                  )}
                </ZoomLink>
              );
            })}
          </RowCard>
        </>
      )}
    </View>
  );
}

// ── Watch and listen ────────────────────────────────────────────────────────

export const sermonPage = (id: string) => ({ pathname: "/sermon/[id]" as const, params: { id } });

/** The episode someone left part way through, most recent first. Not the one that's already open. */
export function useCarryOn(episodes: D1Episode[] | undefined): { episode: D1Episode; position: number; duration: number } | null {
  const heard = useListening();
  const open = usePlayer().episode?.id;
  const found = (episodes ?? [])
    .filter((e) => e.id !== open && unfinished(heard[e.id]))
    .sort((a, b) => heard[b.id].at - heard[a.id].at)[0];
  return found ? { episode: found, position: heard[found.id].position, duration: heard[found.id].duration } : null;
}

export function CarryOn({ episodes }: { episodes: D1Episode[] | undefined }) {
  const t = useTheme();
  const at = useCarryOn(episodes);
  if (!at) return null;
  const left = `${longLength(at.duration - at.position)} left`;
  return (
    <PressableScale onPress={() => void player.play(at.episode)} accessibilityRole="button" accessibilityLabel={`Carry on listening: ${at.episode.title}, ${left}`} scaleTo={0.98}>
      <Card style={{ flexDirection: "row", alignItems: "center", gap: 14, padding: 12 }}>
        <Thumb uri={at.episode.imageUrl} width={56} height={56} icon="headphones" />
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={{ fontSize: 13, fontWeight: "600", color: t.tint }}>Carry on listening</Text>
          <Text numberOfLines={1} style={{ fontSize: 16, fontWeight: "600", color: t.text }}>{at.episode.title}</Text>
          <ProgressBar part={at.position / at.duration} />
          <Text style={{ fontSize: 13, color: t.muted }}>{left}</Text>
        </View>
        <Icon name="play" size={24} color={t.text} />
      </Card>
    </PressableScale>
  );
}

export function WatchAndListen({ church, episodes }: { church: D1Church; episodes: D1Episode[] | undefined }) {
  const t = useTheme();
  const [latest, ...earlier] = church.sermons;
  return (
    <View style={{ gap: 10 }}>
      <Heading title="Watch and listen" action={{ label: "See all", onPress: () => router.push("/library") }} />
      {latest ? (
        <ZoomLink href={sermonPage(latest.id)}>
          {(open) => (
            <PressableScale onPress={open} accessibilityRole="button" accessibilityLabel={`Latest sermon: ${latest.title}. ${sermonLine(latest)}`} scaleTo={0.98}>
              <Card shadow>
                <ZoomFrom>
                  <View style={{ justifyContent: "center", alignItems: "center" }}>
                    <Thumb uri={latest.thumbnailUrl} width="100%" radius={0} />
                    <View style={{ position: "absolute", width: 60, height: 60, borderRadius: 30, paddingLeft: 3, backgroundColor: "rgba(21,25,29,0.72)", alignItems: "center", justifyContent: "center" }}>
                      <Icon name="play" size={28} color="#FFFFFF" />
                    </View>
                  </View>
                </ZoomFrom>
                <View style={{ padding: 16, gap: 3 }}>
                  <Text numberOfLines={2} style={{ fontSize: 19, fontWeight: "700", color: t.text }}>{latest.title}</Text>
                  <Text style={{ fontSize: 15, color: t.muted }}>{sermonLine(latest)}</Text>
                </View>
              </Card>
            </PressableScale>
          )}
        </ZoomLink>
      ) : (
        <Card style={{ padding: 16 }}>
          <Text style={{ fontSize: 15, lineHeight: 21, color: t.muted }}>Videos can&apos;t load right now. See all has the podcast, so you can still listen.</Text>
        </Card>
      )}
      <RowCard>
        <IconRow icon="pencil" title="Sermon notes" body="Everything you've written, in one place" onPress={() => router.push("/notes")} />
      </RowCard>
      <CarryOn episodes={episodes} />
      {earlier.length ? (
        <ScrollView horizontal scrollsToTop={false} showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 12, paddingHorizontal: 16 }}>
          {earlier.map((s) => (
            <ZoomLink key={s.id} href={sermonPage(s.id)}>
              {(open) => (
                <Pressable onPress={open} accessibilityRole="button" accessibilityLabel={`${s.title}. ${sermonLine(s)}`} style={({ pressed }) => ({ width: 200, gap: 6, opacity: pressed ? 0.8 : 1 })}>
                  <ZoomFrom radius={14}>
                    <Thumb uri={s.thumbnailUrl} width={200} height={112} radius={14} />
                  </ZoomFrom>
                  <Text numberOfLines={2} style={{ fontSize: 15, fontWeight: "600", color: t.text }}>{s.title}</Text>
                  <Text numberOfLines={1} style={{ fontSize: 13, color: t.muted }}>{[s.speaker, shortDay(s.publishedAt)].filter(Boolean).join(" · ")}</Text>
                </Pressable>
              )}
            </ZoomLink>
          ))}
        </ScrollView>
      ) : null}
    </View>
  );
}

/** The songs from the last service. Hidden when there are none, or ChurchSuite can't be read. */
export function Songs({ data }: { data: D1RecentSongs | undefined }) {
  if (!data?.date || !data.songs.length) return null;
  const day = new Date(`${data.date}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" });
  return <RowCard><IconRow icon="music" title={`Songs from ${day}`} body={data.songs.length === 1 ? "1 song" : `${data.songs.length} songs`} onPress={() => router.push("/songs")} /></RowCard>;
}

// ── Get involved, our church, give ──────────────────────────────────────────

/** Someone already in a group has theirs in For you, so here the big picture gives way to a row. */
export function GetInvolved({ info, inGroup }: { info: D1ChurchInfo | undefined; inGroup: boolean }) {
  const openForm = useChurchForm();
  const find = () => router.push("/connect-groups");
  return (
    <View style={{ gap: 10 }}>
      <Heading title="Get involved" />
      {inGroup ? null : (
        <PressableScale onPress={find} accessibilityRole="button" accessibilityLabel="Find a Connect Group. Small groups meeting through the week" scaleTo={0.98}>
          <View style={{ minHeight: 168, borderRadius: 22, overflow: "hidden", justifyContent: "flex-end", backgroundColor: NIGHT }}>
            {info ? <Image source={{ uri: info.photos.groups }} accessibilityIgnoresInvertColors resizeMode="cover" style={{ position: "absolute", width: "100%", height: "100%" }} /> : null}
            <LinearGradient colors={["rgba(21,25,29,0)", "rgba(21,25,29,0.88)"]} style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0 }} />
            <View style={{ padding: 16, paddingTop: 70, gap: 2 }}>
              <Text maxFontSizeMultiplier={1.4} style={{ fontSize: 22, fontWeight: "700", color: "#FFFFFF" }}>Find a Connect Group</Text>
              <Text style={{ fontSize: 15, color: ON_PHOTO_SOFT }}>Small groups meeting through the week</Text>
            </View>
          </View>
        </PressableScale>
      )}
      <RowCard>
        <IconRow icon="sparkle" title="Serve on a team" onPress={() => openForm("serve")} />
        <IconRow icon="drop" title="Get baptised" onPress={() => openForm("baptism")} />
        <IconRow icon="heart" title="Child dedication" onPress={() => openForm("dedication")} />
        <IconRow icon="docLines" title="Courses" body="Alpha, Bible Course, CAP Money, 12:2" onPress={() => router.push("/courses")} />
        <IconRow icon="chats" title="Ask for prayer" onPress={() => openForm("prayer")} />
        <IconRow icon="person" title="I'm new here" onPress={() => openForm("new")} />
        {inGroup ? <IconRow icon="people" title="Other Connect Groups" onPress={find} /> : null}
      </RowCard>
    </View>
  );
}

function Tile({ icon, title, body, onPress }: { icon: IconName; title: string; body: string; onPress: () => void }) {
  const t = useTheme();
  return (
    <PressableScale onPress={onPress} accessibilityRole="button" accessibilityLabel={`${title}. ${body}`} scaleTo={0.97} wrapStyle={{ width: "47%", flexGrow: 1 }} style={{ flexGrow: 1 }}>
      <Card style={{ flexGrow: 1, minHeight: 136, padding: 16, gap: 14 }}>
        <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: t.avatar, alignItems: "center", justifyContent: "center" }}>
          <Icon name={icon} size={19} color="#FFFFFF" />
        </View>
        <View style={{ gap: 1 }}>
          <Text style={{ fontSize: 17, fontWeight: "600", color: t.text }}>{title}</Text>
          <Text style={{ fontSize: 13, lineHeight: 18, color: t.muted }}>{body}</Text>
        </View>
      </Card>
    </PressableScale>
  );
}

export function OurChurch() {
  return (
    <View style={{ gap: 10 }}>
      <Heading title="Our church" />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        <Tile icon="people" title="Ministries" body="Kids, Youth, Young Adults" onPress={() => router.push("/ministries")} />
        <Tile icon="person" title="Meet the team" body="Pastors and leaders" onPress={() => router.push("/team")} />
        <Tile icon="location" title="Plan a visit" body="Parking, access, what to expect" onPress={() => router.push("/visit")} />
        <Tile icon="mail" title="Contact us" body="The church office" onPress={() => router.push({ pathname: "/church-form", params: { kind: "contact" } })} />
      </View>
    </View>
  );
}

/** Giving, outside the app: the phone's browser, not the in-app one (App Store Guideline 3.2.2). */
export function Give({ url }: { url: string }) {
  const t = useTheme();
  return (
    <PressableScale onPress={() => void Linking.openURL(url)} accessibilityRole="link" accessibilityLabel="Give to Destiny. Opens our giving page in your browser" scaleTo={0.98}>
      <Card shadow style={{ flexDirection: "row", alignItems: "center", gap: 14, padding: 16 }}>
        <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: ORANGE, alignItems: "center", justifyContent: "center" }}>
          <Icon name="heart" size={22} color={t.onAccent} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontSize: 18, fontWeight: "700", color: t.text }}>Give to Destiny</Text>
          <Text style={{ fontSize: 14, color: t.muted }}>Opens our giving page in your browser</Text>
        </View>
        <Icon name="external" size={18} color={t.subtle} />
      </Card>
    </PressableScale>
  );
}
