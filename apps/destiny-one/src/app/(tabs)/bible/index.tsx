// The Bible tab: where you left off over a photo, today's verse, the days you've
// read this week, a way in by how you're feeling, videos, and every book.

import { useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, View, type ImageSourcePropType } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { LinearGradient } from "expo-linear-gradient";
import { BIBLE_BOOKS, passageLabel } from "@destiny/shared";
import { liquidGlass } from "@/components/GlassSurface";
import { Icon, type IconName } from "@/components/Icon";
import { MiniPlayer } from "@/components/MiniPlayer";
import { useTabBarClearance, withTabBarInsets } from "@/components/ScreenInsets";
import { PHOTOS, ukDate } from "@/components/VerseOfTheDay";
import { Card, LargeTitle, SectionLabel } from "@/components/ui";
import { api } from "@/lib/api";
import { day, useBibleReading } from "@/state/bible";
import { bibleAudio, useBibleAudio } from "@/state/bibleAudio";
import { photoFiles } from "@/theme/photoWallpapers";
import { useTheme } from "@/theme/tokens";

const FIRST_NEW_TESTAMENT = BIBLE_BOOKS.findIndex((b) => b.id === "MAT");
const SERIF = "ui-serif";
const FEELINGS = ["Peace", "Hope", "Anxiety", "Strength", "Forgiveness", "Joy", "Guidance", "Love"];

export default withTabBarInsets(BibleTab);

