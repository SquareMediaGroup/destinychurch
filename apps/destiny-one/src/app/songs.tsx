// The songs from the last service, from ChurchSuite Planning. Opened from the
// Church tab. A song with a Spotify link opens there; the rest are just listed.

import { Linking, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { D1RecentSongs } from "@destiny/shared";
import { Icon } from "@/components/Icon";
import { Card, EmptyState, ErrorState, FloatingBack, LargeTitle, Separator, SkeletonRows } from "@/components/ui";
import { haptic } from "@/lib/haptics";
import { useRecentSongs } from "@/lib/queries";
import { errorMessage } from "@/state/session";
import { ORANGE, useTheme } from "@/theme/tokens";

export default function Songs() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { data, error, refetch, isRefetching } = useRecentSongs();
  const linked = data?.songs.some((s) => s.spotifyUrl);
  return (
    <>
      <ScrollView
        style={{ flex: 1, backgroundColor: t.grouped }}
        contentContainerStyle={{ paddingTop: insets.top + 56, paddingHorizontal: 16, paddingBottom: insets.bottom + 40, gap: 14 }}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} tintColor={ORANGE} />}
      >
        <LargeTitle style={{ paddingHorizontal: 4 }}>Songs</LargeTitle>
        {data?.date && data.songs.length ? (
          <>
            <Text style={{ paddingHorizontal: 4, fontSize: 15, lineHeight: 21, color: t.muted }}>
              {`From ${new Date(`${data.date}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })}.${linked ? " Tap a song to open it in Spotify." : ""}`}
            </Text>
            <Card>
              {data.songs.map((s, i) => (
                <View key={s.name}>
                  {i > 0 ? <Separator /> : null}
                  <SongRow song={s} />
                </View>
              ))}
            </Card>
          </>
        ) : data ? (
          <EmptyState title="No songs yet" body="Songs from the last service show here." />
        ) : error ? (
          <ErrorState message={errorMessage(error)} onRetry={() => void refetch()} />
        ) : (
          <SkeletonRows count={5} avatar={0} />
        )}
      </ScrollView>
      <FloatingBack background={t.grouped} />
    </>
  );
}

function SongRow({ song }: { song: D1RecentSongs["songs"][number] }) {
  const t = useTheme();
  const url = song.spotifyUrl;
  return (
    <Pressable
      disabled={!url}
      onPress={() => {
        if (!url) return;
        haptic.selection();
        void Linking.openURL(url).catch(() => undefined);
      }}
      accessibilityRole={url ? "link" : "text"}
      accessibilityLabel={[song.name, song.artist, url ? "Opens Spotify" : null].filter(Boolean).join(". ")}
      style={({ pressed }) => ({ minHeight: 60, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: pressed ? t.fill : "transparent" })}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontSize: 17, fontWeight: "600", color: t.text }}>{song.name}</Text>
        {song.artist ? <Text style={{ fontSize: 14, color: t.muted }}>{song.artist}</Text> : null}
      </View>
      {url ? <Icon name="play" size={18} color={t.text} /> : null}
    </Pressable>
  );
}
