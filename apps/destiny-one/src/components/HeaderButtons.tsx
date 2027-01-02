// Back, and a page's own buttons at the right, along the top of a full screen.
//
// On iOS 26 this draws nothing: it tells the shared glass buttons above the
// navigator (TopButtons.tsx) what this page wants, and they morph into it.
// Where those can't show (Android, older iPhones, over a sheet, in half of a
// split view) it draws them here, in the same place.

import { useEffect, useLayoutEffect, useRef } from "react";
import { Pressable, View } from "react-native";
import { router, useNavigation, useRoute } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { GlassHeader } from "@/components/GlassHeader";
import { GlassSurface, liquidGlass } from "@/components/GlassSurface";
import { Icon } from "@/components/Icon";
import { PressableScale } from "@/components/Motion";
import { usePane } from "@/components/Pane";
import { HEADER_LIFT } from "@/components/ScreenInsets";
import { sitsOnPages } from "@/lib/sheetScreens";
import { setPageHeader, type HeaderButton, type HeaderGroups } from "@/state/topButtons";
import { useTheme } from "@/theme/tokens";

const NONE: HeaderGroups = [];

/** This page's route, if the shared buttons can show over it. */
function useSharedRoute(): string | null {
  const navigation = useNavigation();
  const route = useRoute();
  const pane = usePane();
  if (!liquidGlass || !GlassHeader || pane) return null;
  const state = navigation.getState();
  if (state?.type !== "stack") return null;
  return sitsOnPages(state.routes, state.index, route) ? route.key : null;
}

export function HeaderButtons({ right = NONE, onBack }: { right?: HeaderGroups; /** Instead of going back. */ onBack?: () => void }) {
  const shared = useSharedRoute();
  // The latest of each, so the shared buttons only hear about it when what they show changes.
  const latest = useRef({ right, onBack });
  useEffect(() => {
    latest.current = { right, onBack };
  });
  const looks = JSON.stringify(right.map((g) => g.map(({ onPress: _, ...look }) => look)));
  useLayoutEffect(() => {
    if (!shared) return;
    const groups = (JSON.parse(looks) as Omit<HeaderButton, "onPress">[][]).map((g) =>
      g.map((look) => ({ ...look, onPress: () => latest.current.right.flat().find((b) => b.id === look.id)?.onPress() })),
    );
    setPageHeader(shared, { groups, back: () => (latest.current.onBack ?? goBack)() });
  }, [shared, looks]);
  useLayoutEffect(() => (shared ? () => setPageHeader(shared, null) : undefined), [shared]);

  return shared ? null : <Drawn right={right} onBack={onBack} />;
}

const goBack = () => (router.canGoBack() ? router.back() : router.replace("/"));

function Drawn({ right, onBack }: { right: HeaderGroups; onBack?: () => void }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  // In one half of the split view there's nothing to go back to.
  const pane = usePane();
  return (
    <View pointerEvents="box-none" style={{ position: "absolute", top: insets.top + 6 - HEADER_LIFT, left: 16, right: 16, height: 44, flexDirection: "row", alignItems: "center", gap: 10 }}>
      {pane && !onBack ? null : (
        <PressableScale accessibilityRole="button" accessibilityLabel="Back" onPress={onBack ?? goBack} hitSlop={4} scaleTo={0.9}>
          <GlassSurface interactive style={[{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" }, t.shadow]}>
            <Icon name="back" size={22} color={t.text} strokeWidth={2.2} />
          </GlassSurface>
        </PressableScale>
      )}
      <View pointerEvents="none" style={{ flex: 1 }} />
      {right.map((group) => {
        const buttons = group.map((b) => (
          <Pressable key={b.id} accessibilityRole="button" accessibilityLabel={b.label} accessibilityState={{ disabled: !!b.disabled }} disabled={b.disabled} onPress={b.onPress} hitSlop={4} style={({ pressed }) => ({ width: group.length > 1 ? 47 : 44, height: 44, alignItems: "center", justifyContent: "center", opacity: b.disabled ? 0.35 : pressed ? 0.6 : 1 })}>
            <Icon name={b.icon} size={b.icon === "more" ? 24 : 22} color={b.prominent ? t.onAccent : t.text} strokeWidth={b.icon === "more" || b.prominent ? 2.6 : 2} />
          </Pressable>
        ));
        const shape = { height: 44, borderRadius: 22, flexDirection: "row" as const };
        return group.some((b) => b.prominent) ? (
          <View key={group[0].id} style={[shape, { backgroundColor: t.accent }]}>{buttons}</View>
        ) : (
          <GlassSurface key={group[0].id} interactive style={[shape, t.shadow]}>{buttons}</GlassSurface>
        );
      })}
    </View>
  );
}