function BibleTab() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const bottomPad = useTabBarClearance(110);
  const barPad = useTabBarClearance(12);
  const { version, last, days } = useBibleReading();
  const playing = useBibleAudio();
  const [newTestament, setNewTestament] = useState(true);
  const date = ukDate();
  const votd = useQuery({ queryKey: ["votd", date], queryFn: () => api.verseOfTheDay(), staleTime: 3_600_000, retry: 1 });
  const versions = useQuery({ queryKey: ["bibleVersions"], queryFn: () => api.bibleVersions(), staleTime: 86_400_000, retry: 1 });
  const videos = useInfiniteQuery({ queryKey: ["bibleVideos"], queryFn: ({ pageParam }) => api.bibleVideos(pageParam || undefined), initialPageParam: "", getNextPageParam: (l) => l.next ?? undefined, staleTime: 600_000, retry: false });
  const rail = videos.data?.pages[0]?.videos.slice(0, 8) ?? [];

  const read = (chapterId: string) => router.push({ pathname: "/passage", params: { id: chapterId, bible: String(version), whole: "1" } });
  const resume = last ?? "JHN.1";
  const books = newTestament ? BIBLE_BOOKS.slice(FIRST_NEW_TESTAMENT) : BIBLE_BOOKS.slice(0, FIRST_NEW_TESTAMENT);
  const n = Math.floor(Date.parse(date) / 86_400_000);
  // Two different photos, both changing daily.
  const hero = photoFiles(PHOTOS[(n + 3) % PHOTOS.length]);
  const todays = photoFiles(PHOTOS[n % PHOTOS.length]);
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    return { key: day(d), letter: "SMTWTFS"[d.getDay()], done: days.includes(day(d)) };
  });
  const count = week.filter((d) => d.done).length;
  const versionName = version ? (versions.data?.find((v) => v.id === version)?.abbreviation ?? "Version") : "Church's";

  const content = (
    <ScrollView
      contentInsetAdjustmentBehavior={liquidGlass ? "automatic" : "never"}
      contentContainerStyle={{ paddingTop: liquidGlass ? 8 : insets.top + 52, paddingLeft: insets.left + 16, paddingRight: insets.right + 16, paddingBottom: bottomPad + (playing ? 150 : 0), gap: 22 }}
    >
      {liquidGlass ? null : <LargeTitle style={{ paddingHorizontal: 4 }}>Bible</LargeTitle>}

      <Photo source={hero?.full} height={250} onPress={() => read(resume)} label={`Read ${passageLabel(resume)}`}>
        <Text style={{ fontSize: 13, fontWeight: "600", color: "rgba(255,255,255,0.85)" }}>{last ? "Carry on reading" : "Start reading"}</Text>
        <Text style={{ fontFamily: SERIF, fontSize: 36, color: "#FFFFFF" }}>{passageLabel(resume)}</Text>
        <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
          <Pill label="Read" icon="docLines" solid onPress={() => read(resume)} />
          <Pill
            label="Listen"
            icon="play"
            onPress={() => {
              void bibleAudio.play(resume, version || (votd.data?.bibleId ?? 0));
              read(resume);
            }}
          />
        </View>
      </Photo>

      <Card style={{ padding: 16, gap: 12 }}>
        <Text style={{ fontSize: 15, fontWeight: "700", color: t.text }}>{count ? `${count} of the last 7 days` : "Open a chapter to start your week"}</Text>
        <View accessible accessibilityLabel={`Read on ${count} of the last 7 days`} style={{ flexDirection: "row", justifyContent: "space-between" }}>
          {week.map((d) => (
            <View key={d.key} style={{ alignItems: "center", gap: 6 }}>
              <View style={{ width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: d.done ? t.tint : t.fill }}>
                {d.done ? <Icon name="check" size={15} color="#FFFFFF" strokeWidth={3} /> : null}
              </View>
              <Text style={{ fontSize: 11, color: t.muted }}>{d.letter}</Text>
            </View>
          ))}
        </View>
      </Card>

      <View style={{ flexDirection: "row", gap: 10 }}>
        <Tile icon="search" label="Search" onPress={() => router.push("/bible-search")} />
        <Tile icon="play" label="Videos" onPress={() => router.push("/bible-videos")} />
        <Tile icon="pencil" label="Notes" onPress={() => router.push("/bible-notes")} />
        <Tile icon="sliders" label={versionName} onPress={() => router.push("/bible-version")} />
      </View>

      {votd.data ? (
        <View style={{ gap: 10 }}>
          <SectionLabel>Today&apos;s verse</SectionLabel>
          <Photo source={todays?.full} onPress={() => read(votd.data.passageId.split(".").slice(0, 2).join("."))} label={`${votd.data.reference}. ${votd.data.text}`}>
            <Text maxFontSizeMultiplier={1.4} style={{ fontFamily: SERIF, fontSize: 21, lineHeight: 30, color: "#FFFFFF" }}>{votd.data.text}</Text>
            <Text style={{ fontSize: 14, fontWeight: "700", color: "#FFFFFF", marginTop: 10 }}>{[votd.data.reference, votd.data.abbreviation].filter(Boolean).join(" ")}</Text>
          </Photo>
        </View>
      ) : null}

      <View style={{ gap: 10 }}>
        <SectionLabel>What&apos;s on your mind?</SectionLabel>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {FEELINGS.map((f) => (
            <Chip key={f} label={f} onPress={() => router.push({ pathname: "/bible-search", params: { q: f.toLowerCase() } })} />
          ))}
        </ScrollView>
      </View>

      {rail.length ? (
        <View style={{ gap: 10 }}>
          <SectionLabel>Watch</SectionLabel>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
            {rail.map((v) => (
              <Pressable
                key={v.id}
                accessibilityRole="button"
                accessibilityLabel={`Watch ${v.title}`}
                onPress={() => {
                  bibleAudio.stop();
                  router.push({ pathname: "/bible-video", params: { url: v.url, title: v.title } });
                }}
                style={{ width: 220, gap: 6 }}
              >
                {v.thumbnailUrl ? <Image source={{ uri: v.thumbnailUrl }} style={{ width: 220, aspectRatio: 16 / 9, borderRadius: 16, backgroundColor: t.fill }} /> : null}
                <Text numberOfLines={2} style={{ fontSize: 14, fontWeight: "600", color: t.text }}>{v.title}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}

      <View style={{ gap: 10 }}>
        <SectionLabel>Books</SectionLabel>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Chip label="New Testament" on={newTestament} onPress={() => setNewTestament(true)} />
          <Chip label="Old Testament" on={!newTestament} onPress={() => setNewTestament(false)} />
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 10 }}>
          {books.map((book) => (
            <Pressable
              key={book.id}
              accessibilityRole="button"
              accessibilityLabel={`${book.name}, ${book.chapters} chapters`}
              onPress={() => router.push({ pathname: "/bible-book", params: { book: book.id } })}
              style={({ pressed }) => ({ width: "31.5%", minHeight: 68, borderRadius: 16, padding: 8, justifyContent: "space-between", backgroundColor: pressed ? t.fill2 : t.fill })}
            >
              <Text numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.8} style={{ fontSize: 13, fontWeight: "700", color: t.text }}>{book.name}</Text>
              <Text style={{ fontSize: 11, color: t.muted }}>{book.chapters === 1 ? "1 chapter" : `${book.chapters} chapters`}</Text>
            </Pressable>
          ))}
          {/* Keeps a short last row on the grid. */}
          {books.length % 3 === 2 ? <View style={{ width: "31.5%" }} /> : null}
        </View>
      </View>
    </ScrollView>
  );
  const player = playing ? (
    <View style={{ position: "absolute", left: 12, right: 12, bottom: barPad }}>
      <MiniPlayer opensChapter />
    </View>
  ) : null;

  // The scroll view has to be the screen's first view for the system bar to follow it.
  if (liquidGlass)
    return (
      <>
        {content}
        {player}
      </>
    );
  return (
    <View style={{ flex: 1, backgroundColor: t.grouped }}>
      {content}
      {player}
    </View>
  );
}

