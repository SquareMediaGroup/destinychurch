// Going / Maybe on a church event. Tap an answer to give it, tap it again to
// take it back ("not going" is no answer). Shows the counts underneath:
// everyone sees how many, only leaders see who (the event page).

import { useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import type { D1EventSummary, D1RsvpStatus } from "@destiny/shared";
import { Icon } from "@/components/Icon";
import { haptic } from "@/lib/haptics";
import { answerEvent } from "@/lib/queries";
import { errorMessage } from "@/state/session";
import { ORANGE, useTheme } from "@/theme/tokens";

/** "12 going · 3 maybe", or null when nobody has answered. */
export function rsvpSummary(event: D1EventSummary): string | null {
  const r = event.rsvp;
  if (!r || (!r.going && !r.maybe)) return null;
  return [r.going ? `${r.going} going` : null, r.maybe ? `${r.maybe} maybe` : null].filter(Boolean).join(" · ");
}

export function RsvpButtons({ event }: { event: D1EventSummary }) {
  const t = useTheme();
  const [busy, setBusy] = useState(false);
  const mine = event.rsvp?.mine ?? null;

  async function choose(status: D1RsvpStatus) {
    if (busy) return;
    const next = mine === status ? null : status;
    haptic.selection();
    setBusy(true);
    try {
      await answerEvent(event, next);
      if (next === "going") haptic.success();
    } catch (err) {
      Alert.alert("Couldn't save your answer", errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const button = (status: D1RsvpStatus, label: string) => {
    const on = mine === status;
    return (
      <Pressable
        onPress={() => void choose(status)}
        accessibilityRole="button"
        accessibilityState={{ selected: on, busy }}
        accessibilityLabel={on ? `${label}, selected. Tap to take back your answer` : label}
        style={({ pressed }) => ({
          flex: 1,
          minHeight: 48,
          borderRadius: 24,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 6,
          paddingHorizontal: 12,
          backgroundColor: on ? ORANGE : t.fill,
          opacity: pressed ? 0.8 : 1,
        })}
      >
        {on ? <Icon name="check" size={16} color={t.onAccent} strokeWidth={2.6} /> : null}
        <Text maxFontSizeMultiplier={1.4} style={{ fontSize: 16, fontWeight: "600", color: on ? t.onAccent : t.text }}>{label}</Text>
      </Pressable>
    );
  };

  const summary = rsvpSummary(event);
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", gap: 10 }}>
        {button("going", "Going")}
        {button("maybe", "Maybe")}
      </View>
      <Text style={{ fontSize: 14, color: t.muted, textAlign: "center" }}>
        {summary ?? "Be the first to say you're going."}
      </Text>
    </View>
  );
}

/** The small label on an event row once you've answered. */
export function RsvpTag({ status }: { status: D1RsvpStatus }) {
  const t = useTheme();
  const going = status === "going";
  return (
    <View style={{ alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, backgroundColor: going ? ORANGE : t.fill }}>
      {going ? <Icon name="check" size={11} color={t.onAccent} strokeWidth={2.8} /> : null}
      <Text maxFontSizeMultiplier={1.3} style={{ fontSize: 12, fontWeight: "600", color: going ? t.onAccent : t.muted }}>{going ? "Going" : "Maybe"}</Text>
    </View>
  );
}
