// A service's running order, from ChurchSuite Planning. For people on the rota
// that day (the server refuses anyone else). Opened from the Church tab.
//
// Each part shows its time, who's down for it, and the notes for each team,
// with my own team's picked out. Songs show their key, tempo and time signature.

import { RefreshControl, ScrollView, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { D1PlanItem } from "@destiny/shared";
import { Icon } from "@/components/Icon";
import { Card, EmptyState, ErrorState, FloatingBack, LargeTitle, Separator, SkeletonRows } from "@/components/ui";
import { useServicePlan } from "@/lib/queries";
import { usePullRefresh } from "@/lib/usePullRefresh";
import { errorMessage } from "@/state/session";
import { ORANGE, useTheme } from "@/theme/tokens";

const longDay = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

const songLine = (item: D1PlanItem) =>
  [item.song?.key ? `Key of ${item.song.key}` : null, item.song?.tempo ? `${item.song.tempo} bpm` : null, item.song?.meter].filter(Boolean).join(" · ");

export default function ServicePlanScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id: string }>();
  const { data, error, refetch } = useServicePlan(Number(params.id) || 0);
  const pull = usePullRefresh(refetch);
  return (
    <>
      <ScrollView
        style={{ flex: 1, backgroundColor: t.grouped }}
        contentContainerStyle={{ paddingTop: insets.top + 56, paddingHorizontal: 16, paddingBottom: insets.bottom + 40, gap: 14 }}
        refreshControl={<RefreshControl {...pull} tintColor={ORANGE} />}
      >
        <LargeTitle style={{ paddingHorizontal: 4 }}>Service plan</LargeTitle>
        {data ? (
          <>
            <Text style={{ paddingHorizontal: 4, fontSize: 15, lineHeight: 21, color: t.muted }}>{[data.name, longDay(data.date), data.time].filter(Boolean).join(" · ")}</Text>
            {data.items.length ? (
              <Card>
                {data.items.map((item, i) => (
                  <View key={item.id}>
                    {i > 0 ? <Separator /> : null}
                    <PlanItem item={item} />
                  </View>
                ))}
              </Card>
            ) : (
              <EmptyState title="Nothing on the plan yet" body="The running order will show here once it's been added in ChurchSuite." />
            )}
          </>
        ) : error ? (
          <ErrorState message={errorMessage(error)} onRetry={() => void refetch()} />
        ) : (
          <SkeletonRows count={7} avatar={0} />
        )}
      </ScrollView>
      <FloatingBack background={t.grouped} />
    </>
  );
}

function PlanItem({ item }: { item: D1PlanItem }) {
  const t = useTheme();
  const details = item.song ? songLine(item) : "";
  const notes = [...item.notes].sort((a, b) => Number(b.mine) - Number(a.mine));
  return (
    <View accessible style={{ flexDirection: "row", gap: 12, paddingHorizontal: 16, paddingVertical: 14 }}>
      <View style={{ minWidth: 48 }}>
        <Text maxFontSizeMultiplier={1.4} style={{ fontSize: 15, lineHeight: 22, fontWeight: "700", color: t.tint, fontVariant: ["tabular-nums"] }}>
          {item.time}
        </Text>
        {item.minutes ? <Text maxFontSizeMultiplier={1.4} style={{ fontSize: 13, color: t.muted }}>{`${item.minutes} min`}</Text> : null}
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Text style={{ flexShrink: 1, fontSize: 17, lineHeight: 22, fontWeight: "600", color: t.text }}>{item.name}</Text>
          {item.song ? <Icon name="music" size={16} color={t.subtle} /> : null}
        </View>
        {item.song?.artist ? <Text style={{ fontSize: 14, color: t.muted }}>{item.song.artist}</Text> : null}
        {details ? <Text style={{ fontSize: 14, fontWeight: "600", color: t.text }}>{details}</Text> : null}
        {item.people.length ? <Text style={{ fontSize: 14, color: t.muted }}>{item.people.join(", ")}</Text> : null}
        {item.comment ? <Text style={{ fontSize: 15, lineHeight: 21, color: t.text }}>{item.comment}</Text> : null}
        {notes.map((n, i) => (
          <View key={`${n.team}:${i}`} style={{ marginTop: 4, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9, gap: 2, backgroundColor: n.mine ? t.accentSoft : t.fill }}>
            {n.team ? <Text style={{ fontSize: 13, fontWeight: "700", color: n.mine ? t.text : t.muted }}>{n.mine ? `${n.team} (your team)` : n.team}</Text> : null}
            <Text style={{ fontSize: 15, lineHeight: 21, color: t.text }}>{n.note}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}
