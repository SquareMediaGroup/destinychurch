// A sermon: watch the service, or listen to the sermon on its own when the two
// have been matched up, with your notes alongside. The id is a YouTube video's
// or a podcast episode's.

import { useState } from "react";
import { Alert, Pressable, Share, Text, View, useWindowDimensions } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ChurchPage, Heading, Pill, ProgressBar, Tag, Thumb } from "@/components/ChurchParts";
import { sermonLine } from "@/components/ChurchHome";
import { Segmented } from "@/components/Segmented";
import { SermonPlayer, sermonWatchUrl } from "@/components/SermonPlayer";
import { Card, EmptyState, ErrorState, SkeletonRows } from "@/components/ui";
import { ZoomFrom, ZoomLink, ZoomTo } from "@/components/Zoom";
import { longLength, playClock } from "@/lib/format";
import { downloadEpisode, removeEpisode, useDownloads } from "@/lib/podcastDownloads";
import { useChurch, useLibrary } from "@/lib/queries";
import { useNoteFor, useNotePage } from "@/lib/useNoteFor";
import { player, unfinished, useListening, usePlayer } from "@/state/player";
import { toggleSaved, useSavedSermons } from "@/state/savedSermons";
import { errorMessage } from "@/state/session";
import { useTheme } from "@/theme/tokens";

export default function Sermon() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { id } = useLocalSearchParams<{ id: string }>();
  const library = useLibrary();
  const church = useChurch();
  const heard = useListening();
  const now = usePlayer();
  const downloads = useDownloads();
  const saved = useSavedSermons();

  const asked = library.data?.episodes.find((e) => e.id === id);
  const videoId = asked ? asked.videoId : id;
  const inLibrary = library.data?.videos.find((v) => v.id === videoId);
  const video = inLibrary ?? church.data?.sermons.find((v) => v.id === videoId);
  const episode = asked ?? library.data?.episodes.find((e) => e.id === inLibrary?.episodeId);

  const [chosen, setChosen] = useState<boolean | null>(null);
  const listen = episode ? (chosen ?? (!!asked || !video)) : false;
  const title = (listen ? episode?.title : video?.title) ?? video?.title ?? episode?.title ?? "";
  const noteVideo = video?.id ?? null;
  const note = useNoteFor(noteVideo, title);
  const notePage = useNotePage(noteVideo, title);

  if (!video && !episode) {
    return (
      <ChurchPage>
        {library.isLoading || church.isLoading ? (
          <SkeletonRows count={4} avatar={56} />
        ) : library.error ? (
          <ErrorState message={errorMessage(library.error)} onRetry={() => void library.refetch()} />
        ) : (
          <EmptyState title="Sermon not found" body="It may have been taken down." />
        )}
      </ChurchPage>
    );
  }

  const shown = listen ? episode! : video!;
  const isSaved = saved.includes(shown.id);
  const series = inLibrary?.series ?? episode?.series;
  const at = episode ? heard[episode.id] : undefined;
  const open = !!episode && now.episode?.id === episode.id;
  const held = episode ? downloads.get(episode.id) : undefined;
  const cardWidth = Math.min(640, width - insets.left - insets.right - 32);

  const download = () => {
    if (!episode) return;
    if (held === "done") {
      Alert.alert("Remove this download?", "You can still listen to it online.", [
        { text: "Cancel", style: "cancel" },
        { text: "Remove", style: "destructive", onPress: () => removeEpisode(episode.id) },
      ]);
    } else void downloadEpisode(episode).catch(() => Alert.alert("Couldn't download", "Check your connection and try again."));
  };

  return (
    <ChurchPage
      corner={
        [
          [
            { id: "save", symbol: isSaved ? "bookmark.fill" : "bookmark", icon: isSaved ? "bookmarkCheck" : "bookmark", label: isSaved ? "Saved. Tap to remove" : "Save for later", onPress: () => toggleSaved(shown.id) },
            { id: "share", symbol: "square.and.arrow.up", icon: "share", label: "Share", onPress: () => void Share.share({ message: `${title}\n${video ? sermonWatchUrl(video.id) : episode!.audioUrl}` }).catch(() => undefined) },
          ],
        ]
      }
    >
      <ZoomTo>
        <View style={{ width: cardWidth, alignSelf: "center", borderRadius: 22, overflow: "hidden" }}>
          {listen ? <Thumb uri={episode!.imageUrl ?? video?.thumbnailUrl} width="100%" radius={0} icon="headphones" /> : <SermonPlayer videoId={video!.id} title={video!.title} thumbnailUrl={video!.thumbnailUrl} width={cardWidth} />}
        </View>
      </ZoomTo>

      {video && episode ? <Segmented options={["Watch", "Listen"]} index={listen ? 1 : 0} height={40} accessibilityLabel="Sermon" onChange={(i) => setChosen(i === 1)} /> : null}

      <View style={{ gap: 6, paddingHorizontal: 4 }}>
        <Text accessibilityRole="header" maxFontSizeMultiplier={1.5} style={{ fontSize: 26, fontWeight: "700", color: t.text }}>{title}</Text>
        <Text style={{ fontSize: 16, color: t.muted }}>{sermonLine(shown)}</Text>
        {series ? <Tag label={series} tone="quiet" /> : null}
      </View>

      {listen ? (
        <View style={{ gap: 12 }}>
          {!open && unfinished(at) ? (
            <View style={{ gap: 6, paddingHorizontal: 4 }}>
              <ProgressBar part={at.position / at.duration} />
              <Text style={{ fontSize: 14, color: t.muted }}>{`${longLength(at.duration - at.position)} left`}</Text>
            </View>
          ) : null}
          <Pill
            tone="orange"
            icon={open && now.playing ? "pause" : "play"}
            label={open ? (now.playing ? "Pause" : "Play") : unfinished(at) ? `Carry on from ${playClock(at.position)}` : "Play"}
            onPress={() => (open ? player.toggle() : void player.play(episode!))}
          />
          <Pill icon={held === "done" ? "check" : "download"} busy={held === "working"} label={held === "done" ? "Downloaded" : held ? "Downloading" : "Download to listen offline"} onPress={download} />
        </View>
      ) : null}

      <View style={{ gap: 8 }}>
        <Heading title="My notes" />
        <ZoomLink href={notePage.href}>
          {(open) => (
            <ZoomFrom radius={22}>
              <Card>
                <Pressable onPress={() => void notePage.ready().then(open)} accessibilityRole="button" accessibilityLabel={note ? "Open my notes on this sermon" : "Start notes on this sermon"} style={({ pressed }) => ({ padding: 16, gap: 8, minHeight: 96, backgroundColor: pressed ? t.fill : "transparent" })}>
                  <Text numberOfLines={6} style={{ fontSize: 16, lineHeight: 22, color: note?.body.trim() ? t.text : t.subtle }}>{note?.body.trim() || "Write down what stands out"}</Text>
                  <Text style={{ fontSize: 13, color: t.muted }}>Only you can see these.</Text>
                </Pressable>
              </Card>
            </ZoomFrom>
          )}
        </ZoomLink>
      </View>
    </ChurchPage>
  );
}
