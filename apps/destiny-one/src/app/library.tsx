// Watch and listen, from the Church tab's "See all": sermon videos and podcast
// episodes, newest first, by series, by speaker, or the ones you've saved.

import { useMemo, useState } from "react";
import { FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { D1Episode, D1LibraryVideo } from "@destiny/shared";
import { CarryOn, sermonPage } from "@/components/ChurchHome";
import { Chips, ProgressBar, Tag, Thumb } from "@/components/ChurchParts";
import { Icon } from "@/components/Icon";
import { Segmented } from "@/components/Segmented";
import { Card, EmptyState, ErrorState, Field, FloatingBack, LargeTitle, SkeletonRows, TextButton } from "@/components/ui";
import { ZoomFrom, ZoomLink } from "@/components/Zoom";
import { longLength, plural, shortDay } from "@/lib/format";
import { useDownloads } from "@/lib/podcastDownloads";
import { useLibrary } from "@/lib/queries";
import { usePullRefresh } from "@/lib/usePullRefresh";
import { player, unfinished, useListening, usePlayer } from "@/state/player";
import { useSavedSermons } from "@/state/savedSermons";
import { errorMessage } from "@/state/session";
import { ORANGE, useTheme } from "@/theme/tokens";

type By = "latest" | "series" | "speakers" | "saved";
const BY = [
  { value: "latest", label: "Latest" },
  { value: "series", label: "Series" },
  { value: "speakers", label: "Speakers" },
  { value: "saved", label: "Saved" },
] as const;

type Item = D1LibraryVideo | D1Episode;
interface Shelf {
  name: string;
  items: Item[];
}

function shelve(items: Item[], of: (i: Item) => string | null): Shelf[] {
  const shelves = new Map<string, Item[]>();
  for (const i of items) {
    const name = of(i);
    if (name) shelves.set(name, [...(shelves.get(name) ?? []), i]);
  }
  return [...shelves].map(([name, list]) => ({ name, items: list }));
}

export default function Library() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ listen?: string }>();
  const { data, error, refetch } = useLibrary();
  const pull = usePullRefresh(refetch);
  const saved = useSavedSermons();
  const [listen, setListen] = useState(params.listen === "1");
  const [by, setBy] = useState<By>("latest");
  const [open, setOpen] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  const all: Item[] | undefined = listen ? data?.episodes : data?.videos;
  const rows = useMemo((): (Item | Shelf)[] => {
    const q = query.trim().toLowerCase();
    const items = all ?? [];
    // A search looks through everything, whichever button is on.
    if (q) return items.filter((i) => [i.title, i.speaker, i.series].some((s) => s?.toLowerCase().includes(q)));
    if (by === "latest") return items;
    if (by === "saved") return items.filter((i) => saved.includes(i.id));
    const shelves = shelve(items, by === "series" ? (i) => i.series : (i) => i.speaker);
    const chosen = open && shelves.find((s) => s.name === open);
    if (chosen) return chosen.items;
    return by === "speakers" ? shelves.sort((a, b) => b.items.length - a.items.length || a.name.localeCompare(b.name)) : shelves;
  }, [all, by, open, query, saved]);

  const pick = (next: By) => {
    setBy(next);
    setOpen(null);
  };
  // A source that's down is an empty list, not an error.
  const missing = data && !all?.length;

  return (
    <View style={{ flex: 1, backgroundColor: t.grouped }}>
      <FlatList
        data={rows}
        keyExtractor={(r) => ("items" in r ? `shelf:${r.name}` : r.id)}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingTop: insets.top + 56, paddingHorizontal: 16, paddingBottom: insets.bottom + 40, gap: 10 }}
        refreshControl={<RefreshControl {...pull} tintColor={ORANGE} />}
        ListHeaderComponent={
          <View style={{ gap: 14, paddingBottom: 6 }}>
            <LargeTitle style={{ paddingHorizontal: 4 }}>Watch and listen</LargeTitle>
            <Segmented options={["Watch", "Listen"]} index={listen ? 1 : 0} height={40} accessibilityLabel="Sermons" onChange={(i) => { setListen(i === 1); setOpen(null); }} />
            <Field value={query} onChangeText={setQuery} placeholder="Title, speaker or series" background={t.card} autoCorrect={false} returnKeyType="search" leading={<Icon name="search" size={16} color={t.subtle} />} />
            {query.trim() ? null : <Chips label="Sort sermons" options={BY} value={by} onChange={pick} />}
            {listen && by === "latest" && !query.trim() ? <CarryOn episodes={data?.episodes} /> : null}
            {open && !query.trim() ? (
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, paddingHorizontal: 4 }}>
                <Text accessibilityRole="header" style={{ flex: 1, fontSize: 22, fontWeight: "700", color: t.text }}>{open}</Text>
                <TextButton label={by === "series" ? "All series" : "All speakers"} onPress={() => setOpen(null)} />
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          error && !data ? (
            <ErrorState message={errorMessage(error)} onRetry={() => void refetch()} />
          ) : !data ? (
            <SkeletonRows count={6} avatar={56} />
          ) : missing ? (
            <ErrorState message={listen ? "The podcast can't load right now." : "Videos can't load right now. You can still listen to the podcast."} onRetry={() => void refetch()} />
          ) : query.trim() ? (
            <EmptyState title="No sermons found" body="Try a different word, or a speaker's name." />
          ) : (
            <EmptyState title={by === "saved" ? "Nothing saved yet" : "Nothing here yet"} body={by === "saved" ? "Tap the bookmark on a sermon to keep it here." : undefined} />
          )
        }
        renderItem={({ item }) =>
          "items" in item ? <ShelfRow shelf={item} onPress={() => setOpen(item.name)} /> : "audioUrl" in item ? <EpisodeRow episode={item} /> : <VideoRow video={item} />
        }
      />
      <FloatingBack background={t.grouped} />
    </View>
  );
}

