// Church tab (redesigned in 0.23): what's happening at church, in one place.
//   - This Sunday, or the live service while it's on (notes first, then video)
//   - For you: serving, events you're going to, your Connect Group
//   - Coming up, Watch and listen, songs from the last service
//   - Get involved, Our church, Give
//
// The sections are in components/ChurchHome.tsx. Events come from /one/events
// (with RSVPs), the live service, sermons and giving link from /one/church, and
// the rest from an endpoint of their own, so an older server only leaves gaps.
// On iOS 26 the title and the blur under it are the system's (_layout.tsx).

import { Animated, Platform, RefreshControl, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ScrollEdgeBlur, useScrollEdge } from "@/components/ScrollEdgeBlur";
import { ComingUp, ForYou, GetInvolved, Give, LiveNow, NextService, OurChurch, Songs, WatchAndListen } from "@/components/ChurchHome";
import { GlassSurface, liquidGlass } from "@/components/GlassSurface";
import { MiniPlayer } from "@/components/MiniPlayer";
import { useTwoPane } from "@/components/Pane";
import { useTabBarClearance, withTabBarInsets } from "@/components/ScreenInsets";
import { londonToday } from "@/components/Serving";
import { Bone, ErrorState, LargeTitle } from "@/components/ui";
import { useChurch, useChurchInfo, useConnectGroups, useEvents, useLibrary, useMyServing, useRecentSongs, useServing } from "@/lib/queries";
import { usePullRefresh } from "@/lib/usePullRefresh";
import { usePlayer } from "@/state/player";
import { errorMessage } from "@/state/session";
import { ORANGE, useTheme } from "@/theme/tokens";

const MAX_WIDTH = 640;

export default withTabBarInsets(Church);

function Church() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  // Unfolded, there is no system bar (NativeHeaderStack), so we draw the title.
  const split = useTwoPane();
  const native = liquidGlass && !split;
  const bottomPad = useTabBarClearance(110);
  const edge = useScrollEdge();
  const church = useChurch();
  const events = useEvents();
  const serving = useServing();
  const myServing = useMyServing();
  const groups = useConnectGroups();
  const library = useLibrary();
  const info = useChurchInfo();
  const songs = useRecentSongs();
  const listening = usePlayer().episode !== null;
  const pull = usePullRefresh(() => Promise.all([church, events, serving, myServing, groups, library, info, songs].map((q) => q.refetch())));

  const live = !!(church.data?.live?.live && church.data.live.videoId);
  const today = londonToday();
  const plan = serving.data?.plans?.find((p) => p.date === today) ?? null;
  const mine = groups.data?.groups.filter((g) => g.mine) ?? [];
  const group = mine.find((g) => g.mine === "active") ?? mine[0] ?? null;
  const contentWidth = Math.min(MAX_WIDTH, width - insets.left - insets.right - 32);
  // Below iOS 26 the tab bar has no accessory, so the mini-player floats above it here.
  const floating = listening && !liquidGlass;

  const content = (
    <Animated.ScrollView
      onScroll={native ? undefined : edge.onScroll}
      scrollEventThrottle={16}
      style={{ flex: 1, backgroundColor: t.grouped }}
      // The system bar and tab bar inset the content themselves; without them we pad for both.
      contentInsetAdjustmentBehavior={native ? "automatic" : "never"}
      contentContainerStyle={{ paddingTop: native ? 8 : insets.top + 52, paddingLeft: insets.left + 16, paddingRight: insets.right + 16, paddingBottom: (native ? 24 : bottomPad) + (floating ? 72 : 0) }}
      refreshControl={<RefreshControl {...pull} tintColor={ORANGE} />}
    >
      <View style={{ width: "100%", maxWidth: MAX_WIDTH, alignSelf: "center", gap: 28 }}>
        {native ? null : <LargeTitle style={{ paddingHorizontal: 4 }}>Church</LargeTitle>}

        {church.data ? live ? <LiveNow church={church.data} plan={plan} width={contentWidth} /> : <NextService church={church.data} info={info.data} /> : church.error ? null : <Bone height={250} radius={26} />}

        {serving.isLoading ? <Bone height={150} radius={26} /> : <ForYou serving={serving.data} dates={myServing.data?.dates} events={events.data} group={group} live={live && !!plan} />}

        <ComingUp events={events.data} error={events.error} onRetry={() => void events.refetch()} />

        {church.data ? (
          <WatchAndListen church={church.data} episodes={library.data?.episodes} />
        ) : church.error ? (
          <ErrorState message={errorMessage(church.error)} onRetry={() => void church.refetch()} />
        ) : (
          <Bone height={280} radius={22} />
        )}

        <Songs data={songs.data} />
        <GetInvolved info={info.data} inGroup={group?.mine === "active"} />
        <OurChurch />
        {church.data ? <Give url={church.data.giveUrl} /> : null}
      </View>
    </Animated.ScrollView>
  );

  // The scroll view has to be the screen's first view for the system bar to follow it.
  if (native) return content;

  return (
    <View style={{ flex: 1, backgroundColor: t.grouped }}>
      {content}
      <ScrollEdgeBlur background={t.grouped} title="Church" scrollY={edge.scrollY} />
      {floating ? (
        <GlassSurface style={{ position: "absolute", left: 12, right: 12, bottom: Platform.OS === "android" ? insets.bottom + 10 : bottomPad - 28, height: 56, borderRadius: 28, overflow: "hidden" }}>
          <MiniPlayer />
        </GlassSurface>
      ) : null}
    </View>
  );
}
