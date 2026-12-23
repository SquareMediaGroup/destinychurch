// The measurements every sheet shares, so corners and buttons line up.
//
// The sheets themselves are the system's: `formSheet` and `modal` in
// app/_layout.tsx are UISheetPresentationController (through
// react-native-screens), which draws the background, grabber and corners. What
// we own is what goes inside, and Apple asks for it to be concentric: a shape
// near a corner should share that corner's centre, so
//
//     inner radius = outer radius - the gap between them
//
// On iOS 26 a bottom sheet floats FLOAT points in from the screen, with corners
// that follow the screen's own. So its corners, and ours, depend on the phone.

import type { ReactNode } from "react";
import { Platform, View, type StyleProp, type ViewStyle } from "react-native";
import { initialWindowMetrics, useSafeAreaInsets } from "react-native-safe-area-context";
import { HEADER_LIFT } from "@/components/ScreenInsets";
import { liquidGlass } from "@/components/GlassSurface";
import { useTheme } from "@/theme/tokens";

/**
 * The screen's corner radius. iOS has no public way to ask, but each screen
 * shape has its own status bar height, which it does tell us. Null for a shape
 * we don't know (iPhone Duo, square screens, Android): the fallbacks below are
 * plain, even spacing.
 */
const SCREEN_RADIUS: number | null =
  Platform.OS === "ios"
    ? ({ 44: 39, 47: 47, 48: 41, 50: 44, 59: 55, 62: 62, 68: 62 }[Math.round(initialWindowMetrics?.insets.top ?? 0)] ?? null)
    : null;

/** How far a bottom sheet floats in from the screen's edges on iOS 26. */
const FLOAT = 8;
/** Half the height of PrimaryButton, whose ends are half circles. */
const BUTTON_RADIUS = 27;
/** The gap around cards. */
const GAP = 16;

const between = (n: number, min: number, max: number) => Math.min(Math.max(n, min), max);

const floating = liquidGlass && SCREEN_RADIUS !== null ? SCREEN_RADIUS - FLOAT : null;

/** Corners for a card in a bottom sheet (22 is Card's own). */
export const SHEET_CARD_RADIUS = floating === null ? 22 : Math.max(22, floating - GAP);

/** The space beside and below the buttons of a bottom sheet. */
const SHEET_BUTTON_GAP = floating === null ? 20 : between(floating - BUTTON_RADIUS, 16, 27);

/** The space beside and below the button of a full-height sheet or page, whose corners are the screen's. */
const PAGE_BUTTON_GAP = SCREEN_RADIUS === null ? 24 : between(SCREEN_RADIUS - BUTTON_RADIUS, 20, 34);

/** Whether the screen's bottom edge has a home indicator to stay clear of, and so round corners. */
function useRoundScreen(): boolean {
  return useSafeAreaInsets().bottom > 0 && Platform.OS === "ios";
}

/**
 * The content of a bottom sheet, sized to fit. `ends` says what sits nearest the
 * bottom corners: a card, or buttons, which are rounder and need more room.
 */
export function SheetBody({ children, ends = "card", gap = 10, style }: { children: ReactNode; ends?: "card" | "buttons"; gap?: number; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const side = ends === "buttons" ? SHEET_BUTTON_GAP : GAP;
  // iOS adds the home indicator's space below the content itself, so adding it here too left a deep
  // empty band. On iOS 26 what it adds is more than we want: a negative margin takes the rest back.
  const bottom = Platform.OS !== "ios" || insets.bottom === 0 ? Math.max(insets.bottom, 16) + 8 : liquidGlass ? side - insets.bottom : 0;
  return (
    <View style={[{ backgroundColor: liquidGlass ? "transparent" : t.grouped, paddingTop: 24, paddingHorizontal: side, paddingBottom: Math.max(bottom, 0), marginBottom: Math.min(bottom, 0), gap }, style]}>{children}</View>
  );
}

/**
 * Padding for a full-height sheet or page with a ModalHeader. A sheet has no
 * status bar above it, so the header needs its own space to keep the close
 * button as far from the top as it is from the side.
 */
export function usePageSheetPadding(): { paddingTop: number; paddingHorizontal: number; paddingBottom: number } {
  const insets = useSafeAreaInsets();
  const round = useRoundScreen();
  return { paddingTop: Math.max(insets.top - HEADER_LIFT, 10), paddingHorizontal: GAP, paddingBottom: round ? PAGE_BUTTON_GAP : Math.max(insets.bottom, 16) };
}

/** The buttons at the foot of a full-height sheet: as far from the sides as from the bottom. */
export function PageSheetButtons({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const round = useRoundScreen();
  return <View style={[{ marginTop: 14, marginHorizontal: round ? PAGE_BUTTON_GAP - GAP : 0, gap: 10 }, style]}>{children}</View>;
}
