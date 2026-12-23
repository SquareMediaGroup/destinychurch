// The podcast playing now, just above the tab bar. On iOS 26 it's the tab
// bar's own accessory (app/(tabs)/_layout.tsx), which shrinks into the bar as
// you scroll; elsewhere the Church tab floats this one over its content.

import { Image, Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { Icon } from "@/components/Icon";
import { longLength } from "@/lib/format";
import { player, usePlayer } from "@/state/player";
import { useTheme } from "@/theme/tokens";

export function MiniPlayer({ compact = false }: { compact?: boolean }) {
  const t = useTheme();
  const { episode, playing, position, duration, failed } = usePlayer();
  if (!episode) return null;
  const left = duration - position;
  const line = failed ? "Couldn't play. Tap play to try again" : [episode.speaker, left > 1 ? `${longLength(left)} left` : "Finished"].filter(Boolean).join(" · ");
  const art = compact ? 28 : 38;
  return (
    <View style={{ flex: 1, flexDirection: "row", alignItems: "center", paddingLeft: compact ? 10 : 8 }}>
      <Pressable onPress={() => router.push("/player")} accessibilityRole="button" accessibilityLabel={`Now playing: ${episode.title}. ${line}. Open the player`} style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 10 }}>
        {episode.imageUrl ? <Image source={{ uri: episode.imageUrl }} accessibilityIgnoresInvertColors style={{ width: art, height: art, borderRadius: compact ? 7 : 10, backgroundColor: t.fill }} /> : null}
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} allowFontScaling={false} style={{ fontSize: compact ? 14 : 15, fontWeight: "600", color: t.text }}>{episode.title}</Text>
          {compact ? null : <Text numberOfLines={1} allowFontScaling={false} style={{ fontSize: 13, color: t.muted }}>{line}</Text>}
        </View>
      </Pressable>
      <Pressable onPress={() => player.toggle()} accessibilityRole="button" accessibilityLabel={playing ? "Pause" : "Play"} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
        <Icon name={playing ? "pause" : "play"} size={22} color={t.text} strokeWidth={playing ? 3 : 2.2} />
      </Pressable>
      {compact ? null : (
        <Pressable onPress={() => player.stop()} accessibilityRole="button" accessibilityLabel="Close the player" style={{ width: 40, height: 44, alignItems: "center", justifyContent: "center" }}>
          <Icon name="close" size={18} color={t.muted} />
        </Pressable>
      )}
    </View>
  );
}
