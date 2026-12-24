// Layout insets that hold up on every iPhone shape, including iPhone Duo.
//
// On iPhone Duo (Apple HIG, "Designing for iPhone Duo") the system moves the
// status bar, Dynamic Island and tab bar to the SIDE of the display in some
// poses: always on the closed (outer) display, and on the open (inner) display
// in landscape. Two things follow for us:
//
//   1. Left/right safe-area insets are no longer always 0, so every screen has
//      to respect them (useSideInsets, and the root stack's content padding in
//      app/_layout.tsx). On every other iPhone in portrait they ARE 0, so this
//      changes nothing there.
//   2. The tab bar isn't always at the bottom. Tab screens used to pad a fixed
//      ~110pt at the bottom to clear it. withTabBarInsets gives a tab screen
//      its own safe-area provider, which measures the screen's real UIKit safe
//      area, so insets include the tab bar on whichever edge it sits.
//      useTabBarClearance then picks the bottom padding: the old fixed value
//      while the bar is along the bottom (so nothing moves on today's phones),
//      and just the home-indicator inset when the bar has moved to the side.

import { createContext, useContext, useMemo, type ComponentType, type ReactNode } from "react";
import { Platform, View } from "react-native";
import { SafeAreaInsetsContext, SafeAreaProvider, useSafeAreaInsets, type EdgeInsets } from "react-native-safe-area-context";

/**
 * Headers are 56pt bars with a 44pt button in the middle. iPhone's own bars put
 * the button level with the top of the safe area, so ours start this much higher.
 */
export const HEADER_LIFT = Platform.OS === "ios" ? 6 : 0;

/** How far down iOS puts a bar's buttons on iPhone Duo (measured in Contacts). */
const SIDE_BAR_TOP = 24;

/**
 * With the status bar at the side (iPhone Duo) the top inset is 0, which left
 * every header button against the top edge. This gives them the room Apple's
 * own apps leave there. Elsewhere the insets pass through untouched.
 */
export function TopFloor({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const value = useMemo(() => (Platform.OS === "ios" && insets.left + insets.right > 0 && insets.top < SIDE_BAR_TOP ? { ...insets, top: SIDE_BAR_TOP } : insets), [insets]);
  return <SafeAreaInsetsContext.Provider value={value}>{children}</SafeAreaInsetsContext.Provider>;
}

/** Material's bottom navigation bar, not counting the system's own bar under it. */
const ANDROID_TAB_BAR = 80;

/**
 * Android draws tab screens underneath the tab bar and, unlike iOS, leaves it out
 * of their safe area: anything placed by insets.bottom ended up behind it.
 */
function TabBarFloor({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const value = useMemo(() => (Platform.OS === "android" ? { ...insets, bottom: insets.bottom + ANDROID_TAB_BAR } : insets), [insets]);
  return <SafeAreaInsetsContext.Provider value={value}>{children}</SafeAreaInsetsContext.Provider>;
}

/** Left/right padding that keeps content clear of the side status bar, camera and bars. */
export function useSideInsets(): { paddingLeft: number; paddingRight: number } {
  const insets = useSafeAreaInsets();
  return { paddingLeft: insets.left, paddingRight: insets.right };
}

// The window's insets, seen from outside a tab screen's own provider. Comparing
// them with the screen's insets tells us whether the tab bar is on a side.
const WindowInsets = createContext<EdgeInsets | null>(null);

/**
 * Wraps a tab screen so useSafeAreaInsets() inside it includes the system tab
 * bar, wherever the system put it.
 */
export function withTabBarInsets<P extends object>(Screen: ComponentType<P>): ComponentType<P> {
  function TabScreen(props: P) {
    const windowInsets = useSafeAreaInsets();
    return (
      <WindowInsets.Provider value={windowInsets}>
        <SafeAreaProvider>
          <TopFloor>
            <TabBarFloor>
              <Screen {...props} />
            </TabBarFloor>
          </TopFloor>
        </SafeAreaProvider>
      </WindowInsets.Provider>
    );
  }
  TabScreen.displayName = `withTabBarInsets(${Screen.displayName ?? Screen.name ?? "Screen"})`;
  return TabScreen;
}

/** True when the system has put the tab bar along the left or right edge (iPhone Duo). */
export function useTabBarOnSide(): boolean {
  const insets = useSafeAreaInsets();
  const windowInsets = useContext(WindowInsets);
  if (!windowInsets) return false;
  return insets.left > windowInsets.left + 1 || insets.right > windowInsets.right + 1;
}

/**
 * Bottom padding for a tab screen's scrolling content. `bottomBar` is the
 * padding that clears a bottom tab bar (what the screen used before).
 */
export function useTabBarClearance(bottomBar: number): number {
  const insets = useSafeAreaInsets();
  const onSide = useTabBarOnSide();
  return onSide ? insets.bottom + 24 : Math.max(bottomBar, insets.bottom + 27);
}

/**
 * Keeps a sheet's content clear of whatever is beside the sheet itself, rather
 * than beside the window. An unfolded iPhone Duo centres its sheets, well away
 * from the camera and status icons, and padding for those pushed everything
 * over to one side. Its own provider asks the system for the sheet's real insets.
 *
 * `fitted`: a bottom sheet as tall as its content. It keeps the window's top and
 * bottom insets, because SheetBody works out its bottom gap from those.
 */
export function SheetInsets({ fitted = false, children }: { fitted?: boolean; children: ReactNode }) {
  const windowInsets = useSafeAreaInsets();
  return (
    <SafeAreaProvider style={fitted ? { flex: 0 } : undefined}>
      <SheetSides fitted={fitted}>{fitted ? <SafeAreaInsetsContext.Provider value={windowInsets}>{children}</SafeAreaInsetsContext.Provider> : children}</SheetSides>
    </SafeAreaProvider>
  );
}

function SheetSides({ fitted, children }: { fitted: boolean; children: ReactNode }) {
  return <View style={[fitted ? null : { flex: 1 }, useSideInsets()]}>{children}</View>;
}
