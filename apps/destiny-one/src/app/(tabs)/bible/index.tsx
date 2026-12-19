// The Bible tab: today's verse over a photo, where you left off, the days you've
// read this week, a way in by how you're feeling, and videos.

import { Image, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions, type ImageSourcePropType } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { LinearGradient } from "expo-linear-gradient";
import { passageLabel } from "@destiny/shared";
import { liquidGlass } from "@/components/GlassSurface";
import { Icon, type IconName } from "@/components/Icon";
import { MiniPlayer } from "@/components/MiniPlayer";
import { useTabBarClearance, withTabBarInsets } from "@/components/ScreenInsets";
import { PHOTOS, ukDate } from "@/components/VerseOfTheDay";
import { Card, LargeTitle, SectionLabel, SettingsRow } from "@/components/ui";
import { api } from "@/lib/api";
import { day, useBibleReading } from "@/state/bible";
import { bibleAudio, useBibleAudio } from "@/state/bibleAudio";
import { photoFiles } from "@/theme/photoWallpapers";
import { useTheme } from "@/theme/tokens";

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
  const { width } = useWindowDimensions();
  const wide = width - insets.left - insets.right > 640;
  const date = ukDate();
  const votd = useQuery({ queryKey: ["votd", date], queryFn: () => api.verseOfTheDay(), staleTime: 3_600_000, retry: 1 });
  const versions = useQuery({ queryKey: ["bibleVersions"], queryFn: () => api.bibleVersions(), staleTime: 86_400_000, retry: 1 });
  const videos = useInfiniteQuery({ queryKey: ["bibleVideos"], queryFn: ({ pageParam }) => api.bibleVideos(pageParam || undefined), initialPageParam: "", getNextPageParam: (l) => l.next ?? undefined, staleTime: 600_000, retry: false });
  const rail = videos.data?.pages[0]?.videos.slice(0, 8) ?? [];

  const read = (chapterId: string) => router.push({ pathname: "/passage", params: { id: chapterId, bible: String(version), whole: "1" } });
  const resume = last ?? "JHN.1";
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

  const carryOn = (
    <Photo row source={hero?.full} onPress={() => read(resume)} label={`Read ${passageLabel(resume)}`}>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 12, fontWeight: "600", color: "rgba(255,255,255,0.85)" }}>{last ? "Carry on reading" : "Start reading"}</Text>
        <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: SERIF, fontSize: 24, color: "#FFFFFF" }}>{passageLabel(resume)}</Text>
      </View>
      <Pill label="Read" icon="docLines" solid onPress={() => read(resume)} />
      <Pill
        label="Listen"
        icon="play"
        iconOnly
        onPress={() => {
          void bibleAudio.play(resume, version || (votd.data?.bibleId ?? 0));
          read(resume);
        }}
      />
    </Photo>
  );
  const verse = votd.data ? (
    <View style={{ flex: 1, gap: 10 }}>
      <SectionLabel>Today&apos;s verse</SectionLabel>
      <Photo fill={wide} source={todays?.full} onPress={() => read(votd.data.passageId.split(".").slice(0, 2).join("."))} label={`${votd.data.reference}. ${votd.data.text}`}>
        <Text maxFontSizeMultiplier={1.4} style={{ fontFamily: SERIF, fontSize: 21, lineHeight: 30, color: "#FFFFFF" }}>{votd.data.text}</Text>
        <Text style={{ fontSize: 14, fontWeight: "700", color: "#FFFFFF", marginTop: 10 }}>{[votd.data.reference, votd.data.abbreviation].filter(Boolean).join(" ")}</Text>
      </Photo>
    </View>
  ) : null;

  const weekCard = (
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
  );
  const tiles = (
    <View style={{ flexDirection: "row", gap: 10 }}>
      <Tile icon="search" label="Search" onPress={() => router.push("/bible-search")} />
      <Tile icon="play" label="Videos" onPress={() => router.push("/bible-videos")} />
      <Tile icon="pencil" label="Notes" onPress={() => router.push("/bible-notes")} />
      <Tile icon="sliders" label={versionName} onPress={() => router.push("/bible-version")} />
    </View>
  );

  const content = (
    <ScrollView
      contentInsetAdjustmentBehavior={liquidGlass ? "automatic" : "never"}
      contentContainerStyle={{ paddingTop: liquidGlass ? 8 : insets.top + 52, paddingLeft: insets.left + 16, paddingRight: insets.right + 16, paddingBottom: bottomPad + (playing ? 150 : 0), gap: 22 }}
    >
      {liquidGlass ? null : <LargeTitle style={{ paddingHorizontal: 4 }}>Bible</LargeTitle>}

      {wide ? (
        // Open flat on iPhone Duo there is room for two columns.
        <View style={{ flexDirection: "row", gap: 14 }}>
          <View style={{ flex: 1 }}>{verse}</View>
          <View style={{ flex: 1, gap: 14 }}>
            {weekCard}
            {tiles}
            {carryOn}
          </View>
        </View>
      ) : (
        <>
          {verse}
          {weekCard}
          {tiles}
          {carryOn}
        </>
      )}

        <Card>
          <SettingsRow icon="docLines" label="Books and chapters" onPress={() => router.push("/bible-books")} />
        </Card>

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
function Photo({ source, fill, row, label, onPress, children }: { source?: ImageSourcePropType; fill?: boolean; row?: boolean; label: string; onPress: () => void; children: React.ReactNode }) {
  const t = useTheme();
  return (
    <View style={[{ borderRadius: 26, backgroundColor: "#22262B", flexGrow: fill ? 1 : 0 }, t.shadow]}>
      <Pressable accessibilityRole="button" accessibilityLabel={label} accessible={false} onPress={onPress} style={({ pressed }) => ({ flexGrow: fill ? 1 : 0, borderRadius: 26, overflow: "hidden", justifyContent: "flex-end", padding: row ? 16 : 20, ...(row ? { flexDirection: "row" as const, alignItems: "center" as const, gap: 10 } : null), opacity: pressed ? 0.85 : 1 })}>
        {/* The wrapper fills the card, padding and all; a percentage on the image itself would stop at the padding. */}
        <View style={StyleSheet.absoluteFill}>{source ? <Image source={source} resizeMode="cover" style={{ width: "100%", height: "100%" }} /> : null}</View>
        <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0,0,0,0.25)" }]} />
        <LinearGradient colors={["rgba(0,0,0,0)", "rgba(0,0,0,0.65)"]} locations={[0.3, 1]} style={StyleSheet.absoluteFill} />
        {children}
      </Pressable>
    </View>
  );
}

