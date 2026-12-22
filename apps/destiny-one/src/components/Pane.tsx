// Two halves side by side on iPhone Duo unfolded: the tab as normal on the
// left, what you picked on the right. A screen shown in a half is the same
// component as the full screen; it just gets its parameters from here instead
// of the route, and draws no back button.

import { createContext, useContext, type ReactNode } from "react";
import { View, useWindowDimensions } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { SafeAreaInsetsContext, useSafeAreaInsets } from "react-native-safe-area-context";
import type { Params } from "@/state/panes";
import { useTheme } from "@/theme/tokens";

interface PaneInfo {
  params?: Params;
  setParams?: (next: Params) => void;
  /** Where this half goes back to, if anywhere. */
  back?: () => void;
  width: number;
}

const Pane = createContext<PaneInfo | null>(null);
export const usePane = () => useContext(Pane);

/** Opens a chapter in the other half; null where there is no other half. */
export const OpenPassage = createContext<((params: Params) => void) | null>(null);

/** Wide and landscape: only the inside of a foldable, on the phones we support. */
export function useTwoPane(): boolean {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  return width > height && width - insets.left - insets.right > 640;
}

/** The left half's width, including the safe area on its outer edge. */
export function useLeftWidth(): number {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  return insets.left + Math.floor((width - insets.left - insets.right) / 2);
}

/** The width a screen has to lay itself out in: the window, or its half. */
export function useScreenWidth(): number {
  const { width } = useWindowDimensions();
  return usePane()?.width ?? width;
}

export function useScreenParams<T extends Params>(): [T, (next: Params) => void] {
  const route = useLocalSearchParams();
  const pane = usePane();
  return [(pane?.params ?? route) as T, pane?.setParams ?? ((next: Params) => router.setParams(next))];
}

/** `split` false (folded) shows only the left half. It's the same view either way, so its filter, ticks and place aren't lost. */
export function SplitView({ split = true, left, right, leftBack, params, setParams, background }: { split?: boolean; left: ReactNode; right: ReactNode; leftBack?: () => void; params?: Params; setParams?: (next: Params) => void; background?: string }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const leftWidth = useLeftWidth();
  return (
    <View style={{ flex: 1, flexDirection: "row", backgroundColor: t.grouped }}>
      <View style={split ? { width: leftWidth, borderRightWidth: 1, borderRightColor: t.fill2 } : { flex: 1 }}>
        <SafeAreaInsetsContext.Provider value={split ? { ...insets, right: 0 } : insets}>
          <Pane.Provider value={leftBack ? { back: leftBack, width: leftWidth } : null}>{left}</Pane.Provider>
        </SafeAreaInsetsContext.Provider>
      </View>
      {!split ? null : (
      /* The side bar floats over this half's outer edge, so the half is padded here, as the root stack does for a full screen. */
      <View style={{ flex: 1, paddingRight: insets.right, backgroundColor: background ?? t.grouped }}>
        <SafeAreaInsetsContext.Provider value={{ ...insets, left: 0, right: 0 }}>
          <Pane.Provider value={{ params: params ?? {}, setParams, width: width - leftWidth - insets.right }}>{right}</Pane.Provider>
        </SafeAreaInsetsContext.Provider>
      </View>
      )}
    </View>
  );
}
