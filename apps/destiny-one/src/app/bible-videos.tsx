// YouVersion's Bible videos. Tap one to watch it.

import { ActivityIndicator, Image, Pressable, ScrollView, Text, View } from "react-native";
import { router } from "expo-router";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Card, ErrorState, FloatingBack, LargeTitle, TextButton } from "@/components/ui";
import { api } from "@/lib/api";
import { bibleAudio } from "@/state/bibleAudio";
import { errorMessage } from "@/state/session";
import { useTheme } from "@/theme/tokens";

export default function BibleVideos() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const videos = useInfiniteQuery({
    queryKey: ["bibleVideos"],
    queryFn: ({ pageParam }) => api.bibleVideos(pageParam || undefined),
    initialPageParam: "",
    getNextPageParam: (last) => last.next ?? undefined,
    // Their links expire.
    staleTime: 600_000,
    retry: 1,
  });
  const all = videos.data?.pages.flatMap((p) => p.videos) ?? [];

  return (
    <View style={{ flex: 1, backgroundColor: t.grouped }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 56, paddingHorizontal: 20, paddingBottom: insets.bottom + 40, gap: 14 }}>
        <LargeTitle>Videos</LargeTitle>
        {all.map((v) => (
          <Pressable
            key={v.id}
            accessibilityRole="button"
            accessibilityLabel={`Watch ${v.title}`}
            onPress={() => {
              bibleAudio.stop();
              router.push({ pathname: "/bible-video", params: { url: v.url, title: v.title } });
            }}
          >
            <Card style={{ overflow: "hidden" }}>
              {v.thumbnailUrl ? <Image accessibilityIgnoresInvertColors source={{ uri: v.thumbnailUrl }} style={{ width: "100%", aspectRatio: 16 / 9 }} /> : null}
              <View style={{ padding: 14, gap: 4 }}>
                <Text style={{ fontSize: 16, fontWeight: "700", color: t.text }}>{v.title}</Text>
                <Text numberOfLines={2} style={{ fontSize: 14, lineHeight: 19, color: t.muted }}>{v.description}</Text>
                {v.runtime ? <Text style={{ fontSize: 12, color: t.subtle }}>{`${Math.max(1, Math.round(v.runtime / 60))} min`}</Text> : null}
              </View>
            </Card>
          </Pressable>
        ))}
        {videos.isPending || videos.isFetchingNextPage ? <ActivityIndicator color={t.text} /> : null}
        {videos.isError ? <ErrorState message={errorMessage(videos.error, "Videos aren't available right now.")} onRetry={() => void videos.refetch()} /> : null}
        {videos.hasNextPage && !videos.isFetchingNextPage ? <TextButton label="Show more" onPress={() => void videos.fetchNextPage()} style={{ alignSelf: "center" }} /> : null}
      </ScrollView>
      <FloatingBack background={t.grouped} />
    </View>
  );
}
