// A stack of one, so that on iOS 26 a tab gets the system navigation bar: the
// large title, and Apple's own progressive blur as content scrolls under it
// (the scroll edge effect). Everywhere else the screen draws its own title and
// blur, and the bar is off. A screen inside it must have its scroll view as
// its first view, or the bar doesn't follow the scrolling.

import { Stack } from "expo-router";
import { liquidGlass } from "@/components/GlassSurface";
import { useTwoPane } from "@/components/Pane";
import { useTheme } from "@/theme/tokens";

export function NativeHeaderStack({ title, background }: { title: string; background: "bg" | "grouped" }) {
  const t = useTheme();
  const split = useTwoPane();
  return (
    <Stack
      screenOptions={{
        headerShown: liquidGlass && !split,
        title,
        headerTransparent: true,
        headerLargeTitleEnabled: true,
        headerShadowVisible: false,
        headerLargeTitleShadowVisible: false,
        headerTitleStyle: { color: t.text },
        headerLargeTitleStyle: { color: t.text },
        scrollEdgeEffects: { top: "soft" },
        contentStyle: { backgroundColor: t[background] },
      }}
    />
  );
}
