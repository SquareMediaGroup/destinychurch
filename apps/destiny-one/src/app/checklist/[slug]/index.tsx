// A serving-team checklist, one part at a time (design B2): Before / During /
// After the service (or the checklist's own parts), big tap rows, and a button
// on to the next part, then Finish and send. Ticks are saved on the phone as
// they're made (state/checklistProgress.ts), so leaving and coming back keeps them.
//
// Params: slug, date (YYYY-MM-DD, the service day; today if missing).

import { useMemo } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { HeaderButtons } from "@/components/HeaderButtons";
import { HEADER_LIFT } from "@/components/ScreenInsets";
import { Icon } from "@/components/Icon";
import { Segmented } from "@/components/Segmented";
import { londonToday, servingDay } from "@/components/Serving";
import { ErrorState, PrimaryButton, SkeletonRows } from "@/components/ui";
import { haptic } from "@/lib/haptics";
import { useChecklist } from "@/lib/queries";
import { checklistProgress, useChecklistProgress } from "@/state/checklistProgress";
import { errorMessage } from "@/state/session";
import { ORANGE, useTheme } from "@/theme/tokens";

/** "Before the service" → "Before", for the switcher; the full name heads the list. */
const shortName = (name: string) => name.replace(/\s+the service$/i, "").replace(/^Sunday\s+/i, "");

export default function ChecklistScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ slug: string; date?: string }>();
  const slug = params.slug ?? "";
  const date = params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date) ? params.date : londonToday();
  const { data, error, refetch } = useChecklist(slug, date);
  const progress = useChecklistProgress(slug, date);
  const done = useMemo(() => new Set(progress.done), [progress.done]);

  const phases = data?.phases ?? [];
  const phase = Math.min(progress.phase, Math.max(phases.length - 1, 0));
  const current = phases[phase];
  const total = phases.reduce((n, p) => n + p.items.length, 0);
  const ticked = phases.reduce((n, p) => n + p.items.filter((i) => done.has(i)).length, 0);
  const last = phase >= phases.length - 1;

  function toggle(item: string) {
    haptic.selection();
    checklistProgress.update(slug, date, (p) => ({ done: p.done.includes(item) ? p.done.filter((d) => d !== item) : [...p.done, item] }));
  }

  return (
    <View style={{ flex: 1, backgroundColor: t.grouped }}>
      <View style={{ paddingTop: insets.top + 6 - HEADER_LIFT, paddingHorizontal: 16, gap: 10, paddingBottom: 10 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <View style={{ width: 44, height: 44 }} />
          {data ? (
            <Text style={{ fontSize: 15, color: t.muted, fontVariant: ["tabular-nums"] }} accessibilityLiveRegion="polite">{`${ticked} of ${total} done`}</Text>
          ) : null}
        </View>
        <View style={{ paddingHorizontal: 4 }}>
          {data ? <Text style={{ fontSize: 13, fontWeight: "700", letterSpacing: 0.6, color: t.tint }}>{data.teamName.toUpperCase()}</Text> : null}
          <Text accessibilityRole="header" maxFontSizeMultiplier={1.3} style={{ fontSize: 30, fontWeight: "800", color: t.text }}>
            {data?.name ?? " "}
          </Text>
          <Text style={{ fontSize: 15, color: t.muted }}>{date === londonToday() ? "Today" : servingDay(date).replace(/^./, (c) => c.toUpperCase())}</Text>
        </View>
        {phases.length > 1 ? (
          <Segmented
            options={phases.map((p) => shortName(p.name))}
            index={phase}
            onChange={(i) => checklistProgress.update(slug, date, { phase: i })}
            accessibilityLabel="Part of the checklist"
            height={36}
          />
        ) : null}
      </View>

      {error && !data ? (
        <View style={{ padding: 16 }}>
          <ErrorState message={errorMessage(error)} onRetry={() => void refetch()} />
        </View>
      ) : !data ? (
        <View style={{ padding: 16 }}>
          <SkeletonRows count={6} avatar={30} />
        </View>
      ) : (
        <ScrollView key={phase} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 16, gap: 10 }}>
          {current ? (
            <Text style={{ paddingHorizontal: 4, fontSize: 13, fontWeight: "600", color: t.muted }}>
              {`${current.name.toUpperCase()}  ·  ${current.items.filter((i) => done.has(i)).length} OF ${current.items.length}`}
            </Text>
          ) : null}
          {current?.items.map((item) => {
            const on = done.has(item);
            return (
              <Pressable
                key={item}
                onPress={() => toggle(item)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                accessibilityLabel={item}
                style={({ pressed }) => ({
                  minHeight: 62,
                  borderRadius: 16,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 14,
                  paddingHorizontal: 16,
                  paddingVertical: 12,
                  backgroundColor: on ? t.accentSoft : t.card,
                  opacity: pressed ? 0.85 : 1,
                })}
              >
                <View
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 9,
                    borderWidth: on ? 0 : 2,
                    borderColor: t.fill2,
                    backgroundColor: on ? ORANGE : "transparent",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  {on ? <Icon name="check" size={18} color={t.onAccent} strokeWidth={3} /> : null}
                </View>
                <Text style={{ flex: 1, fontSize: 17, lineHeight: 22, color: on ? t.muted : t.text }}>{item}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      {data ? (
        <View style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: Math.max(insets.bottom, 16), borderTopWidth: 0.5, borderTopColor: t.sep, backgroundColor: t.grouped }}>
          {last ? (
            <PrimaryButton label="Finish and send" onPress={() => router.push({ pathname: "/checklist/[slug]/finish", params: { slug, date } })} />
          ) : (
            <PrimaryButton label={`Next: ${phases[phase + 1]?.name ?? ""}`} onPress={() => checklistProgress.update(slug, date, { phase: phase + 1 })} />
          )}
        </View>
      ) : null}
      <HeaderButtons />
    </View>
  );
}
