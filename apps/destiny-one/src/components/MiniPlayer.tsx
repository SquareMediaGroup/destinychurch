// The audio Bible's controls, wherever you are reading: chapter and verse, a
// bar you can tap or drag, 15 seconds either way, chapters either way, speed.

import { useState } from "react";
import { ActivityIndicator, Pressable, Text, View, type GestureResponderEvent } from "react-native";
import { router } from "expo-router";
import { passageLabel } from "@destiny/shared";
import { Icon, type IconName } from "@/components/Icon";
import { Card } from "@/components/ui";
import { bibleAudio, SKIP_SECONDS, useBibleAudio } from "@/state/bibleAudio";
import { useTheme } from "@/theme/tokens";

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** `opensChapter`: tapping the title goes to the chapter (not on the chapter itself). */
export function MiniPlayer({ opensChapter }: { opensChapter?: boolean }) {
  const t = useTheme();
  const now = useBibleAudio();
  const [width, setWidth] = useState(0);
  const [drag, setDrag] = useState<number | null>(null);
  if (!now) return null;

  const at = drag ?? (now.duration ? now.position / now.duration : 0);
  const spot = (e: GestureResponderEvent) => Math.max(0, Math.min(1, e.nativeEvent.locationX / (width || 1)));
  const verse = now.verse?.split(".")[2];

  return (
    <Card shadow style={{ padding: 12, gap: 6 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Pressable
          accessibilityRole={opensChapter ? "button" : undefined}
          accessibilityHint={opensChapter ? "Opens the chapter" : undefined}
          style={{ flex: 1 }}
          disabled={!opensChapter}
          onPress={() => router.push({ pathname: "/passage", params: { id: now.chapterId, bible: String(now.bibleId), whole: "1" } })}
        >
          <Text numberOfLines={1} style={{ fontSize: 16, fontWeight: "700", color: t.text }}>
            {passageLabel(now.chapterId)}
            {verse ? `:${verse}` : ""}
          </Text>
          <Text numberOfLines={1} style={{ fontSize: 12, color: t.muted }}>{now.audio ? `${now.audio.otherVersion ? "Read in the NIV · " : ""}${now.audio.title}` : "Loading"}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={`Speed ${now.rate} times`} onPress={bibleAudio.nextRate} hitSlop={8} style={{ minWidth: 40, alignItems: "center", paddingVertical: 4, paddingHorizontal: 8, borderRadius: 10, backgroundColor: t.fill }}>
          <Text style={{ fontSize: 13, fontWeight: "700", color: t.text }}>{`${now.rate}x`}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Stop listening" onPress={bibleAudio.stop} hitSlop={10} style={{ padding: 4 }}>
          <Icon name="close" size={13} color={t.muted} strokeWidth={2.6} />
        </Pressable>
      </View>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Position"
        accessibilityValue={{ text: `${clock(now.position)} of ${clock(now.duration)}` }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(e) => bibleAudio.seek(now.position + (e.nativeEvent.actionName === "increment" ? SKIP_SECONDS : -SKIP_SECONDS))}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={(e) => setDrag(spot(e))}
        onResponderMove={(e) => setDrag(spot(e))}
        onResponderRelease={(e) => {
          bibleAudio.seek(spot(e) * now.duration);
          setDrag(null);
        }}
        onResponderTerminate={() => setDrag(null)}
        style={{ paddingVertical: 8 }}
      >
        {/* Touches land on the track itself, so locationX is along the whole bar. */}
        <View pointerEvents="none" style={{ height: 4, borderRadius: 2, backgroundColor: t.fill2 }}>
          <View style={{ height: 4, borderRadius: 2, width: `${at * 100}%`, backgroundColor: t.tint }} />
        </View>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Text style={{ width: 40, fontSize: 11, color: t.muted }}>{clock(at * now.duration)}</Text>
        <Step icon="back" label="Previous chapter" onPress={() => bibleAudio.skipChapter(-1)} />
        <Skip label={`-${SKIP_SECONDS}`} says={`Back ${SKIP_SECONDS} seconds`} onPress={() => bibleAudio.seek(now.position - SKIP_SECONDS)} />
        <Pressable accessibilityRole="button" accessibilityLabel={now.playing ? "Pause" : "Play"} onPress={bibleAudio.toggle} style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: t.text }}>
          {now.audio ? <Icon name={now.playing ? "pause" : "play"} size={18} color={t.bg} /> : <ActivityIndicator color={t.bg} />}
        </Pressable>
        <Skip label={`+${SKIP_SECONDS}`} says={`Forward ${SKIP_SECONDS} seconds`} onPress={() => bibleAudio.seek(now.position + SKIP_SECONDS)} />
        <Step icon="chevronRight" label="Next chapter" onPress={() => bibleAudio.skipChapter(1)} />
        <Text style={{ width: 40, fontSize: 11, color: t.muted, textAlign: "right" }}>{clock(now.duration)}</Text>
      </View>
    </Card>
  );
}

function Step({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={8} style={{ padding: 8 }}>
      <Icon name={icon} size={16} color={t.text} strokeWidth={2.4} />
    </Pressable>
  );
}

function Skip({ label, says, onPress }: { label: string; says: string; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={says} onPress={onPress} hitSlop={8} style={{ padding: 6 }}>
      <Text style={{ fontSize: 14, fontWeight: "700", color: t.text }}>{label}</Text>
    </Pressable>
  );
}

/**
 * What's playing, in the system tab bar's own slot (iOS 26): on every tab, and in
 * line with the bar when it shrinks. Tapping it opens the chapter, which has the
 * full player.
 */
export function TabBarPlayer() {
  const t = useTheme();
  const now = useBibleAudio();
  if (!now) return null;
  return (
    <View style={{ flex: 1, flexDirection: "row", alignItems: "center", paddingLeft: 16, paddingRight: 6 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${passageLabel(now.chapterId)}, audio Bible`}
        accessibilityHint="Opens the chapter"
        onPress={() => router.push({ pathname: "/passage", params: { id: now.chapterId, bible: String(now.bibleId), whole: "1" } })}
        style={{ flex: 1, alignSelf: "stretch", justifyContent: "center" }}
      >
        <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ fontSize: 15, fontWeight: "600", color: t.text }}>
          {passageLabel(now.chapterId)}
        </Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={now.playing ? "Pause" : "Play"} onPress={bibleAudio.toggle} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
        {now.audio ? <Icon name={now.playing ? "pause" : "play"} size={18} color={t.text} strokeWidth={2.4} /> : <ActivityIndicator color={t.text} />}
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Stop listening" onPress={bibleAudio.stop} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
        <Icon name="close" size={14} color={t.muted} strokeWidth={2.6} />
      </Pressable>
    </View>
  );
}