function Pill({ label, icon, solid, iconOnly, onPress }: { label: string; icon: IconName; solid?: boolean; iconOnly?: boolean; onPress: () => void }) {
  const ink = solid ? "#111111" : "#FFFFFF";
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 42, minWidth: 42, paddingHorizontal: iconOnly ? 0 : 18, borderRadius: 21, backgroundColor: solid ? "#FFFFFF" : "rgba(255,255,255,0.22)", opacity: pressed ? 0.7 : 1 })}>
      <Icon name={icon} size={15} color={ink} />
      {iconOnly ? null : <Text style={{ fontSize: 15, fontWeight: "700", color: ink }}>{label}</Text>}
    </Pressable>
  );
}

function Tile({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ flex: 1, alignItems: "center", gap: 8, paddingVertical: 14, borderRadius: 18, backgroundColor: pressed ? t.fill2 : t.card })}>
      <Icon name={icon} size={20} color={t.tint} />
      <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: "600", color: t.text }}>{label}</Text>
    </Pressable>
  );
}

function Chip({ label, onPress }: { label: string; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={{ minHeight: 36, borderRadius: 18, paddingHorizontal: 16, justifyContent: "center", backgroundColor: t.card }}>
      <Text style={{ fontSize: 14, fontWeight: "600", color: t.text }}>{label}</Text>
    </Pressable>
  );
}