function ShelfRow({ shelf, onPress }: { shelf: Shelf; onPress: () => void }) {
  const t = useTheme();
  const first = shelf.items[0];
  const picture = "audioUrl" in first ? first.imageUrl : first.thumbnailUrl;
  const count = plural(shelf.items.length, "sermon");
  return (
    <Card>
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${shelf.name}, ${count}`} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 14, padding: 12, backgroundColor: pressed ? t.fill : "transparent" })}>
        <Thumb uri={picture} width={56} height={56} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text numberOfLines={2} style={{ fontSize: 17, fontWeight: "600", color: t.text }}>{shelf.name}</Text>
          <Text style={{ fontSize: 13, color: t.muted }}>{count}</Text>
        </View>
        <Icon name="chevronRight" size={14} color={t.subtle} strokeWidth={2.4} />
      </Pressable>
    </Card>
  );
}

function VideoRow({ video }: { video: D1LibraryVideo }) {
  const t = useTheme();
  const line = [video.speaker, shortDay(video.publishedAt), video.durationSeconds ? longLength(video.durationSeconds) : null].filter(Boolean).join(" · ");
  return (
    <Card>
      <ZoomLink href={sermonPage(video.id)}>
        {(open) => (
          <Pressable onPress={open} accessibilityRole="button" accessibilityLabel={`${video.title}. ${line}`} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, backgroundColor: pressed ? t.fill : "transparent" })}>
            <ZoomFrom radius={10}>
              <Thumb uri={video.thumbnailUrl} width={112} height={63} radius={10} />
            </ZoomFrom>
            <View style={{ flex: 1, gap: 2 }}>
              <Text numberOfLines={2} style={{ fontSize: 16, fontWeight: "600", color: t.text }}>{video.title}</Text>
              <Text numberOfLines={2} style={{ fontSize: 13, color: t.muted }}>{line}</Text>
            </View>
          </Pressable>
        )}
      </ZoomLink>
    </Card>
  );
}

function EpisodeRow({ episode }: { episode: D1Episode }) {
  const t = useTheme();
  const heard = useListening()[episode.id];
  const now = usePlayer();
  const current = now.episode?.id === episode.id;
  const playing = current && now.playing;
  const downloaded = useDownloads().get(episode.id);
  const line = [episode.speaker, shortDay(episode.publishedAt), longLength(episode.durationSeconds)].filter(Boolean).join(" · ");
  return (
    <Card style={{ flexDirection: "row", alignItems: "center" }}>
      <ZoomLink href={sermonPage(episode.id)}>
        {(open) => (
          <Pressable onPress={open} accessibilityRole="button" accessibilityLabel={`${episode.title}. ${line}${downloaded === "done" ? ". Downloaded" : ""}`} style={({ pressed }) => ({ flex: 1, flexDirection: "row", alignItems: "center", gap: 12, padding: 12, opacity: pressed ? 0.6 : 1 })}>
            <ZoomFrom radius={12}>
              <Thumb uri={episode.imageUrl} width={56} height={56} icon="headphones" />
            </ZoomFrom>
            <View style={{ flex: 1, gap: 3 }}>
              <Text numberOfLines={2} style={{ fontSize: 16, fontWeight: "600", color: t.text }}>{episode.title}</Text>
              <Text numberOfLines={2} style={{ fontSize: 13, color: t.muted }}>{line}</Text>
              {downloaded ? <Tag label={downloaded === "done" ? "Downloaded" : "Downloading"} /> : null}
              {unfinished(heard) ? (
                <View style={{ paddingTop: 4 }}>
                  <ProgressBar part={heard.position / heard.duration} />
                </View>
              ) : null}
            </View>
          </Pressable>
        )}
      </ZoomLink>
      <Pressable onPress={() => (current ? player.toggle() : void player.play(episode))} accessibilityRole="button" accessibilityLabel={`${playing ? "Pause" : "Play"} ${episode.title}`} style={{ width: 52, height: 60, alignItems: "center", justifyContent: "center" }}>
        <Icon name={playing ? "pause" : "play"} size={22} color={t.text} />
      </Pressable>
    </Card>
  );
}
