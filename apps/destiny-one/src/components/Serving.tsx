// Serving-team checklists on the Church tab (design B, "Today's shift", picked
// by Kai 2026-12-17).
//
//   - On the ChurchSuite rota this week: a card per slot ("You're serving
//     today: Sound"), with progress from the phone and who's serving alongside,
//     plus "Open a different checklist".
//   - Not on the rota, or ChurchSuite can't be read (Kai: "If churchsuite is
//     down allow them to use A1"): the plain team list. Tap a team, then a role.
//
// Ticks live on the phone (state/checklistProgress.ts) until the checklist is sent.

import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import Svg, { Circle } from "react-native-svg";
import type { D1ServingSlot, D1ServingTeam } from "@destiny/shared";
import { Icon } from "@/components/Icon";
import { PressableScale } from "@/components/Motion";
import { Card } from "@/components/ui";
import { haptic } from "@/lib/haptics";
import { useChecklistProgress } from "@/state/checklistProgress";
import { INK, ORANGE, ORANGE_LIGHT, useTheme } from "@/theme/tokens";

const LONDON_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" });

/** Today in Europe/London, YYYY-MM-DD: the day a checklist is for when it isn't opened from the rota. */
export function londonToday(): string {
  return LONDON_DAY.format(new Date());
}

/** "today", "tomorrow" or "Sunday", for YYYY-MM-DD. */
export function servingDay(date: string): string {
  const today = londonToday();
  if (date === today) return "today";
  const tomorrow = LONDON_DAY.format(new Date(Date.now() + 86_400_000));
  if (date === tomorrow) return "tomorrow";
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" });
}

const startTime = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));

export function openChecklist(slug: string, date: string) {
  haptic.selection();
  router.push({ pathname: "/checklist/[slug]", params: { slug, date } });
}

function withLine(slot: D1ServingSlot): string | null {
  if (!slot.with.length) return null;
  const names = slot.with.slice(0, 4).map((w) => (w.role ? `${w.firstName} (${w.role})` : w.firstName));
  const more = slot.with.length - names.length;
  const joined = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0];
  return `With ${joined}${more > 0 ? ` and ${more} more` : ""}`;
}

function Ring({ done, total, track, label }: { done: number; total: number; track: string; label: string }) {
  const size = 64;
  const stroke = 7;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const part = total ? Math.min(done / total, 1) : 0;
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={size} height={size} style={{ position: "absolute", transform: [{ rotate: "-90deg" }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
        {part > 0 ? <Circle cx={size / 2} cy={size / 2} r={r} stroke={ORANGE} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={`${c * part} ${c}`} /> : null}
      </Svg>
      <Text style={{ fontSize: 14, fontWeight: "700", color: label, fontVariant: ["tabular-nums"] }}>
        {done}/{total}
      </Text>
    </View>
  );
}

/** The dark "You're serving today" card. */
export function ServingCard({ slot, taskCount }: { slot: D1ServingSlot; taskCount: number }) {
  const t = useTheme();
  const progress = useChecklistProgress(slot.checklistSlug, slot.serviceDate);
  const done = progress.done.length;
  const when = servingDay(slot.serviceDate);
  const people = withLine(slot);
  const fg = t.onBtn;
  const soft = "rgba(255,255,255,0.74)";
  return (
    <View style={[{ backgroundColor: t.btn, borderRadius: 26, padding: 20, gap: 14 }, t.shadow]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
        <Ring done={done} total={taskCount} track="rgba(255,255,255,0.16)" label={fg} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text maxFontSizeMultiplier={1.3} style={{ fontSize: 13, fontWeight: "700", letterSpacing: 0.6, color: ORANGE_LIGHT }}>
            {`YOU'RE SERVING ${when.toUpperCase()}`}
          </Text>
          <Text maxFontSizeMultiplier={1.4} style={{ fontSize: 24, fontWeight: "800", color: fg }}>
            {slot.checklistName}
          </Text>
          <Text style={{ fontSize: 14, color: soft }}>{`${slot.teamName}, from ${startTime(slot.startsAt)}`}</Text>
        </View>
      </View>
      {people ? <Text style={{ fontSize: 14, lineHeight: 20, color: soft }}>{people}</Text> : null}
      <PressableScale
        onPress={() => openChecklist(slot.checklistSlug, slot.serviceDate)}
        accessibilityRole="button"
        accessibilityLabel={`${done ? "Carry on with" : "Start"} the ${slot.checklistName} checklist. ${done} of ${taskCount} done.`}
        scaleTo={0.98}
      >
        <View style={{ minHeight: 50, borderRadius: 25, backgroundColor: ORANGE, alignItems: "center", justifyContent: "center", paddingHorizontal: 16 }}>
          <Text maxFontSizeMultiplier={1.3} style={{ fontSize: 17, fontWeight: "700", color: INK }}>
            {done ? "Carry on" : "Start checklist"}
          </Text>
        </View>
      </PressableScale>
    </View>
  );
}

/** Teams that open to show their checklists (design A1): for anyone not on the rota, or when ChurchSuite is down. */
export function TeamList({ teams, date, startOpen }: { teams: D1ServingTeam[]; date: string; startOpen?: string | null }) {
  const t = useTheme();
  const [open, setOpen] = useState<string | null>(startOpen ?? null);
  return (
    <Card shadow>
      {teams.map((team, i) => {
        const isOpen = open === team.slug;
        return (
          <View key={team.slug}>
            {i > 0 ? <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: t.sep, marginLeft: 16 }} /> : null}
            <Pressable
              onPress={() => {
                haptic.selection();
                setOpen(isOpen ? null : team.slug);
              }}
              accessibilityRole="button"
              accessibilityState={{ expanded: isOpen }}
              accessibilityLabel={`${team.name}, ${team.checklists.length} checklists`}
              style={({ pressed }) => ({ minHeight: 60, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: pressed ? t.fill : "transparent" })}
            >
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 17, fontWeight: "600", color: t.text }}>{team.name}</Text>
                <Text style={{ fontSize: 13, color: t.muted }}>{team.checklists.length === 1 ? "1 checklist" : `${team.checklists.length} checklists`}</Text>
              </View>
              <Icon name={isOpen ? "chevronDown" : "chevronRight"} size={14} color={t.subtle} strokeWidth={2.4} />
            </Pressable>
            {isOpen ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, paddingHorizontal: 16, paddingBottom: 16 }}>
                {team.checklists.map((c) => (
                  <Pressable
                    key={c.slug}
                    onPress={() => openChecklist(c.slug, date)}
                    accessibilityRole="button"
                    accessibilityLabel={`${c.name} checklist, ${c.taskCount} tasks`}
                    style={({ pressed }) => ({ minHeight: 44, paddingHorizontal: 16, borderRadius: 22, justifyContent: "center", backgroundColor: pressed ? t.fill2 : t.fill })}
                  >
                    <Text style={{ fontSize: 15, fontWeight: "500", color: t.text }}>{c.name}</Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
          </View>
        );
      })}
    </Card>
  );
}
