// Progressive blur at the top of a tab screen, the way iOS fades content
// under the status bar and header buttons as it scrolls: strongest at the very
// top, easing to nothing at the bottom edge.
//
// expo-blur has no gradient (masked) blur, so it's built from stacked bands:
// each BlurView starts at the top and ends a little higher than the last, so
// the top is covered by every band and the bottom edge by one. Under them a
// gradient of the screen's own background keeps the status bar and buttons
// readable over busy content.
//
// It fades in over the first few points of scrolling, so at rest the screen
// looks exactly as before (the blur material has a faint tint of its own). Android draws only the
// gradient: its blur needs a blurTarget, and these screens scroll natively.
// With no blur behind it, Android's gradient is nearly solid, or cards show
// through the status bar and title.
//
// `scrollY` is the screen's scroll offset (Animated.event, native driver).
// `title` shows a small centred title that fades in once the
// large title has scrolled away, as in iOS navigation bars.

import { useMemo, useState } from "react";
import { Animated, Platform, StyleSheet, Text } from "react-native";
import { BlurView } from "expo-blur";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { HEADER_LIFT } from "@/components/ScreenInsets";
import { withAlpha } from "@/components/ui";
import { useTheme } from "@/theme/tokens";

/**
 * The scroll offset for ScrollEdgeBlur, and the onScroll to give the
 * Animated.ScrollView it tracks (native driver, so it never waits on JS).
 * A list using useSettleList passes `scrollY` to that instead.
 */
export function useScrollEdge() {
  const [scrollY] = useState(() => new Animated.Value(0));
  const onScroll = useMemo(() => Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true }), [scrollY]);
  return { scrollY, onScroll, scrollEventThrottle: 16 };
}

const BANDS = 4;
/** Space under the bar where the blur eases out. */
const FADE = 28;
/** The header bar's own height, under the status bar. */
export const HEADER_BAR = 52;

export function ScrollEdgeBlur({ background, title, scrollY }: { background: string; title?: string; scrollY: Animated.Value }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const solid = insets.top + HEADER_BAR;
  const height = solid + FADE;
  // Light content blurs better with the system's light material; dark with dark.
  const tint = t.dark ? "systemUltraThinMaterialDark" : "systemUltraThinMaterialLight";
  // The small title arrives as the large one (about 40pt tall) passes under the bar.
  const titleOpacity = scrollY.interpolate({ inputRange: [24, 52], outputRange: [0, 1], extrapolate: "clamp" });
  const opacity = scrollY.interpolate({ inputRange: [0, 16], outputRange: [0, 1], extrapolate: "clamp" });

  return (
    <Animated.View pointerEvents="none" style={[styles.wrap, { height, opacity }]}>
      {Platform.OS === "ios"
        ? Array.from({ length: BANDS }, (_, i) => (
            <BlurView key={i} tint={tint} intensity={14} style={[styles.band, { height: height - (FADE / BANDS) * i }]} />
          ))
        : null}
      <LinearGradient
        colors={Platform.OS === "ios" ? [withAlpha(background, 0.6), withAlpha(background, 0.4), withAlpha(background, 0)] : [background, withAlpha(background, 0.96), withAlpha(background, 0)]}
        locations={[0, solid / height, 1]}
        style={StyleSheet.absoluteFill}
      />
      {title ? (
        <Animated.View style={[styles.title, { top: insets.top - HEADER_LIFT, height: 56, opacity: titleOpacity }]}>
          <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ fontSize: 17, fontWeight: "600", color: t.text }}>
            {title}
          </Text>
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", top: 0, left: 0, right: 0 },
  band: { position: "absolute", top: 0, left: 0, right: 0 },
  title: { position: "absolute", left: 80, right: 80, alignItems: "center", justifyContent: "center" },
});
