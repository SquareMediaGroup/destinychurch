// The Bible tab: today's verse over a photo, where you left off, a way in by how you're feeling, and videos.

import { useContext, useEffect, useRef } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, View, type ImageSourcePropType } from "react-native";
import { router, useIsFocused, usePathname } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { LinearGradient } from "expo-linear-gradient";
import { passageLabel } from "@destiny/shared";
import BibleBooks from "@/app/bible-books";
import Passage from "@/app/passage";
import { liquidGlass } from "@/components/GlassSurface";
import { Icon, type IconName } from "@/components/Icon";
import { MiniPlayer } from "@/components/MiniPlayer";
import { OpenPassage, SplitView, useTwoPane } from "@/components/Pane";
import { useTabBarClearance, withTabBarInsets } from "@/components/ScreenInsets";
import { PHOTOS, ukDate } from "@/components/VerseOfTheDay";
import { Card, LargeTitle, SectionLabel, SettingsRow } from "@/components/ui";
import { api } from "@/lib/api";
import { useBibleReading } from "@/state/bible";
import { bibleAudio, useBibleAudio } from "@/state/bibleAudio";
import { photoFiles } from "@/theme/photoWallpapers";
import { setPanes, usePanes, type Params } from "@/state/panes";
import { useTheme } from "@/theme/tokens";

const SERIF = "ui-serif";
const FEELINGS = ["Peace", "Hope", "Anxiety", "Strength", "Forgiveness", "Joy", "Guidance", "Love"];

export default withTabBarInsets(BibleScreen);

/** The tab; on iPhone Duo unfolded, with the chapter beside it and the books in its place when asked. */
function BibleScreen() {
  const split = useTwoPane();
  const { passage, books } = usePanes();
  const { version, last } = useBibleReading();
  // Folding with a chapter picked opens it over the tab, so you carry on reading; unfolding puts it back beside.
  const focused = useIsFocused();
  const path = usePathname();
  const was = useRef(split);
  const carried = useRef(false);
  useEffect(() => {
    if (was.current === split) return;
    was.current = split;
    if (!split && focused && passage) {
      carried.current = true;
      router.push({ pathname: "/passage", params: passage as { id: string } });
    } else if (split && carried.current) {
      carried.current = false;
      if (path !== "/passage") return;
      setPanes({ passage: { ...passage, id: last ?? passage?.id } });
      router.back();
    }
  }, [split, focused, passage, last, path]);
  const open = (params: Params) => setPanes({ passage: params });
  const shown = passage ?? { id: last ?? "JHN.1", bible: String(version), whole: "1" };
  return (
    <OpenPassage.Provider value={split ? open : null}>
      <SplitView
        split={split}
        left={books && split ? <BibleBooks /> : <BibleTab />}
        leftBack={books && split ? () => setPanes({ books: false }) : undefined}
        right={<Passage />}
        params={shown}
        setParams={(next) => open({ ...shown, ...next })}
      />
    </OpenPassage.Provider>
  );
}

