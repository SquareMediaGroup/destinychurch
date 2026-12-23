// My serving: this week's card, every rota date for the next six months, and
// the dates I'm away. Tap Sundays to mark them, or add a holiday (away.tsx).
// Dates away are saved in ChurchSuite, where rota leaders plan.

import { useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import type { D1Away } from "@destiny/shared";
import { ChurchPage, ClashNote, DateTile, Heading, IconRow, Pill, RowCard } from "@/components/ChurchParts";
import { Icon } from "@/components/Icon";
import { ServingCard, londonToday } from "@/components/Serving";
import { Card, ErrorState, SkeletonRows } from "@/components/ui";
import { api } from "@/lib/api";
import { clashWarning, clashes, isAway, stretch, sundaysAfter } from "@/lib/away";
import { clock12, dayName } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { useMyServing, useServing } from "@/lib/queries";
import { errorMessage } from "@/state/session";
import { ORANGE_LIGHT, useTheme } from "@/theme/tokens";

const MONTH = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" }).slice(0, 3);
const FIRST = 8;
const ALL = 26;

export default function MyServing() {
  const t = useTheme();
  const serving = useServing();
  const mine = useMyServing();
  const slots = (serving.data?.upcoming ?? []).slice(0, 2);
  const counts = new Map((serving.data?.teams ?? []).flatMap((x) => x.checklists.map((c) => [c.slug, c.taskCount] as const)));
  const plans = serving.data?.plans ?? [];
  const carded = new Set(slots.map((s) => s.serviceDate));
  const dates = mine.data?.dates;
  const later = dates?.filter((d) => !carded.has(d.date)) ?? [];

  return (
    <ChurchPage title="My serving" refresh={() => Promise.all([serving.refetch(), mine.refetch()])}>
      {slots.map((s) => (
        <ServingCard key={`${s.checklistSlug}:${s.serviceDate}`} slot={s} taskCount={counts.get(s.checklistSlug) ?? 0} planId={plans.find((p) => p.date === s.serviceDate)?.id ?? null} />
      ))}

      {!mine.data ? (
        mine.error ? <ErrorState message={errorMessage(mine.error)} onRetry={() => void mine.refetch()} /> : <SkeletonRows count={4} avatar={52} />
      ) : (
        <>
          <View style={{ gap: 10 }}>
            <Heading title="Coming up" />
            {later.length ? (
              <RowCard inset={80}>
                {later.map((d) => (
                  <View key={`${d.startsAt}:${d.team}:${d.role ?? ""}`} accessible style={{ flexDirection: "row", alignItems: "center", gap: 14, padding: 12 }}>
                    <DateTile iso={d.startsAt} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={{ fontSize: 17, fontWeight: "600", color: t.text }}>{d.role ?? d.team}</Text>
                      <Text style={{ fontSize: 14, color: t.muted }}>{[dayName(d.date).split(" ")[0], clock12(d.startsAt)].join(", ") + (d.role ? ` · ${d.team}` : "")}</Text>
                      {mine.data.away && isAway(mine.data.away, d.date) ? <Text style={{ fontSize: 13, fontWeight: "600", color: t.tint }}>You&apos;ve said you&apos;re away. Tell your team leader</Text> : null}
                    </View>
                  </View>
                ))}
              </RowCard>
            ) : (
              <Card style={{ padding: 16 }}>
                <Text style={{ fontSize: 15, lineHeight: 21, color: t.muted }}>
                  {dates === null ? "We can't reach the rota right now. Pull down to try again." : slots.length ? "Nothing else on the rota for you yet." : "You're not on the rota at the moment."}
                </Text>
              </Card>
            )}
          </View>
          <AwaySection away={mine.data.away} canSave={mine.data.canSaveAway} dates={dates ?? []} refetch={() => mine.refetch()} />
        </>
      )}

      <RowCard>
        <IconRow icon="checkCircle" title="Team checklists" onPress={() => router.push("/checklists")} />
      </RowCard>
    </ChurchPage>
  );
}

function AwaySection({ away, canSave, dates, refetch }: { away: D1Away[] | null; canSave: boolean; dates: Parameters<typeof clashes>[0]; refetch: () => Promise<unknown> }) {
  const t = useTheme();
  const [picked, setPicked] = useState<string[]>([]);
  const [showAll, setShowAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const known = away ?? [];
  const sundays = sundaysAfter(londonToday(), showAll ? ALL : FIRST);
  const warning = clashWarning(dates.filter((d) => picked.includes(d.date)));

  const save = async () => {
    setBusy(true);
    const left = [...picked].sort();
    try {
      // One at a time, taking each off as it's saved: if one fails, only the rest stay picked.
      while (left.length) {
        await api.addAway({ from: left[0], to: left[0] });
        left.shift();
      }
      haptic.success();
    } catch (err) {
      Alert.alert("Couldn't save your dates", errorMessage(err));
    } finally {
      setPicked(left);
      await refetch();
      setBusy(false);
    }
  };

  const remove = (a: D1Away) =>
    Alert.alert("Not away after all?", `This removes ${stretch(a)} from your dates away.`, [
      { text: "Keep it", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: () => void api.removeAway(a.id).then(refetch, (err: unknown) => Alert.alert("Couldn't remove it", errorMessage(err))) },
    ]);

  return (
    <View style={{ gap: 10 }}>
      <Heading title="I'm away" />
      {known.length ? (
        <RowCard inset={16}>
          {known.map((a) => (
            <View key={a.id} style={{ minHeight: 56, flexDirection: "row", alignItems: "center", paddingLeft: 16 }}>
              <View accessible style={{ flex: 1, gap: 1, paddingVertical: 10 }}>
                <Text style={{ fontSize: 17, color: t.text }}>{stretch(a)}</Text>
                {a.note ? <Text style={{ fontSize: 13, color: t.muted }}>{a.note}</Text> : null}
              </View>
              {canSave ? (
                <Pressable onPress={() => remove(a)} accessibilityRole="button" accessibilityLabel={`Remove ${stretch(a)}`} style={{ width: 52, minHeight: 52, alignItems: "center", justifyContent: "center" }}>
                  <Icon name="close" size={18} color={t.muted} />
                </Pressable>
              ) : null}
            </View>
          ))}
        </RowCard>
      ) : null}
      {canSave ? (
        <Card style={{ padding: 16, gap: 14 }}>
          <Text style={{ fontSize: 15, lineHeight: 21, color: t.muted }}>Pick the Sundays you can&apos;t make. Your team leader sees them when they plan the rota.</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {sundays.map((date) => {
              const saved = isAway(known, date);
              const on = saved || picked.includes(date);
              const rota = dates.some((d) => d.date === date);
              return (
                <Pressable
                  key={date}
                  disabled={saved || busy}
                  onPress={() => {
                    haptic.selection();
                    setPicked((p) => (p.includes(date) ? p.filter((x) => x !== date) : [...p, date]));
                  }}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on, disabled: saved }}
                  accessibilityLabel={`${dayName(date)}${rota ? ", you're on the rota" : ""}${saved ? ", away, saved" : ""}`}
                  style={{ width: "22.5%", flexGrow: 1, minHeight: 68, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: on ? t.avatar : t.fill, opacity: saved ? 0.65 : 1 }}
                >
                  <Text allowFontScaling={false} style={{ fontSize: 12, fontWeight: "600", color: on ? ORANGE_LIGHT : t.tint }}>{MONTH(date)}</Text>
                  <Text allowFontScaling={false} style={{ fontSize: 20, fontWeight: "700", color: on ? "#FFFFFF" : t.text }}>{Number(date.slice(8))}</Text>
                  {rota ? <Text allowFontScaling={false} style={{ fontSize: 11, fontWeight: "600", color: on ? ORANGE_LIGHT : t.tint }}>On rota</Text> : null}
                </Pressable>
              );
            })}
          </View>
          {warning ? <ClashNote text={warning} /> : null}
          {picked.length ? <Pill tone="orange" label={picked.length === 1 ? "Save 1 date away" : `Save ${picked.length} dates away`} busy={busy} onPress={() => void save()} /> : null}
          <View style={{ flexDirection: "row", gap: 10 }}>
            {showAll ? null : <Pill label="Later dates" onPress={() => setShowAll(true)} style={{ flex: 1 }} />}
            <Pill label="Add a holiday" onPress={() => router.push("/away")} style={{ flex: 1 }} />
          </View>
        </Card>
      ) : (
        <Card style={{ padding: 16 }}>
          <Text style={{ fontSize: 15, lineHeight: 21, color: t.muted }}>You can&apos;t save dates away from the app at the moment. Please tell your team leader when you can&apos;t make it.</Text>
        </Card>
      )}
    </View>
  );
}