/** White words over a dimmed photo, so it reads the same in light and dark. */
function Photo({ source, height, label, onPress, children }: { source?: ImageSourcePropType; height?: number; label: string; onPress: () => void; children: React.ReactNode }) {
  const t = useTheme();
  return (
    <View style={[{ borderRadius: 26, backgroundColor: "#22262B" }, t.shadow]}>
      <Pressable accessibilityRole="button" accessibilityLabel={label} accessible={false} onPress={onPress} style={({ pressed }) => ({ minHeight: height, borderRadius: 26, overflow: "hidden", justifyContent: "flex-end", padding: 20, opacity: pressed ? 0.85 : 1 })}>
        {/* The wrapper fills the card, padding and all; a percentage on the image itself would stop at the padding. */}
        <View style={StyleSheet.absoluteFill}>{source ? <Image source={source} resizeMode="cover" style={{ width: "100%", height: "100%" }} /> : null}</View>
        <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0,0,0,0.25)" }]} />
        <LinearGradient colors={["rgba(0,0,0,0)", "rgba(0,0,0,0.65)"]} locations={[0.3, 1]} style={StyleSheet.absoluteFill} />
        {children}
      </Pressable>
    </View>
  );
}

function Pill({ label, icon, solid, onPress }: { label: string; icon: IconName; solid?: boolean; onPress: () => void }) {
  const ink = solid ? "#111111" : "#FFFFFF";
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 42, paddingHorizontal: 20, borderRadius: 21, backgroundColor: solid ? "#FFFFFF" : "rgba(255,255,255,0.22)", opacity: pressed ? 0.7 : 1 })}>
      <Icon name={icon} size={15} color={ink} />
      <Text style={{ fontSize: 15, fontWeight: "700", color: ink }}>{label}</Text>
    </Pressable>
  );
}

function Tile({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ flex: 1, alignItems: "center", gap: 8, paddingVertical: 14, borderRadius: 18, backgroundColor: pressed ? t.fill2 : t.fill })}>
      <Icon name={icon} size={20} color={t.tint} />
      <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: "600", color: t.text }}>{label}</Text>
    </Pressable>
  );
}

function Chip({ label, on, onPress }: { label: string; on?: boolean; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} onPress={onPress} style={{ minHeight: 36, borderRadius: 18, paddingHorizontal: 16, justifyContent: "center", backgroundColor: on ? t.text : t.fill }}>
      <Text style={{ fontSize: 14, fontWeight: "600", color: on ? t.bg : t.text }}>{label}</Text>
    </Pressable>
  );
}