function BibleTab() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const bottomPad = useTabBarClearance(110);
  const barPad = useTabBarClearance(12);
  const { version, last } = useBibleReading();
  const playing = useBibleAudio();
  const split = useTwoPane();
  const native = liquidGlass && !split;
  const date = ukDate();
  const votd = useQuery({ queryKey: ["votd", date], queryFn: () => api.verseOfTheDay(), staleTime: 3_600_000, retry: 1 });
  const versions = useQuery({ queryKey: ["bibleVersions"], queryFn: () => api.bibleVersions(), staleTime: 86_400_000, retry: 1 });
  const videos = useInfiniteQuery({ queryKey: ["bibleVideos"], queryFn: ({ pageParam }) => api.bibleVideos(pageParam || undefined), initialPageParam: "", getNextPageParam: (l) => l.next ?? undefined, staleTime: 600_000, retry: false });
  const rail = videos.data?.pages[0]?.videos.slice(0, 8) ?? [];

  const beside = useContext(OpenPassage);
  const read = (chapterId: string) => {
    const params = { id: chapterId, bible: String(version), whole: "1" };
    if (beside) beside(params);
    else router.push({ pathname: "/passage", params });
  };
  const resume = last ?? "JHN.1";
  const n = Math.floor(Date.parse(date) / 86_400_000);
  // Two different photos, both changing daily.
  const hero = photoFiles(PHOTOS[(n + 3) % PHOTOS.length]);
  const todays = photoFiles(PHOTOS[n % PHOTOS.length]);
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
    <View style={{ gap: 10 }}>
      <SectionLabel>Today&apos;s verse</SectionLabel>
      <Photo source={todays?.full} onPress={() => read(votd.data.passageId.split(".").slice(0, 2).join("."))} label={`${votd.data.reference}. ${votd.data.text}`}>
        <Text maxFontSizeMultiplier={1.4} style={{ fontFamily: SERIF, fontSize: 21, lineHeight: 30, color: "#FFFFFF" }}>{votd.data.text}</Text>
        <Text style={{ fontSize: 14, fontWeight: "700", color: "#FFFFFF", marginTop: 10 }}>{[votd.data.reference, votd.data.abbreviation].filter(Boolean).join(" ")}</Text>
      </Photo>
    </View>
  ) : null;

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
      contentInsetAdjustmentBehavior={native ? "automatic" : "never"}
      contentContainerStyle={{ paddingTop: native ? 8 : insets.top + 52, paddingLeft: insets.left + 16, paddingRight: insets.right + 16, paddingBottom: bottomPad + (playing ? 150 : 0), gap: 22 }}
    >
      {native ? null : <LargeTitle style={{ paddingHorizontal: 4 }}>Bible</LargeTitle>}

      {verse}
      {tiles}
      {carryOn}

        <Card>
          <SettingsRow icon="docLines" label="Books and chapters" onPress={() => (split ? setPanes({ books: true }) : router.push("/bible-books"))} />
        </Card>

      <View style={{ gap: 10 }}>
        <SectionLabel>What&apos;s on your mind?</SectionLabel>
        <ScrollView horizontal scrollsToTop={false} showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {FEELINGS.map((f) => (
            <Chip key={f} label={f} onPress={() => router.push({ pathname: "/bible-search", params: { q: f.toLowerCase() } })} />
          ))}
        </ScrollView>
      </View>

      {rail.length ? (
        <View style={{ gap: 10 }}>
          <SectionLabel>Watch</SectionLabel>
          <ScrollView horizontal scrollsToTop={false} showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
            {rail.map((v) => (
              <Pressable
                key={v.id}
                accessibilityRole="button"
                accessibilityLabel={`Watch ${v.title}`}
                onPress={() => {
                  router.push({ pathname: "/bible-video", params: { url: v.url, title: v.title } });
                }}
                style={{ width: 220, gap: 6 }}
              >
                {v.thumbnailUrl ? <Image accessibilityIgnoresInvertColors source={{ uri: v.thumbnailUrl }} style={{ width: 220, aspectRatio: 16 / 9, borderRadius: 16, backgroundColor: t.fill }} /> : null}
                <Text numberOfLines={2} style={{ fontSize: 14, fontWeight: "600", color: t.text }}>{v.title}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}

    </ScrollView>
  );
  // On iOS 26 it's in the tab bar instead (TabBarPlayer), on every tab.
  const player = playing && !split && !liquidGlass ? (
    <View style={{ position: "absolute", left: 12, right: 12, bottom: barPad }}>
      <MiniPlayer opensChapter />
    </View>
  ) : null;

  // The scroll view has to be the screen's first view for the system bar to follow it.
  if (native)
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
function Photo({ source, row, label, onPress, children }: { source?: ImageSourcePropType; row?: boolean; label: string; onPress: () => void; children: React.ReactNode }) {
  const t = useTheme();
  return (
    <View style={[{ borderRadius: 26, backgroundColor: "#22262B" }, t.shadow]}>
      <Pressable accessibilityRole="button" accessibilityLabel={label} accessible={false} onPress={onPress} style={({ pressed }) => ({ borderRadius: 26, overflow: "hidden", justifyContent: "flex-end", padding: row ? 16 : 20, ...(row ? { flexDirection: "row" as const, alignItems: "center" as const, gap: 10 } : null), opacity: pressed ? 0.85 : 1 })}>
        {/* The wrapper fills the card, padding and all; a percentage on the image itself would stop at the padding. */}
        <View style={StyleSheet.absoluteFill}>{source ? <Image accessibilityIgnoresInvertColors source={source} resizeMode="cover" style={{ width: "100%", height: "100%" }} /> : null}</View>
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
